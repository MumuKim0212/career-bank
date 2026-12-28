from datetime import timedelta

import pytest
from sqlalchemy import select

from app.config import settings
from app.db import utcnow
from app.main import KEEP, delete_old_records
from app.models import AiCall, ErrorLog, Visit
from tests.conftest import sign_in

ID = "0b8f7a52-6c1e-4d7b-9a53-1f2e3d4c5b6a"


def add_all_records(db, uid, **fields):
    db.add_all(
        [
            AiCall(user_id=uid, step="generate", model="m", ms=1, **fields),
            ErrorLog(user_id=uid, kind="import", target_id="s", error="TimeoutError", **fields),
            Visit(user_id=uid, path="/", ip="203.0.113.7", **fields),
        ]
    )
    db.commit()


def test_visit_keeps_the_path_without_ids_and_the_visitors_ip(client, db):
    uid = sign_in(client, db)
    client.post("/api/me/terms")
    url = {"path": f"/experiences/{ID}/stories/new"}
    assert client.post("/api/visits", json=url, headers={"CF-Connecting-IP": "203.0.113.7"}).status_code == 204
    assert client.post("/api/visits", json={"path": "/"}).status_code == 204
    rows = db.execute(select(Visit.user_id, Visit.path, Visit.ip).order_by(Visit.created_at)).all()
    assert rows == [(uid, "/experiences/:id/stories/new", "203.0.113.7"), (uid, "/", "testclient")]


def test_visit_takes_the_ip_the_frontend_worker_passes_on(client, db):
    sign_in(client, db)
    client.post("/api/me/terms")
    headers = {"X-Client-IP": "203.0.113.7", "CF-Connecting-IP": "2a06:98c0:3600::103"}
    assert client.post("/api/visits", json={"path": "/"}, headers=headers).status_code == 204
    assert db.scalars(select(Visit.ip)).all() == ["203.0.113.7"]


def test_no_visit_is_kept_before_the_terms_are_accepted(client, db):
    assert client.post("/api/visits", json={"path": "/"}).status_code == 401
    sign_in(client, db)
    assert client.post("/api/visits", json={"path": "/"}).status_code == 204
    assert db.scalars(select(Visit)).all() == []


@pytest.mark.parametrize("path", ["experiences", "/?q=비밀", "/" + "a" * 200])
def test_visit_rejects_anything_but_a_page_path(client, db, path):
    sign_in(client, db)
    assert client.post("/api/visits", json={"path": path}).status_code == 422


def test_visits_and_errors_are_deleted_after_90_days_but_ai_calls_stay(client, db):
    uid = sign_in(client, db)
    kept = utcnow() - KEEP + timedelta(minutes=1)
    add_all_records(db, uid, created_at=kept)
    add_all_records(db, uid, created_at=utcnow() - KEEP - timedelta(minutes=1))
    delete_old_records()
    assert KEEP.days == 90
    assert db.scalars(select(Visit.created_at)).all() == db.scalars(select(ErrorLog.created_at)).all() == [kept]
    assert len(db.scalars(select(AiCall)).all()) == 2


def test_deleting_the_account_deletes_its_records(client, db):
    add_all_records(db, sign_in(client, db))
    assert client.request("DELETE", "/api/me", json={"confirm": True}).status_code == 204
    for model in (AiCall, ErrorLog, Visit):
        assert db.scalars(select(model)).all() == []


def test_contact_is_public(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "admin@example.com")
    assert client.get("/api/contact").json() == {"email": "admin@example.com"}
