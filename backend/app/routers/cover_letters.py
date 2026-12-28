from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import Field
from sqlalchemy import and_, desc, func, select

from app.auth import ConsentedUserId, Db, UserId
from app.db import utcnow
from app.lib.tech_dictionary import Pick, unused_with_reasons
from app.lib.verify import split_segments
from app.llm import cover_letter as graph
from app.llm.guide import GUIDES
from app.llm.runner import is_running, start_step
from app.models import CoverLetter, Experience, ExperienceTag, FieldProvenance, Story
from app.schemas import AnswersIn, Api, ChooseIn, CompletedIn, CoverLetterIn, DecisionsIn

router = APIRouter(prefix="/api/cover-letters", tags=["cover-letters"])


class CoverLetterListItem(Api):
    id: str
    question: str
    content: str | None
    completed_at: datetime | None


class CoverLetterOut(CoverLetterListItem):
    char_limit: int
    char_limit_unit: str
    posting: str | None
    verification: list[dict[str, Any]] | None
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
    requirements: list[str] = Field(default_factory=list)  # the posting's requirements that ask for it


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
# A tag counts as asked for when a requirement names it, or when the recommendation said the experience carrying it
# supports a requirement (rows saved before picks were kept only have the first).
@router.get("/{id}/unused")
def list_unused(id: str, user_id: UserId, db: Db) -> list[UnusedOut]:
    cover = _owned(db, user_id, id)
    selection = cover.selection or {}
    requirements = selection.get("requirements")  # missing in rows saved before it was kept
    if not requirements or not cover.content:
        return []
    rows = db.execute(
        select(ExperienceTag.name, Experience.id, Experience.title)
        .join(Experience, ExperienceTag.experience_id == Experience.id)
        .where(Experience.user_id == user_id)
        .order_by(ExperienceTag.kind.desc(), ExperienceTag.name, Experience.title)
    ).all()
    picks = [_pick(db, user_id, p, rows) for p in selection.get("picks", [])]
    found = unused_with_reasons(requirements, cover.content, [r.name for r in rows], [p for p in picks if p])
    return [
        UnusedOut(
            name=name,
            experiences=[ExperienceRef(id=r.id, title=r.title) for r in rows if r.name == name],
            requirements=reasons,
        )
        for name, reasons in found.items()
    ]


# A story's tags are its experience's. A pick whose experience is gone has no tags.
# An experience pick saved with keywords (cover-recommend-v6) narrows them to the ones the model tied to a requirement.
def _pick(db: Db, user_id: str, pick: dict[str, Any], rows: list) -> Pick | None:
    kind, _, raw = pick["id"].partition(":")
    exp_id = raw
    if kind == "S":
        exp_id = db.scalar(select(Story.experience_id).where(Story.id == raw, Story.user_id == user_id))
    tags = [r.name for r in rows if r.id == exp_id]
    if "keywords" in pick:
        tags = [t for t in tags if t in pick["keywords"]]
    return {"requirements": pick.get("requirements", []), "tags": tags} if tags else None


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
    db.flush()
    _run(tasks, user_id, row)
    db.commit()  # after start_step: a refused start saves nothing
    return Created(id=row.id)


# What load_candidates would offer now: experiences may have been added or deleted since the letter was started.
# `drafts` counts the fields the AI wrote and the user has not confirmed.
def _options(db: Db, user_id: str) -> list[dict[str, Any]]:
    drafts = select(func.count()).where(FieldProvenance.experience_id == Experience.id, FieldProvenance.confirmed_at.is_(None))
    rows = db.execute(
        select(Experience.id, Experience.title, Story.id, Story.angle, drafts.scalar_subquery())
        .outerjoin(Story, and_(Story.experience_id == Experience.id, Story.actions.is_not(None)))
        .where(Experience.user_id == user_id)
        .order_by(desc(Experience.start_month), desc(Experience.created_at), Story.created_at)
    )
    options: dict[str, dict[str, Any]] = {}
    for id, title, story_id, angle, count in rows:
        options.setdefault(f"E:{id}", {"id": f"E:{id}", "label": title, "drafts": count})
        if story_id:
            options[f"S:{story_id}"] = {"id": f"S:{story_id}", "label": f"{title} — {angle}", "drafts": 0}
    return list(options.values())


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
    options = _options(db, user_id)
    picks = [p for p in pending["picks"] if any(p["id"] == o["id"] for o in options)]
    return PendingOut(status="choose", choice={**pending, "picks": picks, "options": options})


# The thread must be waiting for this very step: a repeated request must not answer the next one.
def _resume(tasks: BackgroundTasks, id: str, user_id: str, db: Db, step: str, value: list[str]) -> None:
    row = _owned(db, user_id, id)
    pending = get_pending(id, user_id, db)
    if pending.status != step:
        raise HTTPException(409, f"not waiting for {step}")
    if pending.choice:
        value = [i for i in value if any(i == o["id"] for o in pending.choice["options"])]
        if not value:
            raise HTTPException(409, "고른 경험을 찾을 수 없습니다. 화면을 새로 고친 뒤 다시 골라 주세요.")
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
