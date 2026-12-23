import re

from fastapi import APIRouter
from sqlalchemy import asc, select

from app.auth import Db, UserId
from app.db import utcnow
from app.lib.numbers import swap_numbers, unsupported_numbers
from app.models import Experience, NumericClaim, Story
from app.routers.experiences import ATTR
from app.schemas import Api, ClaimUpdateIn

router = APIRouter(prefix="/api/claims", tags=["claims"])


class ClaimOut(Api):
    id: str
    experience_id: str
    experience_title: str
    field: str
    claim: str
    sentence: str  # the sentence that contains the claim, for context
    status: str
    exact_value: str | None


def _sentence(text: str | None, claim: str) -> str:
    return next((s for s in re.split(r"\n|(?<=[.!?])\s", text or "") if not unsupported_numbers(claim, [s])), "")


@router.get("")
def list_claims(user_id: UserId, db: Db) -> list[ClaimOut]:
    rows = db.execute(
        select(NumericClaim, Experience)
        .join(Experience, NumericClaim.experience_id == Experience.id)
        .where(Experience.user_id == user_id)
        .order_by(asc(Experience.title), asc(NumericClaim.field))
    )
    return [
        ClaimOut(
            id=c.id, experience_id=c.experience_id, experience_title=e.title, field=c.field, claim=c.claim,
            sentence=_sentence(getattr(e, ATTR[c.field]), c.claim), status=c.status, exact_value=c.exact_value,
        )
        for c, e in rows
    ]  # fmt: skip


# Only claims of the user's own experiences change. exact_value needs a value; unanswered claims stay unconfirmed.
# An exact value is user input: it replaces the number in the experience and its stories, and nothing is left to confirm.
@router.put("", status_code=204)
def update_claims(body: list[ClaimUpdateIn], user_id: UserId, db: Db) -> None:
    answers = {u.id: u for u in body if u.status != "exact_value" or u.exact_value}
    rows = db.execute(
        select(NumericClaim, Experience)
        .join(Experience, NumericClaim.experience_id == Experience.id)
        .where(Experience.user_id == user_id, NumericClaim.id.in_(answers))
    ).all()
    swaps: dict[Experience, dict[str, dict[str, str]]] = {}  # experience -> field -> number -> exact value
    for c, e in rows:
        u = answers[c.id]
        if u.exact_value and u.status == "exact_value":
            swaps.setdefault(e, {}).setdefault(c.field, {})[c.claim] = u.exact_value
            db.delete(c)
        else:
            c.status, c.exact_value, c.updated_at = u.status, None, utcnow()

    if swaps:
        stories = db.scalars(select(Story).where(Story.experience_id.in_([e.id for e in swaps]))).all()
        for e, by_field in swaps.items():
            for field, numbers in by_field.items():
                _swap(e, ATTR[field], numbers)
            every = {k: v for numbers in by_field.values() for k, v in numbers.items()}
            for s in stories:
                if s.experience_id == e.id:
                    for attr in ("situation", "actions", "results"):
                        _swap(s, attr, every)
    db.commit()


# The pages reset their form when updated_at changes, so an open copy does not bring the old number back.
def _swap(row: Experience | Story, attr: str, numbers: dict[str, str]) -> None:
    old = getattr(row, attr) or ""
    new = swap_numbers(old, numbers)
    if new != old:
        setattr(row, attr, new)
        row.updated_at = utcnow()
