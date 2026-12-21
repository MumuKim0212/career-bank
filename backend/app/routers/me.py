from fastapi import APIRouter, HTTPException
from sqlalchemy import delete, text

from app.auth import Db, UserId
from app.db import utcnow
from app.models import User
from app.schemas import Api, DeleteAccountIn

router = APIRouter(prefix="/api/me", tags=["me"])


class Me(Api):
    id: str
    name: str | None
    email: str | None
    image: str | None
    llm_consent: bool


@router.get("")
def get_me(user_id: UserId, db: Db) -> Me:
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(401, "not signed in")
    return Me(id=u.id, name=u.name, email=u.email, image=u.image, llm_consent=u.llm_consent_at is not None)


@router.post("/consent", status_code=204)
def consent(user_id: UserId, db: Db) -> None:
    db.get(User, user_id).llm_consent_at = utcnow()  # type: ignore[union-attr]
    db.commit()


# Deletes the user row (all owned tables cascade) and every LangGraph thread scoped to the user.
@router.delete("", status_code=204)
def delete_account(body: DeleteAccountIn, user_id: UserId, db: Db) -> None:
    if not body.confirm:
        raise HTTPException(400, "confirmation required")
    if db.scalar(text("select to_regclass('langgraph.checkpoints')")):  # schema exists once the LLM graphs have run
        for table in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
            db.execute(text(f"delete from langgraph.{table} where starts_with(thread_id, :prefix)"), {"prefix": f"{user_id}:"})
    db.execute(delete(User).where(User.id == user_id))
    db.commit()
