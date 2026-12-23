import logging
import secrets

import httpx
from fastapi import APIRouter, Cookie, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import delete, select, update

from app import google
from app.auth import Db, create_session
from app.config import settings
from app.db import utcnow
from app.models import Account, Session, User

log = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

STATE_COOKIE = "oauth_state"


def _cookie_args(max_age: int | None = None) -> dict:
    return {"httponly": True, "secure": settings.cookie_secure, "samesite": "lax", "path": "/", "max_age": max_age}


@router.get("/google/login")
def google_login() -> RedirectResponse:
    state = secrets.token_urlsafe(24)
    res = RedirectResponse(google.login_url(state))
    res.set_cookie(STATE_COOKIE, state, **_cookie_args(600))
    return res


# The browser comes here from Google, so a failure (cancelled, too late, link used twice) goes to the home page too.
@router.get("/google/callback")
def google_callback(db: Db, code: str = "", state: str = "", oauth_state: str | None = Cookie(default=None)) -> RedirectResponse:
    failed = RedirectResponse(f"{settings.frontend_origin}/?login=failed")
    if not code or not oauth_state or not secrets.compare_digest(oauth_state, state):
        return failed
    try:
        profile = google.fetch_profile(code)
    except httpx.HTTPError:
        log.exception("google login failed")
        return failed

    account = db.scalar(select(Account).where(Account.provider == "google", Account.provider_account_id == profile["sub"]))
    if account:
        user_id = account.user_id
    elif not profile.get("email_verified"):  # the address may be someone else's, so it must not open or reserve an account
        return failed
    else:
        # Same Google email as an existing user (e.g. created by the Next.js app) reuses that user.
        user = db.scalar(select(User).where(User.email == profile.get("email")))
        if not user:
            user = User(
                name=profile.get("name"),
                email=profile.get("email"),
                image=profile.get("picture"),
                email_verified=utcnow(),
            )
            db.add(user)
            db.flush()
        db.add(Account(user_id=user.id, type="oidc", provider="google", provider_account_id=profile["sub"]))
        user_id = user.id
    if profile.get("email_verified"):  # users made by the Next.js app have no mark, and the admin check needs it
        mine = (User.id == user_id, User.email == profile.get("email"), User.email_verified.is_(None))
        db.execute(update(User).where(*mine).values(email_verified=utcnow()))
    db.commit()

    token, _ = create_session(db, user_id)
    res = RedirectResponse(settings.frontend_origin)
    res.set_cookie(settings.session_cookie, token, **_cookie_args(settings.session_days * 86400))
    res.delete_cookie(STATE_COOKIE, path="/")
    return res


@router.post("/logout", status_code=204)
def logout(db: Db, response: Response, token: str | None = Cookie(default=None, alias=settings.session_cookie)) -> None:
    if token:
        db.execute(delete(Session).where(Session.session_token == token))
        db.commit()
    response.delete_cookie(settings.session_cookie, path="/")
