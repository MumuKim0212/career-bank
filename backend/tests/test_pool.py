"""Both connection pools check a connection only after it sat idle, and replace it when it is dead."""

import psycopg
import pytest

from app import db as app_db
from app.llm.checkpointer import ConnectionPool, get_checkpointer
from tests.conftest import ADMIN_URL, TEST_DB, sign_in


def drop_connections():
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute("select pg_terminate_backend(pid, 5000) from pg_stat_activity where datname = %s", (TEST_DB,))


def use_checkpointer():
    get_checkpointer().get_tuple({"configurable": {"thread_id": "none"}})


@pytest.fixture
def pings(monkeypatch):
    seen = []
    dialect, sa, pool = app_db.engine.dialect, app_db.engine.dialect.do_ping, ConnectionPool.check_connection
    monkeypatch.setattr(dialect, "do_ping", lambda c: (seen.append("engine"), sa(c))[1])
    monkeypatch.setattr(ConnectionPool, "check_connection", staticmethod(lambda c: (seen.append("checkpointer"), pool(c))[1]))
    return seen


def test_busy_connections_are_not_checked(client, db, pings):
    sign_in(client, db)
    for _ in range(3):
        assert client.get("/api/me").status_code == 200
        use_checkpointer()
    assert pings == []


def test_idle_dropped_connections_are_replaced(client, db, pings, monkeypatch):
    sign_in(client, db)
    db.close()
    assert client.get("/api/me").status_code == 200
    use_checkpointer()
    drop_connections()
    monkeypatch.setattr(app_db, "PING_AFTER", -1)  # every connection counts as idle
    assert client.get("/api/me").status_code == 200
    use_checkpointer()
    assert {"engine", "checkpointer"} <= set(pings)
