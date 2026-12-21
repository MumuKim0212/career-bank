from collections.abc import Iterator
from datetime import UTC, datetime

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_session() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session


# Columns are `timestamp without time zone` holding UTC (what Drizzle wrote), so times stay naive UTC.
def utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)
