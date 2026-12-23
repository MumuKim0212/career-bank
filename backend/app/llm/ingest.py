"""Source text -> experience drafts -> one round of questions -> saved drafts with provenance and numeric claims."""

import uuid
from dataclasses import asdict
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from sqlalchemy import insert, update
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.app_settings import current_model
from app.config import settings
from app.db import SessionLocal
from app.lib.ingest import Draft, Question, ai_fields, apply_answers, build_questions, claims_for, clean_draft
from app.lib.tech_dictionary import normalize_tags
from app.llm.checkpointer import get_checkpointer
from app.llm.model import get_model
from app.llm.prompts import INGEST_VERSION, Decomposed, decompose_prompt
from app.models import Experience, ExperienceTag, FieldProvenance, NumericClaim, Source


class State(TypedDict, total=False):
    userId: str
    sourceId: str
    source: str
    model: str  # the one that wrote aiDrafts: the setting can change while the user answers
    aiDrafts: list[Draft]  # model output, kept to know which fields are AI-written
    aiKeywords: list[list[str]]  # per draft, raw model keywords
    drafts: list[Draft]  # after user answers
    questions: list[dict]
    experienceIds: list[str]


def _decompose(s: State) -> State:
    model = current_model()
    out = get_model(model).with_structured_output(Decomposed).invoke(decompose_prompt(s["source"]))
    drafts = [clean_draft(e.model_dump(exclude={"keywords"})) for e in out.experiences]
    questions = [asdict(q) for q in build_questions(drafts)]
    keywords = [e.keywords for e in out.experiences]
    return {"model": model, "aiDrafts": drafts, "aiKeywords": keywords, "drafts": drafts, "questions": questions}


def _ask(s: State) -> State:
    if not s["questions"]:
        return {}
    # Node re-runs from the top on resume; everything before interrupt() is deterministic.
    answers = interrupt({"questions": s["questions"]})
    drafts, appendix = apply_answers(s["aiDrafts"], [Question(**q) for q in s["questions"]], answers)
    return {"drafts": drafts, "source": s["source"] + appendix}


def _save(s: State) -> State:
    ids = [str(uuid.uuid4()) for _ in s["drafts"]]
    model = s.get("model", settings.llm_model)  # missing in threads started before it was kept
    made_by = {"model": model, "prompt_version": INGEST_VERSION}
    prov = [{"experience_id": i, "field": f, **made_by} for i, d in zip(ids, s["aiDrafts"], strict=True) for f in ai_fields(d)]
    claims = [{"experience_id": i, **c} for i, d in zip(ids, s["aiDrafts"], strict=True) for c in claims_for(d, s["source"])]
    tags = [{"experience_id": i, **t, **made_by} for i, k in zip(ids, s["aiKeywords"], strict=True) for t in normalize_tags(k)]
    # One transaction: source appendix, experiences, provenance, claims, tags.
    with SessionLocal.begin() as db:
        db.execute(update(Source).where(Source.id == s["sourceId"]).values(content=s["source"]))
        for i, d in zip(ids, s["drafts"], strict=True):
            fields = {("start_month" if f == "startMonth" else "end_month" if f == "endMonth" else f): v for f, v in d.items()}
            db.add(Experience(id=i, user_id=s["userId"], source_id=s["sourceId"], **fields))
        db.flush()
        if prov:
            db.execute(insert(FieldProvenance).values(prov))
        if claims:
            db.execute(pg_insert(NumericClaim).values(claims).on_conflict_do_nothing())
        if tags:
            db.execute(insert(ExperienceTag).values(tags))
    return {"experienceIds": ids}


_builder = StateGraph(State)
_builder.add_node("decompose", _decompose)
_builder.add_node("ask", _ask)
_builder.add_node("save", _save)
_builder.add_edge(START, "decompose")
_builder.add_edge("decompose", "ask")
_builder.add_edge("ask", "save")
_builder.add_edge("save", END)


def _graph():
    return _builder.compile(checkpointer=get_checkpointer())


def thread_id(user_id: str, source_id: str) -> str:
    return f"{user_id}:ingest:{source_id}"


def _config(user_id: str, source_id: str) -> dict:
    return {"configurable": {"thread_id": thread_id(user_id, source_id)}}


# Continues from the last checkpoint (the failed node runs again), or starts when there is none:
# the first run failed too early, or the import was left unfinished in the Next.js app.
def run_ingest(user_id: str, source_id: str, source: str) -> None:
    graph, config = _graph(), _config(user_id, source_id)
    started = graph.get_state(config).values
    graph.invoke(None if started else {"userId": user_id, "sourceId": source_id, "source": source}, config)


def resume_ingest(user_id: str, source_id: str, answers: dict[str, str]) -> None:
    _graph().invoke(Command(resume=answers), _config(user_id, source_id))


# (pending questions, saved experience ids); both None when the run has not got that far.
def ingest_state(user_id: str, source_id: str) -> tuple[list[dict] | None, list[str] | None]:
    snap = _graph().get_state(_config(user_id, source_id))
    questions = snap.interrupts[0].value["questions"] if snap.interrupts else None
    return questions, snap.values.get("experienceIds")
