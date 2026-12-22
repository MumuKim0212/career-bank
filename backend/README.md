# backend

FastAPI + SQLAlchemy 2 + Alembic. Same Neon DB and tables as the Next.js app.

```
uv sync
docker compose -f docker-compose.dev.yml up -d        # local scratch Postgres on :54330
cp .env.example .env
uv run alembic upgrade head                           # empty DB only
uv run uvicorn app.main:app --reload
uv run pytest                                         # API tests need the scratch Postgres
uv run python ../evals/verification/run_backend.py 3 <tag>   # verifier evaluation, needs GOOGLE_API_KEY
uv run python -m app.metrics                          # pilot metrics for the DB in DATABASE_URL
```

Existing Neon DB: it already has the tables, so mark the baseline instead of running it: `uv run alembic stamp 0001`.
Do this once, when the Python backend takes over. Until then Drizzle owns the schema.

Settings come from `.env` / environment (`app/config.py`): `DATABASE_URL`, `FRONTEND_ORIGIN`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_API_KEY`, `LLM_MODEL`. Local dev needs the redirect URI registered on the Google OAuth client.

Production: `Dockerfile` and `docker-compose.prod.yml` (port 9602 on localhost, behind the host's Cloudflare Tunnel). Steps in `docs/cutover.md`.

LLM flows (`app/llm`, spec in `docs/llm-spec.md`): checkpoints live in the `langgraph_py` schema, created on first use.
`DATABASE_URL` must be a direct connection, not Neon's pooled `-pooler` host. Run a single server process: the
"already running" check is in memory. Tests use a fake model and a local stand-in for the Gemini API, so they need no key.
