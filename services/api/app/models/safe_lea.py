from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.security import utcnow
from app.db.base import Base


class MedicalProfile(Base):
    """Restricted athlete medical and emergency contact profile (FR-SAFE)."""

    __tablename__ = "medical_profiles"

    medical_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    athlete_user_code: Mapped[str] = mapped_column(
        String(32), unique=True, nullable=False, index=True
    )
    blood_group: Mapped[str | None] = mapped_column(String(16), nullable=True)
    encrypted_medical_details: Mapped[str | None] = mapped_column(Text, nullable=True)
    allergies: Mapped[str | None] = mapped_column(String(300), nullable=True)
    emergency_contact_name: Mapped[str] = mapped_column(String(160), nullable=False)
    emergency_contact_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    fitness_declared: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    clearance_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="CLEARED"
    )  # CLEARED | RESTRICTED | PENDING_REVIEW
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class SafetyChecklist(Base):
    """Pre-training and pre-competition protective equipment & track checklist."""

    __tablename__ = "safety_checklists"

    checklist_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    scope_type: Mapped[str] = mapped_column(
        String(32), nullable=False
    )  # TRAINING_SESSION | COMPETITION
    scope_ref: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    inspector_user_code: Mapped[str] = mapped_column(String(32), nullable=False)
    helmet_ok: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    guards_ok: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    skates_ok: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    track_surface_ok: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    first_aid_kit_ready: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notes: Mapped[str | None] = mapped_column(String(300), nullable=True)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    checked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class SafetyIncident(Base):
    """Safety injury or confidential safeguarding incident with escalation workflow."""

    __tablename__ = "safety_incidents"

    incident_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    athlete_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    reporter_user_code: Mapped[str] = mapped_column(String(32), nullable=False)
    scope_type: Mapped[str] = mapped_column(
        String(32), nullable=False
    )  # TRAINING | COMPETITION | SAFEGUARDING
    scope_ref: Mapped[str | None] = mapped_column(String(64), nullable=True)
    severity: Mapped[str] = mapped_column(
        String(16), nullable=False
    )  # LOW | MEDIUM | HIGH | CRITICAL
    is_safeguarding: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    first_aid_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    guardian_alert_sent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="OPEN"
    )  # OPEN | TRIAGED | ESCALATED_SUPER_ADMIN | RESOLVED
    assigned_to_user_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    resolution_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class ActivityRestriction(Base):
    """Temporary medical/safety activity restriction blocking participation until cleared."""

    __tablename__ = "activity_restrictions"

    restriction_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    athlete_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    reason: Mapped[str] = mapped_column(String(300), nullable=False)
    imposed_by_user_code: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE")  # ACTIVE | CLEARED
    clearance_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    cleared_by_user_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    cleared_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Season(Base):
    """League season governing academy teams and competition standings (FR-LEA)."""

    __tablename__ = "league_seasons"

    season_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    season_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="ACTIVE"
    )  # DRAFT | ACTIVE | CLOSED
    created_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class LeagueTeam(Base):
    """Academy-owned league team (no commercial franchises, auctions, or drafts)."""

    __tablename__ = "league_teams"

    team_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    season_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("league_seasons.season_id"), nullable=False, index=True
    )
    academy_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    coach_user_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    max_size: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="DRAFT"
    )  # DRAFT | APPROVED | LOCKED
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class TeamRoster(Base):
    """Versioned team nomination, guardian confirmation, approval, lock & reserve replacement."""

    __tablename__ = "team_rosters"

    roster_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    team_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("league_teams.team_id"), nullable=False, index=True
    )
    athlete_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    primary_academy_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=False
    )
    roster_role: Mapped[str] = mapped_column(
        String(24), nullable=False, default="MAIN"
    )  # CAPTAIN | MAIN | RESERVE
    trial_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    selection_rationale: Mapped[str | None] = mapped_column(String(300), nullable=True)
    guardian_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="PROPOSED"
    )  # PROPOSED | CONFIRMED | APPROVED | LOCKED | REPLACED | WITHDRAWN
    replaced_by_user_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
