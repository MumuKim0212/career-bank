from datetime import date, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field
from sqlalchemy import Integer, and_, case, cast, func, literal_column, or_, select

from app import app_settings
from app.auth import Db, require_admin
from app.db import KST, today_start, utcnow
from app.llm.model import PRICES, try_model
from app.llm.runner import error_message
from app.metrics import load
from app.models import AiCall, CoverLetter, ErrorLog, Experience, Source, User, Visit
from app.schemas import Api

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])

DAYS = 30
RECENT = 200  # visits listed

# KST for queries. Not a parameter: Postgres would not see SELECT and GROUP BY as the same.
KST_SQL = literal_column("interval '9 hours'")


def _day(column):
    return func.date(column + KST_SQL)


def _days() -> list[date]:
    today = (utcnow() + KST).date()
    return [today - timedelta(days=n) for n in reversed(range(DAYS))]


def _since() -> datetime:
    return today_start() - timedelta(days=DAYS - 1)


class Usage(Api):
    name: str  # a day, a step or a user
    calls: int = 0  # attempts, failed ones included
    failed: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    avg_ms: int = 0
    cost_usd: float | None = 0  # null = a call was made with a model whose price is not known
    estimated: bool = False  # at least one call went through a gateway


def _usage(db: Db, key) -> dict[str, dict]:
    failed = AiCall.error.is_not(None)
    unpriced = func.bool_or(and_(~failed, AiCall.cost_usd.is_(None)))
    rows = db.execute(
        select(
            key.label("name"),
            func.count().label("calls"),
            func.count().filter(failed).label("failed"),
            func.coalesce(func.sum(AiCall.input_tokens), 0).label("input_tokens"),
            func.coalesce(func.sum(AiCall.output_tokens), 0).label("output_tokens"),
            cast(func.avg(AiCall.ms), Integer).label("avg_ms"),
            case((unpriced, None), else_=func.coalesce(func.sum(AiCall.cost_usd), 0)).label("cost_usd"),
            func.bool_or(AiCall.estimated).label("estimated"),
        )
        .join(User, AiCall.user_id == User.id)
        .where(AiCall.created_at >= _since())
        .group_by(key)
        .order_by(func.count().desc())
    ).mappings()
    return {str(r["name"]): {**r, "name": str(r["name"])} for r in rows}


class Day(Usage):
    errors: int = 0


class Overview(Api):
    users: int
    users_with_completed: int
    completed_letters: int
    days: list[Day]  # the last one is today


@router.get("/overview")
def overview(db: Db) -> Overview:
    completed = select(func.count(), func.count(CoverLetter.user_id.distinct())).where(CoverLetter.completed_at.is_not(None))
    letters, finishers = db.execute(completed).one()
    usage = _usage(db, _day(AiCall.created_at))
    day = _day(ErrorLog.created_at)
    errors = dict(db.execute(select(day, func.count()).where(ErrorLog.created_at >= _since()).group_by(day)).all())
    return Overview(
        users=db.scalar(select(func.count()).select_from(User)) or 0,
        users_with_completed=finishers,
        completed_letters=letters,
        days=[Day(**{"name": str(d), **usage.get(str(d), {})}, errors=errors.get(d, 0)) for d in _days()],
    )


class UsageOut(Api):
    days: list[Usage]
    steps: list[Usage]
    users: list[Usage]


@router.get("/usage")
def usage(db: Db) -> UsageOut:
    days = _usage(db, _day(AiCall.created_at))
    return UsageOut(
        days=[Usage(**{"name": str(d), **days.get(str(d), {})}) for d in _days()],
        steps=[Usage(**r) for r in _usage(db, AiCall.step).values()],
        users=[Usage(**r) for r in _usage(db, func.coalesce(User.email, User.id)).values()],
    )


Stage = Literal["joined", "terms", "consent", "experience", "letter", "completed"]


class UserRow(Api):
    id: str
    email: str | None
    stage: Stage  # the furthest one reached
    completed: int
    last_visit: datetime | None  # visits are kept for 90 days
    terms_accepted: bool


# No texts here: those are in list_user_texts only.
@router.get("/users")
def list_users(db: Db) -> list[UserRow]:
    def count(model, *where):
        return select(func.count()).where(model.user_id == User.id, *where).scalar_subquery()

    rows = db.execute(
        select(
            User.id,
            User.email,
            User.terms_accepted_at,
            User.llm_consent_at,
            count(Experience).label("experiences"),
            count(CoverLetter).label("letters"),
            count(CoverLetter, CoverLetter.completed_at.is_not(None)).label("completed"),
            select(func.max(Visit.created_at)).where(Visit.user_id == User.id).scalar_subquery().label("last_visit"),
        ).order_by(User.email)
    ).all()

    def stage(r) -> Stage:
        reached: list[tuple[Stage, object]] = [
            ("completed", r.completed),
            ("letter", r.letters),
            ("experience", r.experiences),
            ("consent", r.llm_consent_at),
            ("terms", r.terms_accepted_at),
        ]
        return next((name for name, done in reached if done), "joined")

    return [
        UserRow(
            id=r.id, email=r.email, stage=stage(r), completed=r.completed,
            last_visit=r.last_visit, terms_accepted=r.terms_accepted_at is not None,
        )
        for r in rows
    ]  # fmt: skip


