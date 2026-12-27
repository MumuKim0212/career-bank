import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import delete

from app import app_settings
from app.config import settings
from app.db import SessionLocal, utcnow
from app.llm.checkpointer import get_checkpointer
from app.models import ErrorLog, Visit
from app.routers import admin, auth, claims, cover_letters, experiences, imports, me, stories, visits

log = logging.getLogger(__name__)

KEEP = timedelta(days=90)  # the privacy policy (frontend/src/pages/legal.tsx) states this period


def delete_old_records() -> None:
    with SessionLocal.begin() as db:
        for model in (Visit, ErrorLog):
            db.execute(delete(model).where(model.created_at < utcnow() - KEEP))


async def _clean_up_daily() -> None:
    while True:
        try:
            await asyncio.to_thread(delete_old_records)
        except Exception:
            log.exception("old records not deleted")
        await asyncio.sleep(24 * 60 * 60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await asyncio.to_thread(app_settings.load)  # no start without it: the defaults would ignore a stop or a limit
    await asyncio.to_thread(get_checkpointer)  # in a request, creating its tables would wait for that request's transaction
    task = asyncio.create_task(_clean_up_daily())
    yield
    task.cancel()


app = FastAPI(title="career-bank", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware, allow_origins=[settings.frontend_origin], allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
)


# CSRF: the session cookie is SameSite=Lax, and a browser that sends an Origin on a data-changing request must send ours.
@app.middleware("http")
async def same_origin_for_writes(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin and origin != settings.frontend_origin:
        return JSONResponse({"detail": "bad origin"}, status_code=403)
    return await call_next(request)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# The privacy policy names the admin as its contact. Public, like the policy.
@app.get("/api/contact")
def contact() -> dict[str, str]:
    return {"email": settings.admin_email}


for r in (auth, me, experiences, stories, claims, imports, cover_letters, admin, visits):
    app.include_router(r.router)
