import re

from fastapi import APIRouter
from sqlalchemy import asc, select, update

from app.auth import Db, UserId
from app.db import utcnow
from app.models import Experience, NumericClaim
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
    return next((s for s in re.split(r"\n|(?<=[.!?])\s", text or "") if claim in s), "")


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
@router.put("", status_code=204)
def update_claims(body: list[ClaimUpdateIn], user_id: UserId, db: Db) -> None:
    owned = select(Experience.id).where(Experience.user_id == user_id)
    for u in body:
        if u.status == "exact_value" and not u.exact_value:
            continue
        db.execute(
            update(NumericClaim)
            .where(NumericClaim.id == u.id, NumericClaim.experience_id.in_(owned))
            .values(status=u.status, exact_value=u.exact_value if u.status == "exact_value" else None, updated_at=utcnow())
        )
    db.commit()
