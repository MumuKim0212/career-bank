from datetime import timedelta

import pytest

from app import metrics
from app.config import settings
from app.db import KST, today_start, utcnow
from app.models import AiCall, CoverLetter, ErrorLog, Experience, Source, User, Visit
from app.routers.admin import router
from tests.conftest import sign_in

ROUTES = [(m, r.path.replace("{id}", "x")) for r in router.routes for m in r.methods]


@pytest.fixture
def admin(client, db, monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "Admin@example.com")
    uid = sign_in(client, db, "admin@example.com")
    db.get(User, uid).email_verified = utcnow()
    db.commit()
    return uid


def add_user(db, email="b@example.com", **fields) -> str:
    user = User(email=email, **fields)
    db.add(user)
    db.commit()
    return user.id


def call(uid, **fields):
    usage = {"input_tokens": 1000, "output_tokens": 100, "cost_usd": 0.001}
    return AiCall(**{"user_id": uid, "step": "generate", "model": "m", "ms": 200, "estimated": False, **usage, **fields})


def test_error_history_shows_what_is_still_failing_without_the_texts(client, db, admin):
    other = add_user(db)
    failing = Source(user_id=other, kind="chat", content="비밀 이력", last_error="429 quota")
    fixed = CoverLetter(user_id=other, question="비밀 문항", char_limit=500)
    db.add_all([failing, fixed])
    db.flush()
    for minutes, kind, row, error in ((1, "import", failing, "429 quota"), (2, "cover_letter", fixed, "TimeoutError")):
        when = utcnow() - timedelta(minutes=minutes)
        db.add(ErrorLog(user_id=other, kind=kind, target_id=row.id, error=error, created_at=when))
    db.commit()
    res = client.get("/api/admin/errors")
    assert [(e["kind"], e["id"], e["email"], e["error"], e["unresolved"]) for e in res.json()] == [
        ("import", failing.id, "b@example.com", "429 quota", True),
        ("cover_letter", fixed.id, "b@example.com", "TimeoutError", False),
    ]
    assert "비밀" not in res.text


def test_every_page_opens_without_any_records(client, admin):
    for path in ("overview", "users", "usage", "errors", "visits", "quality"):
        assert client.get(f"/api/admin/{path}").status_code == 200, path
    days = client.get("/api/admin/overview").json()["days"]
    assert len(days) == 30 and days[-1]["calls"] == 0 and days[-1]["costUsd"] == 0


def test_users_shows_the_stage_and_no_texts(client, db, admin):
    now = utcnow()
    add_user(db, "1@example.com")
    add_user(db, "2@example.com", terms_accepted_at=now)
    add_user(db, "3@example.com", terms_accepted_at=now, llm_consent_at=now)
    exp, letter, done = (add_user(db, f"{n}@example.com", terms_accepted_at=now) for n in (4, 5, 6))
    db.add_all([Experience(user_id=u, title="비밀 경험") for u in (exp, letter, done)])
    db.add_all([CoverLetter(user_id=u, question="비밀 문항", content="비밀 답변", char_limit=500) for u in (letter, done)])
    db.add(CoverLetter(user_id=done, question="비밀 문항", char_limit=500, completed_at=now))
    db.add_all([Visit(user_id=done, path="/", ip="", created_at=now - timedelta(days=d)) for d in (0, 1)])
    db.commit()
    res = client.get("/api/admin/users")
    rows = {u["email"][0]: u for u in res.json()}
    stages = [rows[n]["stage"] for n in "123456"]
    assert stages == ["joined", "terms", "consent", "experience", "letter", "completed"]
    assert (rows["6"]["completed"], rows["6"]["lastVisit"]) == (1, now.isoformat())
    assert rows["5"]["lastVisit"] is None and [rows[n]["termsAccepted"] for n in "12"] == [False, True]
    assert "비밀" not in res.text


