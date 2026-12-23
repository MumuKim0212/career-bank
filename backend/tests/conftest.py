"""API tests run against a scratch Postgres (docker compose -f docker-compose.dev.yml up -d), in their own database."""

import os

import psycopg
import pytest

ADMIN_URL = "postgresql://career:career@localhost:54330/postgres"
TEST_DB = os.environ.get("TEST_DB", "career_test")  # set it to run two test processes at once
os.environ["DATABASE_URL"] = f"postgresql+psycopg://career:career@localhost:54330/{TEST_DB}"
os.environ["COOKIE_SECURE"] = "false"  # the test client talks plain http

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import settings


@pytest.fixture(scope="session")
def _database():
    try:
        with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
            if not admin.execute("select 1 from pg_database where datname = %s", (TEST_DB,)).fetchone():
                admin.execute(f'create database "{TEST_DB}"')
    except psycopg.OperationalError:
        if "CI" in os.environ:  # there a skip would look like a pass
            raise
        pytest.skip("local Postgres is not running (docker compose -f docker-compose.dev.yml up -d)")

    from alembic.config import Config

    from alembic import command
    from app.llm.checkpointer import get_checkpointer

    command.downgrade(Config("alembic.ini"), "base")
    command.upgrade(Config("alembic.ini"), "head")  # also proves the baseline migration runs on an empty DB
    get_checkpointer()  # as the server does when it starts


@pytest.fixture
def db(_database):
    from app import app_settings
    from app.db import SessionLocal, engine

    with SessionLocal() as session:
        session.execute(text('truncate "user" cascade'))
        session.execute(text("delete from app_setting"))
        session.execute(text("insert into app_setting (id) values (1)"))
        session.commit()
        app_settings.load()
        yield session
    engine.dispose()


@pytest.fixture
def client(db):
    from app.main import app

    return TestClient(app)


def sign_in(client: TestClient, db, email: str = "a@example.com") -> str:
    """Creates a user with a session and returns the user id; the client keeps the cookie."""
    from app.auth import create_session
    from app.models import User

    user = User(email=email, name=email)
    db.add(user)
    db.commit()
    token, _ = create_session(db, user.id)
    client.cookies.set(settings.session_cookie, token)
    return user.id
