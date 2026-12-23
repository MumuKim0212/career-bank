from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

MAX_LEN = 10_000
MAX_SOURCE = 50_000  # characters of resume text


class Api(BaseModel):
    """camelCase JSON on the wire, same names the Next.js app used."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


def blank_to_none(v: Any) -> Any:
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


Text = Annotated[Annotated[str, Field(max_length=MAX_LEN)] | None, BeforeValidator(blank_to_none)]
Month = Annotated[Annotated[str, Field(pattern=r"^\d{4}-\d{2}$")] | None, BeforeValidator(blank_to_none)]


class ExperienceIn(Api):
    title: Annotated[
        str, BeforeValidator(lambda v: v.strip() if isinstance(v, str) else v), Field(min_length=1, max_length=MAX_LEN)
    ]
    organization: Text = None
    project: Text = None
    start_month: Month = None
    end_month: Month = None
    role: Text = None
    situation: Text = None
    actions: Text = None
    results: Text = None


ExperienceFieldName = Literal[
    "title", "organization", "project", "startMonth", "endMonth", "role", "situation", "actions", "results"
]


class ExperienceUpdate(ExperienceIn):
    confirm: list[ExperienceFieldName] = []  # AI drafts the user ticked as checked


class ExperiencesIn(Api):
    experiences: Annotated[list[ExperienceIn], Field(min_length=1, max_length=500)]


class TagsUpdate(Api):
    important: list[str] = []
    remove: list[str] = []
    add: Annotated[str, Field(max_length=1000)] = ""  # comma separated


class StoryIn(Api):
    angle: Annotated[
        str, BeforeValidator(lambda v: v.strip() if isinstance(v, str) else v), Field(min_length=1, max_length=MAX_LEN)
    ]
    situation: Text = None
    actions: Text = None  # blank = draft
    results: Text = None
    best_for: Text = None


ClaimChoice = Literal["correct", "exact_value", "narrative_only", "unknown"]


class ClaimUpdateIn(Api):
    id: str
    status: ClaimChoice
    exact_value: Annotated[Annotated[str, Field(max_length=100)] | None, BeforeValidator(blank_to_none)] = None


class DecisionIn(Api):
    decision: Literal["delete", "evidence", "keep"]
    evidence: Annotated[str, Field(max_length=2000)] = ""


class DecisionsIn(Api):
    decisions: dict[int, DecisionIn]  # verification index -> choice


class CompletedIn(Api):
    done: bool


class DeleteAccountIn(Api):
    confirm: bool


CharLimitUnit = Literal["with_spaces", "without_spaces", "bytes"]


class CoverLetterIn(Api):
    question: Annotated[str, Field(max_length=2000, pattern=r"\S")]
    char_limit: int
    char_limit_unit: CharLimitUnit = "with_spaces"
    posting: Annotated[Annotated[str, Field(max_length=20_000)] | None, BeforeValidator(blank_to_none)] = None

    @model_validator(mode="after")
    def _limit_range(self):
        low, high = (200, 10_000) if self.char_limit_unit == "bytes" else (100, 5000)
        if not low <= self.char_limit <= high:
            raise ValueError(f"charLimit must be {low} to {high}")
        return self


class ChooseIn(Api):
    ids: Annotated[list[str], Field(min_length=1, max_length=10)]


class AnswersIn(Api):
    answers: Annotated[list[Annotated[str, Field(max_length=2000)]], Field(max_length=3)] = []  # empty = skip


class ImportIn(Api):
    content: Annotated[str, Field(max_length=MAX_SOURCE, pattern=r"\S")]
    file_name: Text = None


class IngestAnswers(Api):
    answers: dict[str, Annotated[str, Field(max_length=MAX_LEN)]]
