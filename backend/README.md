# backend

FastAPI + SQLAlchemy 2 + Alembic. Uses the Neon DB and tables created by the former Next.js app (branch `legacy/nextjs`).

```
uv sync
docker compose -f docker-compose.dev.yml up -d        # local scratch Postgres on :54330
cp .env.example .env
uv run alembic upgrade head                           # empty DB only
uv run uvicorn app.main:app --reload
uv run pytest                                         # API tests need the scratch Postgres; GitHub runs them when a push changes backend/
uv run python ../evals/verification/run_backend.py 3 <tag>   # verifier evaluation, needs GOOGLE_API_KEY
uv run python -m app.metrics                          # pilot metrics for the DB in DATABASE_URL
```

The production Neon DB was marked with `alembic stamp 0001` on 2026-12-22. Alembic owns the schema from there.

Settings come from `.env` / environment (`app/config.py`): `DATABASE_URL`, `FRONTEND_ORIGIN`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_API_KEY`, `LLM_MODEL`, `ADMIN_EMAIL`.
The admin can change the model, the daily AI call limit, the AI switch and the notice at `/admin/settings` (table `app_setting`, `app/app_settings.py`);
`LLM_MODEL` is the model until one is picked there. Local dev needs the redirect URI registered on the Google OAuth client.

Production: `Dockerfile` and `docker-compose.prod.yml` (port 9602 on localhost, behind the host's Cloudflare Tunnel). Steps in `docs/cutover.md`.

LLM flows (`app/llm`, spec in `docs/llm-spec.md`): checkpoints live in the `langgraph_py` schema, created when the server starts.
`DATABASE_URL` must be a direct connection, not Neon's pooled `-pooler` host. Run a single server process: the
"already running" check and the admin settings are in memory. Tests use a fake model and a local stand-in for the Gemini API, so they need no key.
