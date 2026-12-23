"""What the admin settings do to the users' requests."""

from datetime import datetime, timedelta

import pytest
from sqlalchemy import select

from app import app_settings
from app.auth import require_consent
from app.db import today_start
from app.llm import model
from app.models import AiCall, AppSetting, FieldProvenance, Source, User
from app.routers import admin as admin_router
from app.routers import cover_letters, imports
from tests.conftest import sign_in
from tests.fake_llm import install
from tests.test_admin import admin, call  # noqa: F401 - fixture
from tests.test_llm_flows import FULL, draft, start

URL = "/api/admin/settings"
DEFAULTS = {"dailyLimit": 10, "aiEnabled": True, "notice": "", "model": "gemini-3.5-flash-lite"}

AI_ROUTES = [
    (method, r.path.replace("{id}", "x"))
    for router in (imports.router, cover_letters.router)
    for r in router.routes
    for method in r.methods
    if any(d.call is require_consent for d in r.dependant.dependencies)
]


@pytest.fixture
def llm(monkeypatch):
    return install(monkeypatch)


@pytest.fixture
def user(client, db):
    uid = sign_in(client, db)
    client.post("/api/me/consent")
    return uid


def statuses(client) -> set[int]:
    bodies = {
        "/api/imports": {"content": "이력"},
        "/api/imports/x/answers": {"answers": {}},
        "/api/cover-letters": {"question": "문항", "charLimit": 500},
        "/api/cover-letters/x/choose": {"ids": ["E:1"]},
        "/api/cover-letters/x/answers": {"answers": []},
    }
    return {client.request(m, path, json=bodies.get(path)).status_code for m, path in AI_ROUTES}


def test_a_stop_blocks_every_ai_request_and_keeps_the_users_work(client, db, user, llm):
    llm.queue("Decomposed", {"experiences": [draft(**{**FULL, "role": ""}, results="빨라졌다")]})
    url = start(client)
    waiting = client.get(url).json()
    app_settings.save(db, ai_enabled=False)
    assert len(AI_ROUTES) == 7 and statuses(client) == {429}
    res = client.post(f"{url}/answers", json={"answers": {"0:role": "백엔드"}})
    assert res.status_code == 429 and "멈췄습니다" in res.json()["detail"]
    assert client.get(url).json() == waiting and waiting["status"] == "questions"
    assert len(db.scalars(select(Source)).all()) == 1  # the blocked start saved nothing

    app_settings.save(db, ai_enabled=True)
    assert client.post(f"{url}/answers", json={"answers": {"0:role": "백엔드"}}).status_code == 204
    assert client.get(url).json()["status"] == "done"


def test_the_daily_limit_counts_todays_successful_calls_of_the_user(client, db, user, llm):
    other = User(email="b@example.com")
    db.add(other)
    db.flush()
    db.add_all([call(user) for _ in range(9)])
    db.add_all([call(user, error="429") for _ in range(5)])
    db.add_all([call(user, created_at=today_start() - timedelta(microseconds=1)) for _ in range(5)])
    db.add_all([call(other.id) for _ in range(20)])
    db.commit()
    llm.queue("Decomposed", {"experiences": []})
    start(client)  # 9 used: one more is allowed

    db.add(call(user))
    db.commit()
    assert statuses(client) == {429}
    assert "10회" in client.post("/api/imports", json={"content": "이력"}).json()["detail"]
    app_settings.save(db, daily_limit=11)
    llm.queue("Decomposed", {"experiences": []})
    start(client)


def test_the_limit_starts_over_the_next_day(client, db, user, llm):
    db.add_all([call(user, created_at=today_start()) for _ in range(10)])
    db.commit()
    assert statuses(client) == {429}
    for row in db.scalars(select(AiCall)):
        row.created_at -= timedelta(days=1)
    db.commit()
    llm.queue("Decomposed", {"experiences": []})
    start(client)


def test_the_model_that_wrote_the_drafts_is_saved_even_if_the_setting_changed(client, db, user, llm):
    llm.queue("Decomposed", {"experiences": [draft(**{**FULL, "role": ""}, results="빨라졌다")]})
    url = start(client)
    app_settings.save(db, model="gemini-3.8-flash")
    client.post(f"{url}/answers", json={"answers": {"0:role": "백엔드"}})
    assert client.get(url).json()["status"] == "done"
    assert set(db.scalars(select(FieldProvenance.model))) == {"gemini-3.5-flash-lite"}


def test_admin_changes_apply_at_once_and_survive_a_restart(client, db, admin, monkeypatch):  # noqa: F811
    tried = []
    monkeypatch.setattr(admin_router, "try_model", tried.append)
    models = ["gemini-3.5-flash-lite", "gemini-3.8-flash"]
    assert client.get(URL).json() == {**DEFAULTS, "models": models}
    body = {"dailyLimit": 3, "aiEnabled": False, "notice": " 점검 예정 ", "model": "gemini-3.5-flash-lite"}
    assert client.put(URL, json=body).status_code == 204
    assert tried == [] and db.scalar(select(AppSetting.model)) is None  # unchanged: LLM_MODEL still decides
    assert client.get("/api/me").json()["notice"] == "점검 예정"
    assert client.put(URL, json={**body, "model": "gemini-3.8-flash"}).status_code == 204
    assert tried == ["gemini-3.8-flash"]
    app_settings.load()
    assert client.get(URL).json() == {
        "dailyLimit": 3, "aiEnabled": False, "notice": "점검 예정", "model": "gemini-3.8-flash", "models": models[::-1],
    }  # fmt: skip


def test_a_model_that_fails_the_trial_is_not_saved(client, db, admin, monkeypatch):  # noqa: F811
    def refuse(_):
        error = RuntimeError("403 no access")
        error.code = 403
        raise error

    monkeypatch.setattr(admin_router, "try_model", refuse)
    res = client.put(URL, json={**DEFAULTS, "dailyLimit": 5, "model": "gemini-3.8-flash"})
    assert res.status_code == 400 and "403 no access" in res.json()["detail"]
    assert client.put(URL, json={**DEFAULTS, "model": "no-such-model"}).status_code == 400
    assert {k: v for k, v in client.get(URL).json().items() if k != "models"} == DEFAULTS
    assert client.put(URL, json={**DEFAULTS, "dailyLimit": 0}).status_code == 422


def test_time_moves_the_price(monkeypatch):
    usage = {"input_tokens": 1_000_000, "output_tokens": 1_000_000}
    monkeypatch.setattr(model, "utcnow", lambda: datetime(2026, 12, 31, 23, 59))
    assert model._cost("gemini-3.8-flash", usage) == pytest.approx(4.5)
    monkeypatch.setattr(model, "utcnow", lambda: datetime(2027, 1, 1))
    assert model._cost("gemini-3.8-flash", usage) == pytest.approx(9)
    assert model._cost("gemini-3.5-flash-lite", usage) == pytest.approx(2.8)


def test_the_server_loads_the_settings_when_it_starts(client, db, monkeypatch):
    monkeypatch.setattr(app_settings, "_row", None)
    with client:
        assert app_settings.current().daily_limit == 10
