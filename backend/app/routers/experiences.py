from datetime import datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import delete, desc, select, update
from sqlalchemy.dialects.postgresql import insert

from app.auth import Db, UserId
from app.db import utcnow
from app.lib.numbers import unsupported_numbers
from app.lib.provenance import plan_provenance
from app.lib.tech_dictionary import normalize_tags
from app.models import Experience, ExperienceTag, FieldProvenance, NumericClaim, Story
from app.schemas import Api, ExperienceIn, ExperiencesIn, ExperienceUpdate, TagsUpdate

router = APIRouter(prefix="/api/experiences", tags=["experiences"])

# API field name -> model attribute
ATTR = {
    "title": "title",
    "organization": "organization",
    "project": "project",
    "startMonth": "start_month",
    "endMonth": "end_month",
    "role": "role",
    "situation": "situation",
    "actions": "actions",
    "results": "results",
}


class ExperienceListItem(Api):
    id: str
    title: str
    organization: str | None
    project: str | None
    start_month: str | None
    end_month: str | None


class TagOut(Api):
    name: str
    kind: str
    important: bool
    model: str | None


class ProvenanceOut(Api):
    field: str
    model: str
    prompt_version: str
    confirmed_at: datetime | None


class ExperienceFields(ExperienceListItem):
    role: str | None
    situation: str | None
    actions: str | None
    results: str | None


class ExperienceOut(ExperienceFields):
    created_at: datetime
    updated_at: datetime
    provenance: list[ProvenanceOut]
    tags: list[TagOut]


class ExperienceTagRef(Api):
    experience_id: str
    name: str


# Every query is scoped by user_id: a user can only see and change their own rows.
def _owned(db: Db, user_id: str, id: str) -> Experience:
    exp = db.scalar(select(Experience).where(Experience.id == id, Experience.user_id == user_id))
    if not exp:
        raise HTTPException(404, "experience not found")
    return exp


def _out(db: Db, exp: Experience) -> ExperienceOut:
    prov = db.scalars(select(FieldProvenance).where(FieldProvenance.experience_id == exp.id)).all()
    tags = db.scalars(
        select(ExperienceTag).where(ExperienceTag.experience_id == exp.id).order_by(ExperienceTag.kind, ExperienceTag.name)
    ).all()
    base = ExperienceListItem.model_validate(exp).model_dump()
    return ExperienceOut(
        **base,
        role=exp.role, situation=exp.situation, actions=exp.actions, results=exp.results,
        created_at=exp.created_at, updated_at=exp.updated_at,
        provenance=[ProvenanceOut.model_validate(p) for p in prov],
        tags=[TagOut.model_validate(t) for t in tags],
    )  # fmt: skip


def _all(db: Db, user_id: str):
    return db.scalars(
        select(Experience)
        .where(Experience.user_id == user_id)
        .order_by(desc(Experience.start_month), desc(Experience.created_at))
    )


@router.get("")
def list_experiences(user_id: UserId, db: Db) -> list[ExperienceListItem]:
    return [ExperienceListItem.model_validate(r) for r in _all(db, user_id)]


# Every field of every experience; the page writes them to a Markdown file. Declared before /{id}, which would match it.
@router.get("/export")
def export_experiences(user_id: UserId, db: Db) -> list[ExperienceFields]:
    return [ExperienceFields.model_validate(r) for r in _all(db, user_id)]


# All tags of the user's experiences, for searching the experience list.
@router.get("/tags")
def list_tags(user_id: UserId, db: Db) -> list[ExperienceTagRef]:
    rows = db.execute(
        select(ExperienceTag.experience_id, ExperienceTag.name)
        .join(Experience, ExperienceTag.experience_id == Experience.id)
        .where(Experience.user_id == user_id)
        .order_by(ExperienceTag.kind, ExperienceTag.name)
    )
    return [ExperienceTagRef(experience_id=r[0], name=r[1]) for r in rows]


@router.post("", status_code=201)
def create_experience(body: ExperienceIn, user_id: UserId, db: Db) -> ExperienceOut:
    exp = Experience(user_id=user_id, **{ATTR[k]: v for k, v in _values(body).items()})
    db.add(exp)
    db.commit()
    return _out(db, exp)


# From a Markdown file the page has read: all of them are saved, or none.
@router.post("/bulk", status_code=204)
def create_experiences(body: ExperiencesIn, user_id: UserId, db: Db) -> None:
    db.add_all(Experience(user_id=user_id, **{ATTR[k]: v for k, v in _values(e).items()}) for e in body.experiences)
    db.commit()


@router.get("/{id}")
def get_experience(id: str, user_id: UserId, db: Db) -> ExperienceOut:
    return _out(db, _owned(db, user_id, id))


def _values(body: ExperienceIn) -> dict[str, str | None]:
    return {api: getattr(body, attr) for api, attr in ATTR.items()}


@router.put("/{id}")
def update_experience(id: str, body: ExperienceUpdate, user_id: UserId, db: Db) -> ExperienceOut:
    exp = _owned(db, user_id, id)
    prov = db.scalars(select(FieldProvenance).where(FieldProvenance.experience_id == id)).all()
    before = {api: getattr(exp, attr) for api, attr in ATTR.items()}
    after = _values(body)
    plan = plan_provenance([(p.field, p.confirmed_at) for p in prov], before, after, set(body.confirm))

    for api, attr in ATTR.items():
        setattr(exp, attr, after[api])
    exp.updated_at = utcnow()
    in_experience = FieldProvenance.experience_id == id
    if plan["drop"]:
        db.execute(delete(FieldProvenance).where(in_experience, FieldProvenance.field.in_(plan["drop"])))
    _drop_removed_claims(db, id, after)
    if plan["confirm"]:
        confirmed = in_experience, FieldProvenance.field.in_(plan["confirm"])
        db.execute(update(FieldProvenance).where(*confirmed).values(confirmed_at=utcnow()))
    db.commit()
    return _out(db, exp)


# A number the user took out needs no confirmation. One that is still in the field, or in a story, does.
def _drop_removed_claims(db: Db, id: str, after: dict[str, str | None]) -> None:
    claims = db.scalars(select(NumericClaim).where(NumericClaim.experience_id == id)).all()
    if not claims:
        return
    stories = db.scalars(select(Story).where(Story.experience_id == id)).all()
    copies = [text or "" for s in stories for text in (s.situation, s.actions, s.results)]
    for c in claims:
        if unsupported_numbers(c.claim, [after[c.field] or "", *copies]):
            db.delete(c)


@router.delete("/{id}", status_code=204)
def delete_experience(id: str, user_id: UserId, db: Db) -> None:
    db.execute(delete(Experience).where(Experience.id == id, Experience.user_id == user_id))
    db.commit()


# Tag edits from the user: importance flags, removals, and new user-added tags.
@router.put("/{id}/tags")
def update_tags(id: str, body: TagsUpdate, user_id: UserId, db: Db) -> ExperienceOut:
    exp = _owned(db, user_id, id)
    here = ExperienceTag.experience_id == id
    db.execute(update(ExperienceTag).where(here).values(important=ExperienceTag.name.in_(body.important)))
    if body.remove:
        db.execute(delete(ExperienceTag).where(here, ExperienceTag.name.in_(body.remove)))
    add = normalize_tags(body.add.split(","))
    if add:
        db.execute(insert(ExperienceTag).values([{"experience_id": id, **t} for t in add]).on_conflict_do_nothing())
    db.commit()
    return _out(db, exp)
