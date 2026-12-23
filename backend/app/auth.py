import secrets
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from app import app_settings
from app.config import settings
from app.db import get_session, today_start, utcnow
from app.models import AiCall, Session, User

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


_KEEP = "저장된 내용은 그대로 있습니다. 이 화면에 입력하던 내용은 저장되지 않았으니 복사해 두고"


# For every request that starts an AI step: user text goes to Google Gemini, so recorded consent is required first.
# The limit counts today's successful calls. Steps already running finish, so a user can end up a few calls over it.
def require_consent(user_id: UserId, db: Db) -> str:
    today = (AiCall.user_id == User.id, AiCall.error.is_(None), AiCall.created_at >= today_start())
    used = select(func.count()).where(*today).scalar_subquery()
    row = db.execute(select(User.llm_consent_at, used.label("used")).where(User.id == user_id)).one_or_none()
    if not row or not row.llm_consent_at:
        raise HTTPException(403, "llm consent required")
    now = app_settings.current()
    if not now.ai_enabled:
        raise HTTPException(429, f"지금은 AI 기능을 잠시 멈췄습니다. {_KEEP} 나중에 이어서 해 주세요.")
    if row.used >= now.daily_limit:
        raise HTTPException(429, f"오늘 쓸 수 있는 AI 호출 {now.daily_limit}회를 모두 썼습니다. {_KEEP} 내일 이어서 해 주세요.")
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
