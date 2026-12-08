from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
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


class PublicAnnouncement(Base):
    """Public CMS announcements & news articles (FR-COM)."""

    __tablename__ = "public_announcements"

    announcement_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(String(400), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="NEWS")
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="DRAFT"
    )  # DRAFT | REVIEW | PUBLISHED | ARCHIVED
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class Notification(Base):
    """Idempotent multi-channel notification log (FR-COM)."""

    __tablename__ = "notifications"
    __table_args__ = (
        UniqueConstraint("account_id", "channel", "event_key", name="uq_notification_idempotent"),
    )

    notification_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False, index=True
    )
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    channel: Mapped[str] = mapped_column(String(16), nullable=False, default="IN_APP")
    event_key: Mapped[str] = mapped_column(String(128), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="DELIVERED")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class NotificationPreference(Base):
    """Per-account optional notification preferences."""

    __tablename__ = "notification_preferences"

    pref_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    email_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    web_push_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    essential_alerts_locked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class PolicyVersion(Base):
    """Versioned legal, privacy, safeguarding, and media consent policies (FR-PRV)."""

    __tablename__ = "policy_versions"
    __table_args__ = (UniqueConstraint("policy_type", "version_code", name="uq_policy_version"),)

    policy_version_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    policy_type: Mapped[str] = mapped_column(String(32), nullable=False)
    version_code: Mapped[str] = mapped_column(String(24), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="EFFECTIVE"
    )  # DRAFT | EFFECTIVE | SUPERSEDED
    effective_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class LegalHold(Base):
    """Legal hold preventing automated or user-requested deletion of held records."""

    __tablename__ = "legal_holds"

    hold_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    reason: Mapped[str] = mapped_column(String(400), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE")  # ACTIVE | RELEASED
    placed_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PrivacyRequest(Base):
    """Data access/export, correction, and deletion requests honoring legal holds."""

    __tablename__ = "privacy_requests"

    request_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    request_type: Mapped[str] = mapped_column(
        String(32), nullable=False
    )  # DATA_EXPORT | CORRECTION | DELETION | CONSENT_WITHDRAWAL
    details: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="SUBMITTED"
    )  # SUBMITTED | COMPLETED | REFUSED_LEGAL_HOLD | REJECTED
    decision_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    decided_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class SyncOperation(Base):
    """Offline PWA IndexedDB sync operation log with durable deduplication & conflict review."""

    __tablename__ = "sync_operations"
    __table_args__ = (
        UniqueConstraint("account_id", "idempotency_key", name="uq_sync_actor_idempotency"),
    )

    operation_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False, index=True
    )
    device_id: Mapped[str] = mapped_column(String(64), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False)
    entity_type: Mapped[str] = mapped_column(
        String(32), nullable=False
    )  # ATTENDANCE | TIMING_SESSION | RACE_TIMING | EVENT_CHECKIN
    entity_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    expected_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="ACCEPTED"
    )  # ACCEPTED | CONFLICT | REJECTED
    conflict_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    resolved_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
