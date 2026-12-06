from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.security import utcnow
from app.db.base import Base


class Membership(Base):
    __tablename__ = "memberships"

    membership_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    person_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("person.person_id"), nullable=False, index=True
    )
    user_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    member_type: Mapped[str] = mapped_column(String(24), nullable=False, default="STUDENT")
    academy_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    skate_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    valid_from: Mapped[date | None] = mapped_column(Date, nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="PENDING_PAYMENT")
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, nullable=True)
    card_number: Mapped[str | None] = mapped_column(String(48), unique=True, nullable=True)
    verify_token: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"

    attendance_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    batch_name: Mapped[str] = mapped_column(String(120), nullable=False)
    session_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="PRESENT")
    notes: Mapped[str | None] = mapped_column(String(240), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class LeaveRequest(Base):
    __tablename__ = "leave_requests"

    leave_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    from_date: Mapped[date] = mapped_column(Date, nullable=False)
    to_date: Mapped[date] = mapped_column(Date, nullable=False)
    reason: Mapped[str] = mapped_column(String(300), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="PENDING")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class TimingRecord(Base):
    __tablename__ = "timing_records"

    timing_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    session_label: Mapped[str] = mapped_column(String(120), nullable=False)
    distance_m: Mapped[int] = mapped_column(Integer, nullable=False)
    elapsed_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    is_official: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class EventEntry(Base):
    __tablename__ = "event_entries"

    entry_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=False, index=True
    )
    event_code: Mapped[str] = mapped_column(String(64), nullable=False)
    athlete_user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    coach_user_code: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    byoc_status: Mapped[str] = mapped_column(String(24), nullable=False, default="NONE")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ENTERED")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class ConsentPreference(Base):
    __tablename__ = "consent_preferences"

    consent_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    media_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    marketing_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    policy_version: Mapped[str] = mapped_column(String(24), nullable=False, default="v1.1")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
