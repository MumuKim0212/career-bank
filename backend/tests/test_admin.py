import pytest

from app.config import settings
from app.db import utcnow
from app.models import CoverLetter, Source, User
from tests.conftest import sign_in

URL = "/api/admin/errors"


def test_admin_sees_the_last_errors_without_the_texts(client, db, monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "Admin@example.com")
    uid = sign_in(client, db, "admin@example.com")
    db.get(User, uid).email_verified = utcnow()
    other = User(email="b@example.com")
    db.add(other)
    db.flush()
    db.add_all(
        [
            Source(user_id=other.id, kind="chat", content="비밀 이력", last_error="429 quota"),
            Source(user_id=other.id, kind="chat", content="성공"),
        ]
    )
    db.commit()
    db.add(CoverLetter(user_id=uid, question="비밀 문항", char_limit=500, last_error="TimeoutError"))
    db.commit()
    res = client.get(URL)
    assert [(e["kind"], e["email"], e["error"]) for e in res.json()] == [
        ("cover_letter", "admin@example.com", "TimeoutError"),
        ("import", "b@example.com", "429 quota"),
    ]
    assert "비밀" not in res.text


@pytest.mark.parametrize(
    ("admin", "email", "verified"),
    [("admin@example.com", "a@example.com", True), ("admin@example.com", "admin@example.com", False), ("", "", True)],
)
def test_everyone_else_gets_404(client, db, monkeypatch, admin, email, verified):
    monkeypatch.setattr(settings, "admin_email", admin)
    uid = sign_in(client, db, email)
    db.get(User, uid).email_verified = utcnow() if verified else None
    db.commit()
    assert client.get(URL).status_code == 404


def test_signed_out_gets_404(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "admin@example.com")
    assert client.get(URL).status_code == 404
