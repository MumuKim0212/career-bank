"""Runs a graph step in the background: one run per thread, retries, and the last error kept on the row."""

import logging
import threading
import time
from collections.abc import Callable

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy import update

from app.db import SessionLocal
from app.models import CoverLetter, Source

log = logging.getLogger(__name__)

ATTEMPTS = 3

# shortcut: in-process registry, enough for one server process; move it to Postgres before running several.
_running: set[str] = set()
_lock = threading.Lock()


def is_running(prefix: str) -> bool:
    with _lock:
        return any(t.startswith(prefix) for t in _running)


# 4xx other than 429 (bad key, bad request) fails the same way every time, so it is not retried.
# The LangChain wrapper keeps the Google error, which has the status code, as its cause.
def _retryable(e: BaseException | None) -> bool:
    while e:
        code = getattr(e, "code", None)
        if isinstance(code, int):
            return code == 429 or code >= 500
        e = e.__cause__
    return True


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
        _running.add(thread)
    tasks.add_task(_run_step, model, id, thread, first, again)


# On failure the row keeps the message and the status endpoint reports "failed".
def _run_step(model: type[Source] | type[CoverLetter], id: str, thread: str, first: Callable, again: Callable) -> None:
    try:
        error = None
        try:
            run_with_retry(first, again)
        except Exception as e:  # noqa: BLE001 - logged above, kept on the row
            error = str(e)[:500]
        with SessionLocal() as db:
            db.execute(update(model).where(model.id == id).values(last_error=error))
            db.commit()
    finally:
        with _lock:
            _running.discard(thread)