def test_texts_open_only_for_users_who_accepted_the_terms(client, db, admin):
    uid = add_user(db)
    db.add_all([Source(user_id=uid, kind="chat", content="이력"), CoverLetter(user_id=uid, question="문항", char_limit=500)])
    db.commit()
    url = f"/api/admin/users/{uid}"
    assert client.get(url).status_code == 404
    db.get(User, uid).terms_accepted_at = utcnow()
    db.commit()
    body = client.get(url).json()
    assert ([s["content"] for s in body["sources"]], [c["question"] for c in body["letters"]]) == (["이력"], ["문항"])


def test_days_change_at_midnight_in_korea(client, db, admin):
    today = today_start()
    assert (today + KST).time().isoformat() == "00:00:00" and timedelta() <= utcnow() - today < timedelta(days=1)
    before = today - timedelta(microseconds=1)
    for when in (today, before, before):
        db.add(call(admin, created_at=when))
        db.add(ErrorLog(user_id=admin, kind="import", target_id="s", error="e", created_at=when))
    for when in (today, today, before):  # one person, so one visitor a day
        db.add(Visit(user_id=admin, path="/", ip="", created_at=when))
    db.add(call(admin, created_at=today - timedelta(days=29, microseconds=1)))  # day 31
    db.commit()
    days = client.get("/api/admin/overview").json()["days"]
    assert [(d["calls"], d["errors"]) for d in days[-2:]] == [(2, 2), (1, 1)]
    assert sum(d["calls"] for d in days) == 3
    assert [d["visitors"] for d in client.get("/api/admin/visits").json()["days"][-2:]] == [1, 1]


def test_usage_by_step_and_user(client, db, admin):
    failed = {"error": "429", "input_tokens": None, "output_tokens": None, "cost_usd": None}
    db.add_all([call(admin), call(admin, ms=400, **failed), call(add_user(db), step="verify", estimated=True)])
    db.commit()
    body = client.get("/api/admin/usage").json()
    generate, verify = body["steps"]
    expected = {"calls": 2, "failed": 1, "inputTokens": 1000, "outputTokens": 100, "avgMs": 300, "costUsd": 0.001}
    assert generate == {"name": "generate", "estimated": False, **expected}
    assert (verify["name"], verify["estimated"]) == ("verify", True)
    assert [u["name"] for u in body["users"]] == ["admin@example.com", "b@example.com"]
    assert (body["days"][-1]["calls"], body["days"][-1]["estimated"]) == (3, True)

    db.add(call(admin, cost_usd=None))  # a model without a known price: the sum would be too low
    db.commit()
    assert client.get("/api/admin/usage").json()["steps"][0]["costUsd"] is None


def test_quality_equals_the_metrics_command(client, db, admin):
    verification = [{"grounded": False, "decision": "delete"}, {"grounded": False}]
    selection = {"picked": ["E:1", "E:2"], "selected": ["E:1"]}
    fields = {"verification": verification, "selection": selection, "completed_at": utcnow()}
    db.add(CoverLetter(user_id=admin, question="q", char_limit=500, **fields))
    db.commit()
    body = client.get("/api/admin/quality").json()
    assert body == metrics.load(db)[1] and (body["flaggedSentences"], body["pickHitRate"]) == (2, 0.5)


@pytest.mark.parametrize(
    ("admin_email", "email", "verified"),
    [("admin@example.com", "a@example.com", True), ("admin@example.com", "admin@example.com", False), ("", "", True)],
)
def test_everyone_else_gets_404(client, db, monkeypatch, admin_email, email, verified):
    monkeypatch.setattr(settings, "admin_email", admin_email)
    uid = sign_in(client, db, email)
    db.get(User, uid).email_verified = utcnow() if verified else None
    db.commit()
    assert {client.request(m, path).status_code for m, path in ROUTES} == {404}


def test_signed_out_gets_404(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "admin@example.com")
    assert len(ROUTES) >= 7 and {client.request(m, path).status_code for m, path in ROUTES} == {404}
