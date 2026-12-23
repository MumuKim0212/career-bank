from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, UploadFile
from pydantic import Field
from sqlalchemy import func, select

from app.auth import ConsentedUserId, Db, UserId
from app.extract import MAX_FILE, ExtractError, extract_text
from app.llm import ingest
from app.llm.runner import is_running, start_step
from app.models import Experience, Source
from app.schemas import Api, ImportIn, IngestAnswers

router = APIRouter(prefix="/api/imports", tags=["imports"])


class Extracted(Api):
    text: str
    file_name: str


class Created(Api):
    id: str


class QuestionOut(Api):
    key: str
    field: str
    text: str


class ExperienceRef(Api):
    id: str
    title: str


Status = Literal["running", "questions", "done", "failed"]


class ImportListItem(Api):
    id: str
    name: str
    status: Status


class ImportOut(Api):
    status: Status
    questions: list[QuestionOut] = Field(default_factory=list)
    experiences: list[ExperienceRef] = Field(default_factory=list)


def _owned(db: Db, user_id: str, id: str) -> Source:
    row = db.scalar(select(Source).where(Source.id == id, Source.user_id == user_id))
    if not row:
        raise HTTPException(404, "import not found")
    return row


@router.post("/extract")
def extract(file: UploadFile, _: UserId) -> Extracted:
    name = file.filename or ""
    try:
        return Extracted(text=extract_text(name, file.file.read(MAX_FILE + 1)), file_name=name)
    except ExtractError as e:
        raise HTTPException(400, str(e)) from e


# The source is saved first; on LLM failure the status endpoint reports "failed" and the text is not lost.
@router.post("", status_code=201)
def start_import(body: ImportIn, user_id: ConsentedUserId, db: Db, tasks: BackgroundTasks) -> Created:
    kind = "resume" if body.file_name else "chat"
    row = Source(user_id=user_id, kind=kind, file_name=body.file_name, content=body.content.strip())
    db.add(row)
    db.flush()
    _run(tasks, user_id, row)
    db.commit()  # after start_step: a refused start saves nothing
    return Created(id=row.id)


def _run(tasks: BackgroundTasks, user_id: str, row: Source) -> None:
    def run() -> None:
        ingest.run_ingest(user_id, row.id, row.content)

    start_step(tasks, Source, row.id, ingest.thread_id(user_id, row.id), run, run)


def _progress(user_id: str, id: str) -> tuple[Status, list[dict]]:
    if is_running(ingest.thread_id(user_id, id)):
        return "running", []
    questions, saved = ingest.ingest_state(user_id, id)
    if questions:
        return "questions", questions
    return ("failed" if saved is None else "done"), []


# Unfinished imports, newest first: after its page is closed, nothing else leads back to one.
# shortcut: looks at the five newest without experiences, each costs a round trip; keep the status on the row to show more.
@router.get("")
def list_imports(user_id: UserId, db: Db) -> list[ImportListItem]:
    has_experiences = select(Experience.id).where(Experience.source_id == Source.id).exists()
    rows = db.execute(
        select(Source.id, func.coalesce(Source.file_name, func.left(Source.content, 60)))
        .where(Source.user_id == user_id, ~has_experiences)
        .order_by(Source.created_at.desc())
        .limit(5)
    ).all()
    items = [ImportListItem(id=id, name=name, status=_progress(user_id, id)[0]) for id, name in rows]
    return [i for i in items if i.status != "done"]


@router.get("/{id}")
def get_import(id: str, user_id: UserId, db: Db) -> ImportOut:
    _owned(db, user_id, id)
    status, questions = _progress(user_id, id)
    if status in ("running", "questions"):
        return ImportOut(status=status, questions=[QuestionOut(**q) for q in questions])
    rows = db.scalars(select(Experience).where(Experience.source_id == id).order_by(Experience.created_at)).all()
    if rows:  # also without a thread: imported by the Next.js app
        status = "done"
    return ImportOut(status=status, experiences=[ExperienceRef.model_validate(e) for e in rows])


@router.post("/{id}/answers", status_code=204)
def answer_import(id: str, body: IngestAnswers, user_id: ConsentedUserId, db: Db, tasks: BackgroundTasks) -> None:
    row = _owned(db, user_id, id)
    if not ingest.ingest_state(user_id, id)[0]:
        raise HTTPException(409, "nothing to answer")
    db.commit()
    start_step(
        tasks, Source, id, ingest.thread_id(user_id, id),
        lambda: ingest.resume_ingest(user_id, id, body.answers),
        lambda: ingest.run_ingest(user_id, id, row.content),
    )  # fmt: skip


@router.post("/{id}/retry", status_code=204)
def retry_import(id: str, user_id: ConsentedUserId, db: Db, tasks: BackgroundTasks) -> None:
    row = _owned(db, user_id, id)
    if get_import(id, user_id, db).status != "failed":
        raise HTTPException(409, "nothing to retry")
    db.commit()
    _run(tasks, user_id, row)
