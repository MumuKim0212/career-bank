"""Question -> analyze posting (optional) -> recommend 2-3 candidates -> user selects (interrupt)
-> follow-up questions -> user answers or skips (interrupt) -> generate -> verify -> save."""

import re
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from sqlalchemy import select, update

from app.app_settings import current_model
from app.config import settings
from app.db import SessionLocal
from app.lib.cover_letter import apply_claims
from app.lib.evidence import evidence_sentence
from app.llm.checkpointer import get_checkpointer
from app.llm.model import get_model
from app.llm.prompts import (
    GENERATE_VERSION,
    Analyzed,
    FollowUps,
    Item,
    Recommended,
    analyze_prompt,
    follow_up_prompt,
    generate_prompt,
    recommend_prompt,
)
from app.llm.verify import verify_text
from app.models import CoverLetter, Experience, ExperienceTag, NumericClaim, Story


class State(TypedDict, total=False):
    userId: str
    coverId: str
    question: str
    charLimit: int
    charLimitUnit: str
    posting: str | None
    requirements: list[str]
    candidates: list[Item]
    picks: list[dict]
    selected: list[str]
    questions: list[str]
    followUp: list[dict]
    content: str
    model: str  # the one that wrote content
    verification: list[dict]


# The text a recommendation may quote: what happened, without the header or keywords.
def _facts(*fields: str | None) -> str:
    return "\n".join(f for f in fields if f)


def _line(label: str, v: str | None) -> str:
    return f"{label}: {v}\n" if v else ""


# Everything generation may use: experiences (unusable numbers masked) and complete stories.
# Draft stories (no actions) are excluded here, so they never reach recommendation or conversion.
def load_candidates(user_id: str) -> list[Item]:
    with SessionLocal() as db:
        exps = db.scalars(select(Experience).where(Experience.user_id == user_id)).all()
        ids = [e.id for e in exps]
        claims = db.scalars(select(NumericClaim).where(NumericClaim.experience_id.in_(ids))).all()
        tags = db.scalars(select(ExperienceTag).where(ExperienceTag.experience_id.in_(ids))).all()
        stories = db.scalars(select(Story).where(Story.user_id == user_id, Story.actions.is_not(None))).all()

    out: list[Item] = []
    for e in exps:
        # A story is written from the experience's text, so a number of any of its fields may be in it.
        def masked(field: str, story: Story | None = None, e: Experience = e) -> str | None:
            text = getattr(story or e, field)
            mine = [
                {"claim": c.claim, "status": c.status, "exact_value": c.exact_value}
                for c in claims
                if c.experience_id == e.id and (story or c.field == field)
            ]
            return text and apply_claims(text, mine)

        keywords = ", ".join(f"{t.name}(중요)" if t.important else t.name for t in tags if t.experience_id == e.id)
        period = f"{e.start_month or ''}~{e.end_month or ''}" if e.start_month or e.end_month else None
        header = (
            _line("제목", masked("title"))
            + _line("프로젝트", masked("project"))
            + _line("소속", masked("organization"))
            + _line("기간", period)
            + _line("역할", masked("role"))
        )
        body = _line("문제·배경", masked("situation")) + _line("한 일", masked("actions")) + _line("결과", masked("results"))
        facts = _facts(masked("situation"), masked("actions"), masked("results"))
        names = "\n".join(t.name for t in tags if t.experience_id == e.id)
        out.append({"id": f"E:{e.id}", "text": header + body + _line("키워드", keywords), "facts": facts, "tags": names})
        for s in stories:
            if s.experience_id != e.id:
                continue
            situation, actions, results = masked("situation", s), masked("actions", s), masked("results", s)
            body = _line("문제·배경", situation) + _line("한 일", actions) + _line("결과", results)
            text = header + _line("어필 방향", s.angle) + body + _line("맞는 문항", s.best_for)
            facts = _facts(situation, actions, results)
            out.append({"id": f"S:{s.id}", "text": text, "facts": facts})
    return out


# Selected experiences/stories plus the user's follow-up answers: the facts generation and verification may use.
def _sources(s: State) -> list[Item]:
    selected = [c for c in s["candidates"] if c["id"] in s["selected"]]
    answered = [f for f in s.get("followUp", []) if f["answer"]]
    if not answered:
        return selected
    text = "\n".join(f"질문: {f['question']}\n답: {f['answer']}" for f in answered)
    return [*selected, {"id": "A:answers", "text": text}]


def _analyze(s: State) -> State:
    if not s["posting"] or not s["candidates"]:
        return {"requirements": []}
    out = get_model().with_structured_output(Analyzed).invoke(analyze_prompt(s["posting"]))
    return {"requirements": [r.strip() for r in out.requirements if r.strip()][:8]}


