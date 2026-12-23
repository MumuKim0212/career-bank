"""LangGraph checkpoints in Postgres, in their own schema: the Next.js app's checkpoints (schema `langgraph`) are not readable here."""

import atexit
import threading
from time import monotonic

from langgraph.checkpoint.postgres import PostgresSaver
from psycopg import sql
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app import db
from app.config import settings

SCHEMA = "langgraph_py"

_saver: PostgresSaver | None = None
_lock = threading.Lock()


# Same rule as the main pool (app/db.py).
def _mark_used(conn) -> None:
    conn.used = monotonic()


def _ping_if_idle(conn) -> None:
    if hasattr(conn, "used") and monotonic() - conn.used > db.PING_AFTER:
        ConnectionPool.check_connection(conn)


def get_checkpointer() -> PostgresSaver:
    global _saver
    with _lock:
        if _saver is None:
            pool = ConnectionPool(
                settings.database_url.replace("+psycopg", "", 1),
                kwargs={
                    "autocommit": True, "prepare_threshold": 0, "row_factory": dict_row,
                    "options": f"-c search_path={SCHEMA}",  # needs a direct connection; poolers such as Neon's reject it
                },
                min_size=0, max_size=5, check=_ping_if_idle, reset=_mark_used, open=True,
            )  # fmt: skip
            atexit.register(pool.close)  # stops its worker threads
            with pool.connection() as conn:
                conn.execute(sql.SQL("create schema if not exists {}").format(sql.Identifier(SCHEMA)))
            saver = PostgresSaver(pool)
            saver.setup()  # idempotent
            _saver = saver
    return _saver