class SourceText(Api):
    id: str
    file_name: str | None
    content: str
    created_at: datetime


class LetterText(Api):
    id: str
    question: str
    content: str | None
    completed_at: datetime | None
    created_at: datetime


class UserTexts(Api):
    email: str | None
    sources: list[SourceText]
    letters: list[LetterText]


# Only for users who accepted the terms, which say that the operator may read their texts.
@router.get("/users/{id}")
def list_user_texts(id: str, db: Db) -> UserTexts:
    user = db.get(User, id)
    if not user or not user.terms_accepted_at:
        raise HTTPException(404, "user not found")

    def newest(model):
        return db.scalars(select(model).where(model.user_id == id).order_by(model.created_at.desc())).all()

    return UserTexts.model_validate({"email": user.email, "sources": newest(Source), "letters": newest(CoverLetter)})


class ErrorOut(Api):
    kind: Literal["import", "cover_letter"]
    id: str  # the import or cover letter
    email: str | None
    error: str
    created_at: datetime
    unresolved: bool  # the import or cover letter has not succeeded since


# Failures of the last 90 days, newest first.
@router.get("/errors")
def list_errors(db: Db) -> list[ErrorOut]:
    rows = db.execute(
        select(
            ErrorLog.kind,
            ErrorLog.target_id.label("id"),
            User.email,
            ErrorLog.error,
            ErrorLog.created_at,
            or_(Source.last_error.is_not(None), CoverLetter.last_error.is_not(None)).label("unresolved"),
        )
        .join(User, ErrorLog.user_id == User.id)
        .outerjoin(Source, ErrorLog.target_id == Source.id)
        .outerjoin(CoverLetter, ErrorLog.target_id == CoverLetter.id)
        .order_by(ErrorLog.created_at.desc())
    )
    return [ErrorOut.model_validate(r) for r in rows]


class VisitorDay(Api):
    name: str
    visitors: int


class VisitOut(Api):
    id: str
    email: str | None
    path: str
    ip: str
    created_at: datetime


class Visits(Api):
    days: list[VisitorDay]
    recent: list[VisitOut]


@router.get("/visits")
def list_visits(db: Db) -> Visits:
    day = _day(Visit.created_at)
    per_day = select(day, func.count(Visit.user_id.distinct())).where(Visit.created_at >= _since()).group_by(day)
    visitors = dict(db.execute(per_day).all())
    recent = db.execute(
        select(Visit.id, User.email, Visit.path, Visit.ip, Visit.created_at)
        .join(User, Visit.user_id == User.id)
        .order_by(Visit.created_at.desc())
        .limit(RECENT)
    )
    return Visits(
        days=[VisitorDay(name=str(d), visitors=visitors.get(d, 0)) for d in _days()],
        recent=[VisitOut.model_validate(r) for r in recent],
    )


@router.get("/quality")
def quality(db: Db) -> dict[str, int | float | None]:
    return load(db)[1]


class SettingsIn(Api):
    daily_limit: Annotated[int, Field(ge=1, le=1000)]
    ai_enabled: bool
    notice: Annotated[str, Field(max_length=500)]
    model: str


class SettingsOut(SettingsIn):
    models: list[str]


@router.get("/settings")
def get_settings() -> SettingsOut:
    now, model = app_settings.current(), app_settings.current_model()
    values = {"daily_limit": now.daily_limit, "ai_enabled": now.ai_enabled, "notice": now.notice}
    return SettingsOut(**values, model=model, models=list(dict.fromkeys([model, *PRICES])))


# A new model is tried first, and nothing is saved when it fails.
@router.put("/settings", status_code=204)
def update_settings(body: SettingsIn, db: Db) -> None:
    values = {"daily_limit": body.daily_limit, "ai_enabled": body.ai_enabled, "notice": body.notice.strip()}
    if body.model != app_settings.current_model():
        if body.model not in PRICES:
            raise HTTPException(400, "고를 수 없는 모델입니다.")
        try:
            try_model(body.model)
        except Exception as e:
            raise HTTPException(400, f"{body.model} 시험 호출에 실패해 저장하지 않았습니다. {error_message(e)}") from e
        values["model"] = body.model
    app_settings.save(db, **values)
