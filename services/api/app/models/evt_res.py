from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.security import utcnow
from app.db.base import Base


class CategoryTemplate(Base):
    """Centrally managed competition category template (Super Admin governed)."""

    __tablename__ = "category_templates"

    template_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    template_code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    age_group: Mapped[str] = mapped_column(String(48), nullable=False)
    gender: Mapped[str] = mapped_column(String(24), nullable=False)
    skate_type: Mapped[str] = mapped_column(String(16), nullable=False)
    skill_level: Mapped[str] = mapped_column(String(48), nullable=False, default="OPEN")
    default_distance_m: Mapped[int] = mapped_column(Integer, nullable=False, default=300)
    race_format: Mapped[str] = mapped_column(String(32), nullable=False, default="TIME_TRIAL")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class EventCategory(Base):
    """Event-specific category configuration derived from a CategoryTemplate."""

    __tablename__ = "event_categories"

    event_category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    template_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("category_templates.template_id"), nullable=True
    )
    category_name: Mapped[str] = mapped_column(String(120), nullable=False)
    distance_m: Mapped[int] = mapped_column(Integer, nullable=False)
    race_format: Mapped[str] = mapped_column(String(32), nullable=False, default="HEAT")
    capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=64)
    entry_fee_minor: Mapped[int] = mapped_column(Integer, nullable=False, default=50000)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class Race(Base):
    """Scheduled race heat/semifinal/final/time-trial with track conflict guard."""

    __tablename__ = "races"

    race_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    event_category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("event_categories.event_category_id"), nullable=False, index=True
    )
    stage: Mapped[str] = mapped_column(String(32), nullable=False, default="HEAT")
    heat_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    track_name: Mapped[str] = mapped_column(String(64), nullable=False, default="Track-A")
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    rest_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="SCHEDULED"
    )  # SCHEDULED | REPORTING | READY | RUNNING | FINISHED | CANCELLED
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class OfficialAssignment(Base):
    """Appointed competition officials (Starter, Timing Operator, Referee)."""

    __tablename__ = "official_assignments"
    __table_args__ = (
        UniqueConstraint("event_id", "user_code", "duty", name="uq_official_duty"),
    )

    official_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    duty: Mapped[str] = mapped_column(
        String(32), nullable=False
    )  # STARTER | TIMING_OPERATOR | REFEREE
    assigned_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class EventCoach(Base):
    """Event-scoped coach accreditation (IRSSPL or verified external coach) per CR-03."""

    __tablename__ = "event_coaches"
    __table_args__ = (UniqueConstraint("event_id", "coach_code", name="uq_event_coach"),)

    event_coach_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    coach_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    coach_name: Mapped[str] = mapped_column(String(160), nullable=False)
    coach_source: Mapped[str] = mapped_column(
        String(24), nullable=False, default="IRSSPL"
    )  # IRSSPL | EXTERNAL
    safeguarding_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    credential_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="PENDING"
    )  # PENDING | VERIFIED | ACTIVE | REVOKED | EXPIRED
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verified_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class EntryCoachAssociation(Base):
    """Same-event BYOC link between an EventEntry and an EventCoach (CR-03)."""

    __tablename__ = "entry_coach_associations"
    __table_args__ = (UniqueConstraint("entry_id", "event_coach_id", name="uq_entry_coach_link"),)

    association_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    entry_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("event_entries.entry_id"), nullable=False, index=True
    )
    event_coach_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("event_coaches.event_coach_id"), nullable=False, index=True
    )
    confirmation_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="PENDING"
    )  # PENDING | CONFIRMED | DECLINED | REVOKED
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class BibAllocation(Base):
    """Unique event bib number and QR mapping per entry."""

    __tablename__ = "bib_allocations"
    __table_args__ = (
        UniqueConstraint("event_id", "bib_number", name="uq_event_bib_number"),
        UniqueConstraint("entry_id", name="uq_entry_bib"),
    )

    bib_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    entry_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("event_entries.entry_id"), nullable=False, index=True
    )
    athlete_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    bib_number: Mapped[str] = mapped_column(String(24), nullable=False)
    bib_qr_token: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class EventCheckin(Base):
    """Venue check-in for athletes and accredited coaches with offline sync idempotency."""

    __tablename__ = "event_checkins"

    checkin_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    participant_type: Mapped[str] = mapped_column(String(16), nullable=False)  # ATHLETE | COACH
    participant_ref: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    equipment_ok: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="PRESENT")
    sync_key: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    checked_by_user_code: Mapped[str] = mapped_column(String(32), nullable=False)
    checked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class RaceTiming(Base):
    """Official manual race timing isolated from training TimingRecord."""

    __tablename__ = "race_timings"

    race_timing_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    race_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("races.race_id"), nullable=False, index=True
    )
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    athlete_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    official_user_code: Mapped[str] = mapped_column(String(32), nullable=False)
    elapsed_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    outcome_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="FINISHED"
    )  # FINISHED | DNS | DNF | DSQ | FALSE_START
    penalty_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sync_key: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class RaceResultVersion(Base):
    """Immutable version audit trail for provisional, final, and corrected official results."""

    __tablename__ = "race_result_versions"

    version_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    result_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competition_results.result_id"), nullable=False, index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    official_time_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    result_status: Mapped[str] = mapped_column(String(24), nullable=False)
    penalty_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    rulebook_version_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    actor_user_code: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class Protest(Base):
    """Official result protest & Super Admin appeal workflow."""

    __tablename__ = "protests"

    protest_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    result_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competition_results.result_id"), nullable=False, index=True
    )
    submitted_by_user_code: Mapped[str] = mapped_column(String(32), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_ref: Mapped[str | None] = mapped_column(String(240), nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="SUBMITTED"
    )  # SUBMITTED | UNDER_REVIEW | ACCEPTED | REJECTED | APPEALED_SUPER_ADMIN
    resolution_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_by_user_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class RankingSnapshot(Base):
    """Rebuildable individual and academy/team standings computed from FINAL results."""

    __tablename__ = "ranking_snapshots"

    ranking_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    scope_type: Mapped[str] = mapped_column(String(24), nullable=False)  # INDIVIDUAL | ACADEMY
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    subject_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    subject_name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gold: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    silver: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    bronze: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rank_position: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    rulebook_version_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    computed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class Certificate(Base):
    """QR-verifiable achievement/participation certificate with revocation & reissue."""

    __tablename__ = "certificates"

    certificate_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    certificate_code: Mapped[str] = mapped_column(
        String(48), unique=True, nullable=False, index=True
    )
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    result_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competition_results.result_id"), nullable=False, index=True
    )
    athlete_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    athlete_name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    medal: Mapped[str] = mapped_column(String(24), nullable=False)  # GOLD | SILVER | BRONZE | PARTICIPATION
    signed_qr_payload: Mapped[str] = mapped_column(Text, nullable=False)
    qr_signature: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="ACTIVE"
    )  # ACTIVE | REVOKED | REISSUED
    revoked_reason: Mapped[str | None] = mapped_column(String(240), nullable=True)
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
