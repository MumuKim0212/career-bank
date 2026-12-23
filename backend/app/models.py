"""Tables of the existing Neon DB, created by the former Next.js app. Column names stay camelCase."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Double,
    Enum,
    ForeignKey,
    Integer,
    PrimaryKeyConstraint,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


def _id() -> Mapped[str]:
    return mapped_column("id", Text, primary_key=True, default=lambda: str(uuid.uuid4()))


def _owner() -> Mapped[str]:
    return mapped_column("userId", Text, ForeignKey("user.id", ondelete="CASCADE"), nullable=False)


def _created_at() -> Mapped[datetime]:
    return mapped_column("createdAt", DateTime, nullable=False, server_default=func.now())


def _updated_at() -> Mapped[datetime]:
    return mapped_column("updatedAt", DateTime, nullable=False, server_default=func.now())


# Auth tables (Auth.js adapter shape). The session table is reused by the Python backend.
class User(Base):
    __tablename__ = "user"
    id: Mapped[str] = _id()
    name: Mapped[str | None] = mapped_column(Text)
    email: Mapped[str | None] = mapped_column(Text, unique=True)
    email_verified: Mapped[datetime | None] = mapped_column("emailVerified", DateTime)
    image: Mapped[str | None] = mapped_column(Text)
    llm_consent_at: Mapped[datetime | None] = mapped_column("llmConsentAt", DateTime)  # null = no consent
    terms_accepted_at: Mapped[datetime | None] = mapped_column("termsAcceptedAt", DateTime)  # null = not accepted


class Account(Base):
    __tablename__ = "account"
    __table_args__ = (PrimaryKeyConstraint("provider", "providerAccountId", name="account_provider_providerAccountId_pk"),)
    user_id: Mapped[str] = _owner()
    type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    provider_account_id: Mapped[str] = mapped_column("providerAccountId", Text, nullable=False)
    refresh_token: Mapped[str | None] = mapped_column(Text)
    access_token: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[int | None] = mapped_column(Integer)
    token_type: Mapped[str | None] = mapped_column(Text)
    scope: Mapped[str | None] = mapped_column(Text)
    id_token: Mapped[str | None] = mapped_column(Text)
    session_state: Mapped[str | None] = mapped_column(Text)


class Session(Base):
    __tablename__ = "session"
    session_token: Mapped[str] = mapped_column("sessionToken", Text, primary_key=True)
    user_id: Mapped[str] = _owner()
    expires: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class VerificationToken(Base):
    __tablename__ = "verificationToken"
    __table_args__ = (PrimaryKeyConstraint("identifier", "token", name="verificationToken_identifier_token_pk"),)
    identifier: Mapped[str] = mapped_column(Text, nullable=False)
    token: Mapped[str] = mapped_column(Text, nullable=False)
    expires: Mapped[datetime] = mapped_column(DateTime, nullable=False)


# Career DB
class Source(Base):
    """Original input (resume text, chat). Canonical; never rewritten by AI."""

    __tablename__ = "source"
    id: Mapped[str] = _id()
    user_id: Mapped[str] = _owner()
    kind: Mapped[str] = mapped_column(Text, nullable=False)  # resume | chat
    file_name: Mapped[str | None] = mapped_column("fileName", Text)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    last_error: Mapped[str | None] = mapped_column("lastError", Text)
    created_at: Mapped[datetime] = _created_at()


class Experience(Base):
    __tablename__ = "experience"
    id: Mapped[str] = _id()
    user_id: Mapped[str] = _owner()
    source_id: Mapped[str | None] = mapped_column("sourceId", Text, ForeignKey("source.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(Text, nullable=False)
    organization: Mapped[str | None] = mapped_column(Text)
    project: Mapped[str | None] = mapped_column(Text)
    start_month: Mapped[str | None] = mapped_column("startMonth", Text)  # YYYY-MM
    end_month: Mapped[str | None] = mapped_column("endMonth", Text)
    role: Mapped[str | None] = mapped_column(Text)
    situation: Mapped[str | None] = mapped_column(Text)
    actions: Mapped[str | None] = mapped_column(Text)
    results: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _updated_at()


EXPERIENCE_FIELDS = ("title", "organization", "project", "startMonth", "endMonth", "role", "situation", "actions", "results")


class FieldProvenance(Base):
    """Only fields the AI wrote or changed. confirmedAt null = draft awaiting user confirmation."""

    __tablename__ = "field_provenance"
    __table_args__ = (PrimaryKeyConstraint("experienceId", "field", name="field_provenance_experienceId_field_pk"),)
    experience_id: Mapped[str] = mapped_column(
        "experienceId", Text, ForeignKey("experience.id", ondelete="CASCADE"), nullable=False
    )
    field: Mapped[str] = mapped_column(Text, nullable=False)
    model: Mapped[str] = mapped_column(Text, nullable=False)
    prompt_version: Mapped[str] = mapped_column("promptVersion", Text, nullable=False)
    created_at: Mapped[datetime] = _created_at()
    confirmed_at: Mapped[datetime | None] = mapped_column("confirmedAt", DateTime)


CLAIM_STATUSES = ("unconfirmed", "correct", "exact_value", "narrative_only", "unknown")


class NumericClaim(Base):
    __tablename__ = "numeric_claim"
    __table_args__ = (UniqueConstraint("experienceId", "field", "claim", name="numeric_claim_experienceId_field_claim_unique"),)
    id: Mapped[str] = _id()
    experience_id: Mapped[str] = mapped_column(
        "experienceId", Text, ForeignKey("experience.id", ondelete="CASCADE"), nullable=False
    )
    field: Mapped[str] = mapped_column(Text, nullable=False)
    claim: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Enum(*CLAIM_STATUSES, name="claim_status"), nullable=False, server_default="unconfirmed")
    exact_value: Mapped[str | None] = mapped_column("exactValue", Text)
    updated_at: Mapped[datetime] = _updated_at()


class DerivedView(Base):
    """Regenerable views (STAR, summary). Never canonical."""

    __tablename__ = "derived_view"
    __table_args__ = (PrimaryKeyConstraint("experienceId", "kind", name="derived_view_experienceId_kind_pk"),)
    experience_id: Mapped[str] = mapped_column(
        "experienceId", Text, ForeignKey("experience.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    content: Mapped[Any] = mapped_column(JSONB, nullable=False)
    model: Mapped[str] = mapped_column(Text, nullable=False)
    prompt_version: Mapped[str] = mapped_column("promptVersion", Text, nullable=False)
    created_at: Mapped[datetime] = _created_at()


class ExperienceTag(Base):
    __tablename__ = "experience_tag"
    __table_args__ = (PrimaryKeyConstraint("experienceId", "name", name="experience_tag_experienceId_name_pk"),)
    experience_id: Mapped[str] = mapped_column(
        "experienceId", Text, ForeignKey("experience.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(Text, nullable=False)  # tech | free
    important: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    model: Mapped[str | None] = mapped_column(Text)  # null = user-added
    prompt_version: Mapped[str | None] = mapped_column("promptVersion", Text)
    created_at: Mapped[datetime] = _created_at()


class Story(Base):
    """Reusable story for one appeal angle. Empty actions = draft."""

    __tablename__ = "story"
    id: Mapped[str] = _id()
    user_id: Mapped[str] = _owner()
    experience_id: Mapped[str] = mapped_column(
        "experienceId", Text, ForeignKey("experience.id", ondelete="CASCADE"), nullable=False
    )
    angle: Mapped[str] = mapped_column(Text, nullable=False)
    situation: Mapped[str | None] = mapped_column(Text)
    actions: Mapped[str | None] = mapped_column(Text)
    results: Mapped[str | None] = mapped_column(Text)
    best_for: Mapped[str | None] = mapped_column("bestFor", Text)
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _updated_at()


class CoverLetter(Base):
    __tablename__ = "cover_letter"
    id: Mapped[str] = _id()
    user_id: Mapped[str] = _owner()
    question: Mapped[str] = mapped_column(Text, nullable=False)
    char_limit: Mapped[int] = mapped_column("charLimit", Integer, nullable=False)
    # with_spaces | without_spaces | bytes
    char_limit_unit: Mapped[str] = mapped_column("charLimitUnit", Text, nullable=False, server_default="with_spaces")
    posting: Mapped[str | None] = mapped_column(Text)
    content: Mapped[str | None] = mapped_column(Text)
    model: Mapped[str | None] = mapped_column(Text)
    prompt_version: Mapped[str | None] = mapped_column("promptVersion", Text)
    verification: Mapped[Any | None] = mapped_column(JSONB)
    completed_at: Mapped[datetime | None] = mapped_column("completedAt", DateTime)
    selection: Mapped[Any | None] = mapped_column(JSONB)
    follow_up: Mapped[Any | None] = mapped_column("followUp", JSONB)
    last_error: Mapped[str | None] = mapped_column("lastError", Text)
    created_at: Mapped[datetime] = _created_at()


# Records for the admin page
class AiCall(Base):
    """One attempt at a model call, failed ones included (then `error` is set and the tokens are null)."""

    __tablename__ = "ai_call"
    id: Mapped[str] = _id()
    user_id: Mapped[str] = _owner()
    created_at: Mapped[datetime] = _created_at()
    step: Mapped[str] = mapped_column(Text, nullable=False)  # LangGraph node
    model: Mapped[str] = mapped_column(Text, nullable=False)
    input_tokens: Mapped[int | None] = mapped_column("inputTokens", Integer)
    output_tokens: Mapped[int | None] = mapped_column("outputTokens", Integer)
    ms: Mapped[int] = mapped_column(Integer, nullable=False)
    cost_usd: Mapped[float | None] = mapped_column("costUsd", Double)  # null = failed, or no price known for the model
    estimated: Mapped[bool] = mapped_column(Boolean, nullable=False)  # through a gateway, which may bill differently
    error: Mapped[str | None] = mapped_column(Text)


class ErrorLog(Base):
    """Every failed step. Source and CoverLetter keep only their last failure."""

    __tablename__ = "error_log"
    id: Mapped[str] = _id()
    user_id: Mapped[str] = _owner()
    created_at: Mapped[datetime] = _created_at()
    kind: Mapped[str] = mapped_column(Text, nullable=False)  # import | cover_letter
    target_id: Mapped[str] = mapped_column("targetId", Text, nullable=False)
    error: Mapped[str] = mapped_column(Text, nullable=False)


class Visit(Base):
    __tablename__ = "visit"
    id: Mapped[str] = _id()
    user_id: Mapped[str] = _owner()
    created_at: Mapped[datetime] = _created_at()
    path: Mapped[str] = mapped_column(Text, nullable=False)  # ids replaced with :id
    ip: Mapped[str] = mapped_column(Text, nullable=False)


class AppSetting(Base):
    """One row. Read it through app/app_settings.py."""

    __tablename__ = "app_setting"
    __table_args__ = (CheckConstraint("id = 1", name="app_setting_one_row"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    daily_limit: Mapped[int] = mapped_column("dailyLimit", Integer, nullable=False, server_default="10")  # AI calls per user
    ai_enabled: Mapped[bool] = mapped_column("aiEnabled", Boolean, nullable=False, server_default="true")
    notice: Mapped[str] = mapped_column(Text, nullable=False, server_default="")  # empty = none
    model: Mapped[str | None] = mapped_column(Text)  # null = LLM_MODEL
