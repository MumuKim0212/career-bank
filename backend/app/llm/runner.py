"""Runs a graph step in the background: one run per thread, retries, and the last error kept on the row."""

import logging
import threading
import time
from collections.abc import Callable

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy import update

from app.db import SessionLocal
from app.models import CoverLetter, ErrorLog, Source

log = logging.getLogger(__name__)

ATTEMPTS = 3
MAX_RUNNING = 3  # per user: every step holds a worker thread, and the daily limit does not see calls still running

# shortcut: in-process registry, enough for one server process; move it to Postgres before running several.
_running: set[str] = set()
_lock = threading.Lock()


def is_running(prefix: str) -> bool:
    with _lock:
        return any(t.startswith(prefix) for t in _running)


# HTTP status of a provider error. The LangChain wrapper keeps the Google error, which has it, as its cause.
def _status(e: BaseException | None) -> int | None:
    while e:
        code = getattr(e, "code", None)
        if isinstance(code, int):
            return code
        e = e.__cause__
    return None


# 4xx other than 429 (bad key, bad request) fails the same way every time, so it is not retried.
def _retryable(e: BaseException) -> bool:
    code = _status(e)
    return code is None or code == 429 or code >= 500


# Only provider errors keep their message: parser and database errors quote the user's text.
def error_message(e: Exception) -> str:
    return str(e)[:500] if _status(e) else type(e).__name__


# `first` runs once; the later attempts run `again`, which resumes the graph from its last checkpoint.
def run_with_retry(first: Callable[[], object], again: Callable[[], object]) -> None:
    for i in range(1, ATTEMPTS + 1):
        try:
            (first if i == 1 else again)()
            return
        except Exception as e:
            log.exception("llm attempt %d/%d failed", i, ATTEMPTS)
            if i == ATTEMPTS or not _retryable(e):
                raise
            time.sleep(i)


# Runs after the response is sent (LLM steps can outlast a proxy's time limit); the status endpoint says "running" meanwhile.
def start_step(
    tasks: BackgroundTasks, model: type[Source] | type[CoverLetter], id: str, thread: str, first: Callable, again: Callable
) -> None:
    with _lock:
        if thread in _running:
            raise HTTPException(409, "already running")
        user = thread.split(":")[0] + ":"
        if sum(t.startswith(user) for t in _running) >= MAX_RUNNING:
            raise HTTPException(
                429, f"AI 작업은 한 번에 {MAX_RUNNING}개까지 할 수 있습니다. 진행 중인 작업이 끝난 뒤 다시 시도해 주세요."
            )
        _running.add(thread)
    tasks.add_task(_run_step, model, id, thread, first, again)


# On failure the row keeps the message and the status endpoint reports "failed".
def _run_step(model: type[Source] | type[CoverLetter], id: str, thread: str, first: Callable, again: Callable) -> None:
    try:
        error = None
        try:
            run_with_retry(first, again)
        except Exception as e:  # noqa: BLE001 - logged above, kept on the row
            error = error_message(e)
        with SessionLocal() as db:
            db.execute(update(model).where(model.id == id).values(last_error=error))
            if error:
                kind = "import" if model is Source else "cover_letter"
                db.add(ErrorLog(user_id=thread.split(":")[0], kind=kind, target_id=id, error=error))
            db.commit()
    finally:
        with _lock:
            _running.discard(thread)
