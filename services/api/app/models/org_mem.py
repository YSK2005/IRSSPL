from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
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


class AthleteAcademyProfile(Base):
    """Canonical athlete organization profile preserving permanent User ID across transfers."""

    __tablename__ = "athlete_profiles"

    athlete_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    person_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("person.person_id"), unique=True, nullable=False, index=True
    )
    user_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    primary_academy_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=True, index=True
    )
    skate_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    skill_level: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class BatchEnrollment(Base):
    """Athlete enrollment into a batch (primary academy or approved cross-academy training)."""

    __tablename__ = "batch_enrollments"

    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    athlete_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    academy_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=False, index=True
    )
    batch_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("batches.batch_id"), nullable=False, index=True
    )
    enrollment_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="PRIMARY"
    )  # PRIMARY | CROSS_ACADEMY_TRAINING
    starts_on: Mapped[date] = mapped_column(Date, nullable=False)
    ends_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="ACTIVE"
    )  # PENDING | ACTIVE | ENDED | REJECTED
    approved_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class CoachAssignment(Base):
    """Multiple coaches and substitutes assigned to academy batches."""

    __tablename__ = "coach_assignments"

    assignment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    coach_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    academy_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=False, index=True
    )
    batch_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("batches.batch_id"), nullable=False, index=True
    )
    is_substitute: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)
    effective_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE")
    assigned_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class PersonalCoachingAssignment(Base):
    """Approved one-to-one personal coaching assignment within an academy."""

    __tablename__ = "personal_coaching_assignments"

    coaching_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    athlete_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    coach_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    academy_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=False, index=True
    )
    schedule_notes: Mapped[str | None] = mapped_column(String(240), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="REQUESTED"
    )  # REQUESTED | ACTIVE | ENDED | REJECTED
    approved_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class AcademyTransfer(Base):
    """Primary academy transfer with releasing/receiving checks preserving User ID & history."""

    __tablename__ = "academy_transfers"

    transfer_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    athlete_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    from_academy_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=True, index=True
    )
    to_academy_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=False, index=True
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    releasing_check_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="PENDING"
    )
    releasing_checked_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    releasing_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    receiving_check_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="PENDING"
    )
    receiving_checked_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    receiving_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    effective_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="PENDING"
    )  # PENDING | APPROVED | EFFECTIVE | REJECTED
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    requested_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class DigitalCard(Base):
    """Signed QR digital identity card linked to an activated membership."""

    __tablename__ = "digital_cards"
    __table_args__ = (UniqueConstraint("membership_id", name="uq_digital_card_membership"),)

    card_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    membership_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("memberships.membership_id"), nullable=False, index=True
    )
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    card_number: Mapped[str] = mapped_column(String(48), unique=True, nullable=False, index=True)
    signed_qr_payload: Mapped[str] = mapped_column(Text, nullable=False)
    qr_signature: Mapped[str] = mapped_column(String(128), nullable=False)
    verify_token: Mapped[str] = mapped_column(String(128), nullable=False)
    physical_card_requested: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revocation_reason: Mapped[str | None] = mapped_column(String(240), nullable=True)
    last_synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class MembershipPeriod(Base):
    """Historical membership validity and renewal transaction log (FR-MEM-01)."""

    __tablename__ = "membership_periods"

    period_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    membership_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("memberships.membership_id"), nullable=False, index=True
    )
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("invoices.invoice_id"), nullable=True, index=True
    )
    fee_plan_code: Mapped[str | None] = mapped_column(String(48), nullable=True)
    valid_from: Mapped[date | None] = mapped_column(Date, nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="PENDING_PAYMENT"
    )  # PENDING_PAYMENT | ACTIVE | EXPIRED | REVOKED
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

