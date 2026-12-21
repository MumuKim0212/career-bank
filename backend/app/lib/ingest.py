"""Source text -> experience drafts: cleaning, follow-up questions, answers, provenance and numeric claims."""

import re
from dataclasses import dataclass

from app.lib.numbers import unsupported_numbers

Draft = dict[str, str | None]

FIELDS = ("title", "organization", "project", "startMonth", "endMonth", "role", "situation", "actions", "results")

# Fields worth one follow-up question when the source does not have them.
QUESTION_FIELDS = ("startMonth", "role", "situation", "actions", "results")


@dataclass(frozen=True)
class Question:
    key: str
    index: int
    field: str
    text: str


_MONTH_RE = re.compile(r"\d{4}-\d{2}", re.ASCII)
_MONTH_FIELDS = ("startMonth", "endMonth")

_PROMPTS = {
    "startMonth": lambda t: f"'{t}'은(는) 언제 시작했나요?",
    "role": lambda t: f"'{t}'에서 맡은 역할은 무엇이었나요?",
    "situation": lambda t: f"'{t}'에서 어떤 문제나 상황이 있었나요?",
    "actions": lambda t: f"'{t}'에서 직접 한 일은 무엇이었나요?",
    "results": lambda t: f"'{t}'의 결과는 어땠나요?",
}


# Clean model output: blank strings to None, invalid months dropped, title always present.
def clean_draft(raw: dict[str, str | None]) -> Draft:
    d: Draft = {}
    for f in FIELDS:
        v = (raw.get(f) or "").strip() or None
        d[f] = None if f in _MONTH_FIELDS and v and not _MONTH_RE.fullmatch(v) else v
    d["title"] = d["title"] or "제목 없음"
    return d


def build_questions(drafts: list[Draft]) -> list[Question]:
    return [
        Question(f"{index}:{field}", index, field, _PROMPTS[field](d["title"]))
        for index, d in enumerate(drafts)
        for field in QUESTION_FIELDS
        if not d[field]
    ]


# Answers are user input: they fill blanks only and are appended to the source as originals.
def apply_answers(drafts: list[Draft], questions: list[Question], answers: dict[str, str]) -> tuple[list[Draft], str]:
    nxt = [dict(d) for d in drafts]
    lines: list[str] = []
    for q in questions:
        a = (answers.get(q.key) or "").strip()
        if not a or (q.field == "startMonth" and not _MONTH_RE.fullmatch(a)):
            continue
        nxt[q.index][q.field] = a
        lines.append(f"Q: {q.text}\nA: {a}")
    return nxt, ("\n\n[추가 답변]\n" + "\n".join(lines)) if lines else ""


# Fields the AI filled (non-null in the model output) get provenance.
def ai_fields(draft: Draft) -> list[str]:
    return [f for f, v in draft.items() if v is not None]


# Numbers in AI-written text fields that the source does not contain verbatim.
def claims_for(draft: Draft, source: str) -> list[dict[str, str]]:
    return [
        {"field": field, "claim": claim}
        for field in ai_fields(draft)
        if field not in _MONTH_FIELDS
        for claim in unsupported_numbers(draft[field], [source])  # type: ignore[arg-type]
    ]
