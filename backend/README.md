# backend

FastAPI + SQLAlchemy 2 + Alembic. Same Neon DB and tables as the Next.js app.

```
uv sync
docker compose -f docker-compose.dev.yml up -d        # local scratch Postgres on :54330
cp .env.example .env
uv run alembic upgrade head                           # empty DB only
uv run uvicorn app.main:app --reload
uv run pytest                                         # API tests need the scratch Postgres
uv run python -m app.metrics                          # pilot metrics for the DB in DATABASE_URL
```

Existing Neon DB: it already has the tables, so mark the baseline instead of running it: `uv run alembic stamp 0001`.
Do this once, when the Python backend takes over. Until then Drizzle owns the schema.

Settings come from `.env` / environment (`app/config.py`): `DATABASE_URL`, `FRONTEND_ORIGIN`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`. Local dev needs the redirect URI registered on the Google OAuth client.
