from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import select

from app.auth import Db, require_admin
from app.models import CoverLetter, Source, User
from app.schemas import Api

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])


class ErrorOut(Api):
    kind: Literal["import", "cover_letter"]
    id: str
    email: str | None
    error: str
    created_at: datetime  # when the row was made; the time of the failure is not stored


# The last failure of each import and cover letter. The next success clears it.
@router.get("/errors")
def list_errors(db: Db) -> list[ErrorOut]:
    out = []
    for kind, model in (("import", Source), ("cover_letter", CoverLetter)):
        rows = db.execute(
            select(model.id, model.last_error, model.created_at, User.email)
            .join(User, model.user_id == User.id)
            .where(model.last_error.is_not(None))
        )
        out += [ErrorOut(kind=kind, id=r.id, email=r.email, error=r.last_error, created_at=r.created_at) for r in rows]
    return sorted(out, key=lambda e: e.created_at, reverse=True)
