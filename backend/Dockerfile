FROM python:3.13-slim

COPY --from=ghcr.io/astral-sh/uv:0.12 /uv /bin/uv

WORKDIR /app
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1

COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-cache --compile-bytecode

COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app

RUN useradd --no-create-home app
USER app

# One process only: the "already running" check (app/llm/runner.py) and the admin settings (app/app_settings.py) are in memory.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "9602"]
