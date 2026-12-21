from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException
from sqlalchemy import desc, select

from app.auth import Db, UserId
from app.db import utcnow
from app.lib.verify import split_segments
from app.models import CoverLetter
from app.schemas import Api, CompletedIn, DecisionsIn

router = APIRouter(prefix="/api/cover-letters", tags=["cover-letters"])


class CoverLetterListItem(Api):
    id: str
    question: str
    content: str | None


class CoverLetterOut(CoverLetterListItem):
    char_limit: int
    posting: str | None
    verification: list[dict[str, Any]] | None
    completed_at: datetime | None
    selection: dict[str, Any] | None
    follow_up: list[dict[str, Any]] | None
    created_at: datetime


def _owned(db: Db, user_id: str, id: str) -> CoverLetter:
    row = db.scalar(select(CoverLetter).where(CoverLetter.id == id, CoverLetter.user_id == user_id))
    if not row:
        raise HTTPException(404, "cover letter not found")
    return row


@router.get("")
def list_cover_letters(user_id: UserId, db: Db) -> list[CoverLetterListItem]:
    rows = db.scalars(select(CoverLetter).where(CoverLetter.user_id == user_id).order_by(desc(CoverLetter.created_at)))
    return [CoverLetterListItem.model_validate(r) for r in rows]


@router.get("/{id}")
def get_cover_letter(id: str, user_id: UserId, db: Db) -> CoverLetterOut:
    return CoverLetterOut.model_validate(_owned(db, user_id, id))


# User decisions on ungrounded sentences. Deleting removes the sentence from the text; every choice is recorded.
@router.post("/{id}/decisions", response_model=CoverLetterOut)
def decide(id: str, body: DecisionsIn, user_id: UserId, db: Db) -> CoverLetterOut:
    cover = _owned(db, user_id, id)
    if not cover.content or cover.verification is None:
        raise HTTPException(409, "nothing to decide")
    verification = []
    for i, v in enumerate(cover.verification):
        choice = body.decisions.get(i)
        if v.get("grounded") or v.get("decision") or not choice:
            verification.append(v)
            continue
        evidence = choice.evidence.strip()
        if choice.decision == "evidence" and not evidence:
            verification.append(v)
            continue
        verification.append(
            {**v, "decision": choice.decision, **({"evidence": evidence} if choice.decision == "evidence" else {})}
        )
    deleted = {v["text"] for v in verification if v.get("decision") == "delete"}
    cover.content = "".join(seg for seg in split_segments(cover.content) if seg.strip() not in deleted).strip()
    cover.verification = verification
    db.commit()
    return CoverLetterOut.model_validate(cover)


# Success metric: the user marks the letter as finished for a real application (toggle).
@router.put("/{id}/completed", response_model=CoverLetterOut)
def complete(id: str, body: CompletedIn, user_id: UserId, db: Db) -> CoverLetterOut:
    cover = _owned(db, user_id, id)
    cover.completed_at = utcnow() if body.done else None
    db.commit()
    return CoverLetterOut.model_validate(cover)