def _recommend(s: State) -> State:
    if not s["candidates"]:
        return {"picks": []}
    prompt = recommend_prompt(s["question"], s["requirements"], s["candidates"])
    out = get_model().with_structured_output(Recommended).invoke(prompt)

    # The model sometimes drops the "E:"/"S:" prefix or keeps the brackets; uuids are unique either way.
    def resolve(raw: str) -> str | None:
        id = re.sub(r"[\[\]\s]", "", raw)
        return next((c["id"] for c in s["candidates"] if c["id"] == id or c["id"].endswith(f":{id}")), None)

    # Keep only requirements that exist in the analyzed list, and keywords that are the candidate's own tags.
    # A story has no keyword line: it gets none, and /unused falls back to its experience's tags.
    tags = {c["id"]: set(filter(None, c.get("tags", "").split("\n"))) for c in s["candidates"]}  # missing in older threads
    picks = [
        {
            "id": id,
            "reason": p.reason,
            "requirements": (reqs := [r for r in p.requirements if r in s["requirements"]]),
            "keywords": [k for k in dict.fromkeys(k.strip() for k in p.keywords) if reqs and k in tags[id]],
        }
        for p in out.picks
        if (id := resolve(p.id))
    ][:3]
    facts = {c["id"]: c.get("facts", "") for c in s["candidates"]}  # missing in threads started before it was kept
    for p in picks:
        p["evidence"] = evidence_sentence(facts[p["id"]], [s["question"], *p["requirements"], p["reason"]])
    return {"picks": picks}


def _choose(s: State) -> State:
    return {"selected": interrupt({"picks": s["picks"], "requirements": s["requirements"]})}


# LLM call and interrupt are separate nodes: a resumed node reruns from the top.
# The candidates are read again: the user may have added or fixed experiences since the letter was started.
def _ask(s: State) -> State:
    candidates = load_candidates(s["userId"])
    sources = _sources({**s, "candidates": candidates})
    out = get_model().with_structured_output(FollowUps).invoke(follow_up_prompt(s["question"], sources))
    return {"candidates": candidates, "questions": [q.strip() for q in out.questions if q.strip()][:3]}


def _answer(s: State) -> State:
    if not s["questions"]:
        return {"followUp": []}
    answers = interrupt({"questions": s["questions"]})
    answers = [*answers, *[""] * len(s["questions"])]
    return {"followUp": [{"question": q, "answer": a.strip()} for q, a in zip(s["questions"], answers, strict=False)]}


def _generate(s: State) -> State:
    unit = s.get("charLimitUnit", "with_spaces")  # missing in threads started before the unit existed
    model = current_model()
    res = get_model(model).invoke(generate_prompt(s["question"], s["charLimit"], unit, s["posting"], _sources(s)))
    return {"content": res.text.strip(), "model": model}


def _verify(s: State) -> State:
    return {"verification": verify_text(s["content"], _sources(s))}


def _save(s: State) -> State:
    with SessionLocal.begin() as db:
        db.execute(
            update(CoverLetter)
            .where(CoverLetter.id == s["coverId"], CoverLetter.user_id == s["userId"])
            .values(
                content=s["content"],
                model=s.get("model", settings.llm_model),  # missing in threads started before it was kept
                prompt_version=GENERATE_VERSION,
                verification=s["verification"],
                selection={
                    "picked": [p["id"] for p in s["picks"]],
                    # Which requirements each pick supports: lets /unused follow "메시지 큐" to the Kafka tag.
                    "picks": [
                        {"id": p["id"], "requirements": p["requirements"]}
                        | ({"keywords": p["keywords"]} if "keywords" in p and p["id"].startswith("E:") else {})
                        for p in s["picks"]
                    ],
                    "selected": s["selected"],
                    "requirements": s["requirements"],
                },
                follow_up=s["followUp"],
            )
        )
    return {}


_NODES = {
    "analyze": _analyze, "recommend": _recommend, "choose": _choose, "ask": _ask,
    "answer": _answer, "generate": _generate, "verify": _verify, "save": _save,
}  # fmt: skip
_builder = StateGraph(State)
for _name, _node in _NODES.items():
    _builder.add_node(_name, _node)
for _a, _b in zip([START, *_NODES], [*_NODES, END], strict=True):
    _builder.add_edge(_a, _b)


def _graph():
    return _builder.compile(checkpointer=get_checkpointer())


def thread_id(user_id: str, cover_id: str) -> str:
    return f"{user_id}:cover:{cover_id}"


def _config(user_id: str, cover_id: str) -> dict:
    return {"configurable": {"thread_id": thread_id(user_id, cover_id)}}


# Continues from the last checkpoint, or starts when there is none (see run_ingest).
def run_cover(user_id: str, cover_id: str, question: str, char_limit: int, unit: str, posting: str | None) -> None:
    graph, config = _graph(), _config(user_id, cover_id)
    if graph.get_state(config).values:
        graph.invoke(None, config)
        return
    row = {"userId": user_id, "coverId": cover_id, "question": question, "posting": posting}
    limit = {"charLimit": char_limit, "charLimitUnit": unit}
    graph.invoke({**row, **limit, "candidates": load_candidates(user_id)}, config)


# `value` is the chosen candidate ids or the follow-up answers, whichever the thread is waiting for.
def resume_cover(user_id: str, cover_id: str, value: list[str]) -> None:
    _graph().invoke(Command(resume=value), _config(user_id, cover_id))


# The pending interrupt, if any: {"picks", "requirements"} or {"questions"}.
def cover_pending(user_id: str, cover_id: str) -> dict | None:
    snap = _graph().get_state(_config(user_id, cover_id))
    return snap.interrupts[0].value if snap.interrupts else None
