from datetime import timedelta

import httpx
import pytest
from sqlalchemy import select

from app.config import settings
from app.db import utcnow
from app.models import Account, Session, User
from tests.conftest import sign_in


def test_requires_a_session(client):
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/experiences").status_code == 401


def test_me_and_consent(client, db):
    sign_in(client, db)
    assert client.get("/api/me").json()["llmConsent"] is False
    assert client.post("/api/me/consent").status_code == 204
    assert client.get("/api/me").json()["llmConsent"] is True


def test_accepting_the_terms(client, db):
    sign_in(client, db)
    assert client.get("/api/me").json()["termsAccepted"] is False
    assert client.post("/api/me/terms").status_code == 204
    assert client.get("/api/me").json()["termsAccepted"] is True


def test_expired_session_is_rejected(client, db):
    sign_in(client, db)
    row = db.scalar(select(Session))
    row.expires = utcnow() - timedelta(seconds=1)
    db.commit()
    assert client.get("/api/me").status_code == 401


def test_logout_deletes_the_session(client, db):
    sign_in(client, db)
    assert client.post("/auth/logout").status_code == 204
    assert db.scalar(select(Session)) is None
    assert client.get("/api/me").status_code == 401


def test_google_login_redirects_with_state_cookie(client):
    res = client.get("/auth/google/login", follow_redirects=False)
    assert res.status_code == 307 and res.headers["location"].startswith("https://accounts.google.com/")
    assert "oauth_state" in res.cookies


def _callback(client, monkeypatch, profile):
    from app import google

    monkeypatch.setattr(google, "fetch_profile", lambda code: profile)
    client.cookies.set("oauth_state", "s1")
    return client.get("/auth/google/callback", params={"code": "c", "state": "s1"}, follow_redirects=False)


def test_callback_creates_user_account_and_session(client, db, monkeypatch):
    res = _callback(client, monkeypatch, {"sub": "g1", "email": "new@example.com", "name": "New", "email_verified": True})
    assert res.status_code == 307 and res.headers["location"] == settings.frontend_origin
    assert db.scalar(select(User).where(User.email == "new@example.com"))
    assert db.scalar(select(Account).where(Account.provider_account_id == "g1"))
    assert client.get("/api/me").json()["email"] == "new@example.com"


def test_callback_reuses_an_existing_user_with_the_same_email(client, db, monkeypatch):
    db.add(User(id="u-old", email="old@example.com"))
    db.commit()
    _callback(client, monkeypatch, {"sub": "g2", "email": "old@example.com", "email_verified": True})
    assert client.get("/api/me").json()["id"] == "u-old"
    assert db.scalar(select(User.email_verified))


FAILED = f"{settings.frontend_origin}/?login=failed"


@pytest.mark.parametrize("email", ["old@example.com", "new@example.com"])
def test_callback_refuses_an_unverified_email(client, db, monkeypatch, email):
    db.add(User(id="u-old", email="old@example.com"))
    db.commit()
    res = _callback(client, monkeypatch, {"sub": "g2", "email": email, "email_verified": False})
    assert res.headers["location"] == FAILED and client.get("/api/me").status_code == 401
    assert db.scalars(select(User.id)).all() == ["u-old"] and db.scalar(select(Account)) is None


@pytest.mark.parametrize("params", [{"code": "c", "state": "other"}, {"error": "access_denied", "state": "s1"}, {}])
def test_a_cancelled_or_late_login_goes_back_to_the_home_page(client, db, params):
    client.cookies.set("oauth_state", "s1")
    assert client.get("/auth/google/callback", params=params, follow_redirects=False).headers["location"] == FAILED


def test_a_code_google_refuses_goes_back_to_the_home_page(client, db, monkeypatch):
    refused = httpx.Response(400, request=httpx.Request("POST", "https://oauth2.googleapis.com/token"))
    monkeypatch.setattr(httpx, "post", lambda *_, **__: refused)
    client.cookies.set("oauth_state", "s1")
    res = client.get("/auth/google/callback", params={"code": "used", "state": "s1"}, follow_redirects=False)
    assert res.headers["location"] == FAILED


def test_data_changing_request_from_another_origin_is_rejected(client, db):
    sign_in(client, db)
    res = client.post("/api/me/consent", headers={"Origin": "https://evil.example"})
    assert res.status_code == 403
    assert client.post("/api/me/consent", headers={"Origin": settings.frontend_origin}).status_code == 204
