"""Settings the admin changes while the server runs: one database row, kept in memory."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import SessionLocal
from app.models import AppSetting

# shortcut: read at startup and on save only, because a query costs 0.3 s per request; enough for one server process,
# several would each keep their own copy.
# These values hold until load() runs, so scripts without the server (evals/) need no database.
_row = AppSetting(daily_limit=10, ai_enabled=True, notice="", model=None)


def current() -> AppSetting:
    return _row


def current_model() -> str:
    return _row.model or settings.llm_model


def load() -> None:
    global _row
    with SessionLocal() as db:
        _row = db.scalars(select(AppSetting)).one()


def save(db: Session, **values) -> None:
    global _row
    row = db.scalars(select(AppSetting)).one()
    for name, value in values.items():
        setattr(row, name, value)
    db.commit()
    _row = row
