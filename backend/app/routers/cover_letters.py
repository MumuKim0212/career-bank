from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import Field
from sqlalchemy import desc, select

from app.auth import ConsentedUserId, Db, UserId
from app.db import utcnow
from app.lib.tech_dictionary import unused_tags
from app.lib.verify import split_segments
from app.llm import cover_letter as graph
from app.llm.guide import GUIDES
from app.llm.runner import is_running, start_step
from app.models import CoverLetter, Experience, ExperienceTag
from app.schemas import AnswersIn, Api, ChooseIn, CompletedIn, CoverLetterIn, DecisionsIn

router = APIRouter(prefix="/api/cover-letters", tags=["cover-letters"])


class CoverLetterListItem(Api):
    id: str
    question: str
    content: str | None


class CoverLetterOut(CoverLetterListItem):
    char_limit: int
    char_limit_unit: str
    posting: str | None
    verification: list[dict[str, Any]] | None
    completed_at: datetime | None
    selection: dict[str, Any] | None
    follow_up: list[dict[str, Any]] | None
    created_at: datetime


class Created(Api):
    id: str


class GuideOut(Api):
    type: str
    asks: str
    flow: str
    tip: str
    avoid: str


class ExperienceRef(Api):
    id: str
    title: str


class UnusedOut(Api):
    name: str
    experiences: list[ExperienceRef]


class PendingOut(Api):
    status: Literal["running", "choose", "answer", "done", "failed"]
    choice: dict[str, Any] | None = None  # picks, options, requirements
    questions: list[str] = Field(default_factory=list)


def _owned(db: Db, user_id: str, id: str) -> CoverLetter:
    row = db.scalar(select(CoverLetter).where(CoverLetter.id == id, CoverLetter.user_id == user_id))
    if not row:
        raise HTTPException(404, "cover letter not found")
    return row


@router.get("")
def list_cover_letters(user_id: UserId, db: Db) -> list[CoverLetterListItem]:
    rows = db.scalars(select(CoverLetter).where(CoverLetter.user_id == user_id).order_by(desc(CoverLetter.created_at)))
    return [CoverLetterListItem.model_validate(r) for r in rows]


# Writing hints per question type: the same text the prompts use. Declared before /{id}, which would match it.
@router.get("/guides")
def list_guides(_: UserId) -> list[GuideOut]:
    return [GuideOut.model_validate(g) for g in GUIDES]


@router.get("/{id}")
def get_cover_letter(id: str, user_id: UserId, db: Db) -> CoverLetterOut:
    return CoverLetterOut.model_validate(_owned(db, user_id, id))


# Keywords the posting asks for and the user has, but the answer leaves out. Skills the user lacks are not reported.
@router.get("/{id}/unused")
def list_unused(id: str, user_id: UserId, db: Db) -> list[UnusedOut]:
    cover = _owned(db, user_id, id)
    requirements = (cover.selection or {}).get("requirements")  # missing in rows saved before it was kept
    if not requirements or not cover.content:
        return []
    rows = db.execute(
        select(ExperienceTag.name, Experience.id, Experience.title)
        .join(Experience, ExperienceTag.experience_id == Experience.id)
        .where(Experience.user_id == user_id)
        .order_by(ExperienceTag.kind.desc(), ExperienceTag.name, Experience.title)
    ).all()
    return [
        UnusedOut(name=name, experiences=[ExperienceRef(id=r.id, title=r.title) for r in rows if r.name == name])
        for name in unused_tags(requirements, cover.content, [r.name for r in rows])
    ]


