from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pydantic.alias_generators import to_camel

MAX_LEN = 10_000


class Api(BaseModel):
    """camelCase JSON on the wire, same names the Next.js app used."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


def _blank_to_none(v: Any) -> Any:
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


Text = Annotated[Annotated[str, Field(max_length=MAX_LEN)] | None, BeforeValidator(_blank_to_none)]
Month = Annotated[Annotated[str, Field(pattern=r"^\d{4}-\d{2}$")] | None, BeforeValidator(_blank_to_none)]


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
    exact_value: Annotated[Annotated[str, Field(max_length=100)] | None, BeforeValidator(_blank_to_none)] = None


class DecisionIn(Api):
    decision: Literal["delete", "evidence", "keep"]
    evidence: Annotated[str, Field(max_length=2000)] = ""


class DecisionsIn(Api):
    decisions: dict[int, DecisionIn]  # verification index -> choice


class CompletedIn(Api):
    done: bool


class DeleteAccountIn(Api):
    confirm: bool
