from fastapi import APIRouter, HTTPException
from sqlalchemy import delete, text

from app import app_settings
from app.auth import Db, UserId
from app.db import utcnow
from app.llm.checkpointer import SCHEMA
from app.llm.runner import is_running
from app.models import User
from app.schemas import Api, DeleteAccountIn

router = APIRouter(prefix="/api/me", tags=["me"])


class Me(Api):
    id: str
    name: str | None
    email: str | None
    image: str | None
    llm_consent: bool
    terms_accepted: bool
    notice: str  # to every signed-in user; empty = none


@router.get("")
def get_me(user_id: UserId, db: Db) -> Me:
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(401, "not signed in")
    return Me(
        id=u.id, name=u.name, email=u.email, image=u.image,
        llm_consent=u.llm_consent_at is not None, terms_accepted=u.terms_accepted_at is not None,
        notice=app_settings.current().notice,
    )  # fmt: skip


@router.post("/consent", status_code=204)
def consent(user_id: UserId, db: Db) -> None:
    db.get(User, user_id).llm_consent_at = utcnow()  # type: ignore[union-attr]
    db.commit()


@router.post("/terms", status_code=204)
def accept_terms(user_id: UserId, db: Db) -> None:
    db.get(User, user_id).terms_accepted_at = utcnow()  # type: ignore[union-attr]
    db.commit()


# Deletes the user row (all owned tables cascade) and every LangGraph thread scoped to the user.
@router.delete("", status_code=204)
def delete_account(body: DeleteAccountIn, user_id: UserId, db: Db) -> None:
    if not body.confirm:
        raise HTTPException(400, "confirmation required")
    if is_running(f"{user_id}:"):  # a run in progress would write its checkpoint after the deletion
        raise HTTPException(409, "처리 중인 AI 작업이 있습니다. 끝난 뒤 다시 시도해 주세요.")
    for schema in ("langgraph", SCHEMA):  # the Next.js app's threads and ours
        if not db.scalar(text(f"select to_regclass('{schema}.checkpoints')")):  # exists once the LLM graphs have run
            continue
        for table in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
            db.execute(text(f"delete from {schema}.{table} where starts_with(thread_id, :prefix)"), {"prefix": f"{user_id}:"})
    db.execute(delete(User).where(User.id == user_id))
    db.commit()