# User decisions on ungrounded sentences. Deleting removes the sentence from the text; every choice is recorded.
@router.post("/{id}/decisions", response_model=CoverLetterOut)
def decide(id: str, body: DecisionsIn, user_id: UserId, db: Db) -> CoverLetterOut:
    cover = _owned(db, user_id, id)
    if not cover.content or cover.verification is None:
        raise HTTPException(409, "nothing to decide")
    verification = []
    for i, v in enumerate(cover.verification):
        choice = body.decisions.get(i)
        if v.get("grounded") or v.get("decision") or not choice:
            verification.append(v)
            continue
        evidence = choice.evidence.strip()
        if choice.decision == "evidence" and not evidence:
            verification.append(v)
            continue
        verification.append(
            {**v, "decision": choice.decision, **({"evidence": evidence} if choice.decision == "evidence" else {})}
        )
    deleted = {v["text"] for v in verification if v.get("decision") == "delete"}
    cover.content = "".join(seg for seg in split_segments(cover.content) if seg.strip() not in deleted).strip()
    cover.verification = verification
    db.commit()
    return CoverLetterOut.model_validate(cover)


# Success metric: the user marks the letter as finished for a real application (toggle).
@router.put("/{id}/completed", response_model=CoverLetterOut)
def complete(id: str, body: CompletedIn, user_id: UserId, db: Db) -> CoverLetterOut:
    cover = _owned(db, user_id, id)
    cover.completed_at = utcnow() if body.done else None
    db.commit()
    return CoverLetterOut.model_validate(cover)


def _run(tasks: BackgroundTasks, user_id: str, row: CoverLetter) -> None:
    def run() -> None:
        graph.run_cover(user_id, row.id, row.question, row.char_limit, row.char_limit_unit, row.posting)

    start_step(tasks, CoverLetter, row.id, graph.thread_id(user_id, row.id), run, run)


# The question is saved first; on LLM failure /pending reports "failed" and the page offers a retry.
@router.post("", status_code=201)
def start_cover_letter(body: CoverLetterIn, user_id: ConsentedUserId, db: Db, tasks: BackgroundTasks) -> Created:
    row = CoverLetter(
        user_id=user_id, question=body.question.strip(), posting=body.posting,
        char_limit=body.char_limit, char_limit_unit=body.char_limit_unit,
    )  # fmt: skip
    db.add(row)
    db.commit()
    _run(tasks, user_id, row)
    return Created(id=row.id)


@router.get("/{id}/pending")
def get_pending(id: str, user_id: UserId, db: Db) -> PendingOut:
    if _owned(db, user_id, id).content is not None:
        return PendingOut(status="done")
    if is_running(graph.thread_id(user_id, id)):
        return PendingOut(status="running")
    pending = graph.cover_pending(user_id, id)
    if not pending:
        return PendingOut(status="failed")
    if "questions" in pending:
        return PendingOut(status="answer", questions=pending["questions"])
    return PendingOut(status="choose", choice=pending)


# The thread must be waiting for this very step: a repeated request must not answer the next one.
def _resume(tasks: BackgroundTasks, id: str, user_id: str, db: Db, step: str, value: list[str]) -> None:
    row = _owned(db, user_id, id)
    if get_pending(id, user_id, db).status != step:
        raise HTTPException(409, f"not waiting for {step}")
    db.commit()
    start_step(
        tasks, CoverLetter, id, graph.thread_id(user_id, id),
        lambda: graph.resume_cover(user_id, id, value),
        lambda: graph.run_cover(user_id, id, row.question, row.char_limit, row.char_limit_unit, row.posting),
    )  # fmt: skip


@router.post("/{id}/choose", status_code=204)
def choose(id: str, body: ChooseIn, user_id: ConsentedUserId, db: Db, tasks: BackgroundTasks) -> None:
    _resume(tasks, id, user_id, db, "choose", body.ids)


@router.post("/{id}/answers", status_code=204)
def answer(id: str, body: AnswersIn, user_id: ConsentedUserId, db: Db, tasks: BackgroundTasks) -> None:
    _resume(tasks, id, user_id, db, "answer", body.answers)


@router.post("/{id}/retry", status_code=204)
def retry(id: str, user_id: ConsentedUserId, db: Db, tasks: BackgroundTasks) -> None:
    row = _owned(db, user_id, id)
    if get_pending(id, user_id, db).status != "failed":
        raise HTTPException(409, "nothing to retry")
    db.commit()
    _run(tasks, user_id, row)
