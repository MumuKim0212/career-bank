import re
from typing import Annotated

from fastapi import APIRouter, Request
from pydantic import Field
from sqlalchemy import select

from app.auth import Db, UserId
from app.models import User, Visit
from app.schemas import Api

router = APIRouter(prefix="/api/visits", tags=["visits"])

UUID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")


class VisitIn(Api):
    path: Annotated[str, Field(max_length=200, pattern=r"^/[a-z0-9/-]*$")]


# The frontend Worker overwrites X-Client-IP, and the firewall lets /api through only with the Worker's secret.
# Cloudflare sets CF-Connecting-IP itself, and the port is open to its tunnel only.
@router.post("", status_code=204)
def add_visit(body: VisitIn, user_id: UserId, db: Db, request: Request) -> None:
    if not db.scalar(select(User.terms_accepted_at).where(User.id == user_id)):
        return
    headers = request.headers
    ip = headers.get("x-client-ip") or headers.get("cf-connecting-ip") or (request.client.host if request.client else "")
    db.add(Visit(user_id=user_id, path=UUID.sub(":id", body.path), ip=ip))
    db.commit()
