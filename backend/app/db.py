from collections.abc import Iterator
from datetime import UTC, datetime, time, timedelta
from time import monotonic

import psycopg
from sqlalchemy import create_engine, event
from sqlalchemy.exc import InvalidatePoolError
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings

# Neon drops connections that sit idle, so only those are checked before use: a check costs a round trip.
# shortcut: a connection dropped within these seconds fails one request; go back to pool_pre_ping if that shows up.
PING_AFTER = 30

engine = create_engine(settings.database_url)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


@event.listens_for(engine, "checkin")
def _mark_used(_conn, record) -> None:
    record.info["used"] = monotonic()


@event.listens_for(engine, "checkout")
def _ping_if_idle(conn, record, _proxy) -> None:
    if "used" in record.info and monotonic() - record.info["used"] > PING_AFTER:
        try:
            engine.dialect.do_ping(conn)
        except psycopg.Error as e:
            raise InvalidatePoolError from e  # the pool reconnects


def get_session() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session


# Columns are `timestamp without time zone` holding UTC (what Drizzle wrote), so times stay naive UTC.
def utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


KST = timedelta(hours=9)  # days are counted in Korea


# The last midnight in Korea, in UTC like the columns.
def today_start() -> datetime:
    return datetime.combine((utcnow() + KST).date(), time()) - KST
