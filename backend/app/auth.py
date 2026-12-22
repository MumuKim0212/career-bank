import secrets
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.config import settings
from app.db import get_session, utcnow
from app.models import Session, User

Db = Annotated[DbSession, Depends(get_session)]


def create_session(db: DbSession, user_id: str) -> tuple[str, datetime]:
    token = secrets.token_urlsafe(32)
    expires = utcnow() + timedelta(days=settings.session_days)
    db.add(Session(session_token=token, user_id=user_id, expires=expires))
    db.commit()
    return token, expires


def current_user_id(db: Db, token: Annotated[str | None, Cookie(alias=settings.session_cookie)] = None) -> str:
    if token:
        row = db.scalar(select(Session).where(Session.session_token == token))
        if row and row.expires > utcnow():
            return row.user_id
    raise HTTPException(401, "not signed in")


UserId = Annotated[str, Depends(current_user_id)]


# For LLM features: user text goes to Google Gemini, so recorded consent is required first.
def require_consent(user_id: UserId, db: Db) -> str:
    if not db.scalar(select(User.llm_consent_at).where(User.id == user_id)):
        raise HTTPException(403, "llm consent required")
    return user_id


ConsentedUserId = Annotated[str, Depends(require_consent)]


# 404 for everyone else, signed out included: others should not learn that the page exists.
def require_admin(db: Db, token: Annotated[str | None, Cookie(alias=settings.session_cookie)] = None) -> None:
    try:
        user = db.get(User, current_user_id(db, token))
    except HTTPException:
        user = None
    admin = settings.admin_email.lower()
    if not admin or not user or not user.email_verified or (user.email or "").lower() != admin:
        raise HTTPException(404, "Not Found")
