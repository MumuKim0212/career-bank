from datetime import datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import asc, delete, select

from app.auth import Db, UserId
from app.db import utcnow
from app.models import Experience, Story
from app.schemas import Api, StoryIn

router = APIRouter(prefix="/api", tags=["stories"])


class StoryOut(Api):
    id: str
    experience_id: str
    angle: str
    situation: str | None
    actions: str | None
    results: str | None
    best_for: str | None
    created_at: datetime
    updated_at: datetime


def _owned(db: Db, user_id: str, id: str) -> Story:
    story = db.scalar(select(Story).where(Story.id == id, Story.user_id == user_id))
    if not story:
        raise HTTPException(404, "story not found")
    return story


@router.get("/experiences/{experience_id}/stories")
def list_stories(experience_id: str, user_id: UserId, db: Db) -> list[StoryOut]:
    rows = db.scalars(
        select(Story).where(Story.user_id == user_id, Story.experience_id == experience_id).order_by(asc(Story.created_at))
    )
    return [StoryOut.model_validate(r) for r in rows]


@router.post("/experiences/{experience_id}/stories", status_code=201)
def create_story(experience_id: str, body: StoryIn, user_id: UserId, db: Db) -> StoryOut:
    if not db.scalar(select(Experience.id).where(Experience.id == experience_id, Experience.user_id == user_id)):
        raise HTTPException(404, "experience not found")
    story = Story(user_id=user_id, experience_id=experience_id, **body.model_dump())
    db.add(story)
    db.commit()
    return StoryOut.model_validate(story)


@router.get("/stories/{id}")
def get_story(id: str, user_id: UserId, db: Db) -> StoryOut:
    return StoryOut.model_validate(_owned(db, user_id, id))


@router.put("/stories/{id}")
def update_story(id: str, body: StoryIn, user_id: UserId, db: Db) -> StoryOut:
    story = _owned(db, user_id, id)
    for k, v in body.model_dump().items():
        setattr(story, k, v)
    story.updated_at = utcnow()
    db.commit()
    return StoryOut.model_validate(story)


@router.delete("/stories/{id}", status_code=204)
def delete_story(id: str, user_id: UserId, db: Db) -> None:
    db.execute(delete(Story).where(Story.id == id, Story.user_id == user_id))
    db.commit()
