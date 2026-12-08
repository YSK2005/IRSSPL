from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import JSON, Boolean, Date, DateTime, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.security import utcnow
from app.db.base import Base


class PaymentTransaction(Base):
    """Verified online gateway or offline cash/bank payment transaction (minor units)."""

    __tablename__ = "payment_transactions"

    payment_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    invoice_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("invoices.invoice_id"), nullable=False, index=True
    )
    transaction_ref: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    method: Mapped[str] = mapped_column(
        String(24), nullable=False, default="UPI"
    )  # UPI | CARD | NETBANKING | CASH | BANK_TRANSFER
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    proof_ref: Mapped[str | None] = mapped_column(String(300), nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="INITIATED"
    )  # INITIATED | PENDING_VERIFICATION | SUCCEEDED | FAILED
    verified_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    settled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RefundRequest(Base):
    """Refund request enforcing SUM(refunds) <= captured payment and optimistic locking."""

    __tablename__ = "refund_requests"

    refund_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    payment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("payment_transactions.payment_id"), nullable=False, index=True
    )
    invoice_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("invoices.invoice_id"), nullable=False, index=True
    )
    requested_by_user_code: Mapped[str] = mapped_column(String(32), nullable=False)
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="REQUESTED"
    )  # REQUESTED | APPROVED | REJECTED | SUCCEEDED | FAILED
    approved_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class FinancialPeriod(Base):
    """Financial period close/reopen lock preventing unauthorized postings."""

    __tablename__ = "financial_periods"

    period_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    period_code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, index=True)
    starts_on: Mapped[date] = mapped_column(Date, nullable=False)
    ends_on: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="OPEN")  # OPEN | CLOSED
    closed_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class LedgerEntry(Base):
    """Append-only balanced double-entry ledger postings across academy/event dimensions."""

    __tablename__ = "ledger_entries"

    ledger_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    journal_group_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False, index=True)
    period_code: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    academy_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=True, index=True
    )
    event_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("competitions.event_id"), nullable=True, index=True
    )
    payment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("payment_transactions.payment_id"), nullable=True
    )
    refund_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("refund_requests.refund_id"), nullable=True
    )
    account_code: Mapped[str] = mapped_column(String(48), nullable=False)
    entry_type: Mapped[str] = mapped_column(String(12), nullable=False)  # DEBIT | CREDIT
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    description: Mapped[str] = mapped_column(String(240), nullable=False)
    created_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class ExpenseRecord(Base):
    """Academy/organization expense, salary, and coaching commission record."""

    __tablename__ = "expenses"

    expense_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    academy_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("academies.academy_id"), nullable=True, index=True
    )
    period_code: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    payee_user_code: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    evidence_ref: Mapped[str | None] = mapped_column(String(240), nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="APPROVED")
    approved_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class Sponsor(Base):
    """Central sponsorship prospect & organization profile (no initial sponsor portal)."""

    __tablename__ = "sponsors"

    sponsor_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organization_name: Mapped[str] = mapped_column(String(160), nullable=False)
    industry: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    contact_name: Mapped[str] = mapped_column(String(160), nullable=False)
    contact_email: Mapped[str] = mapped_column(String(255), nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="LEAD"
    )  # LEAD | QUALIFIED | ACTIVE | ARCHIVED
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class SponsorPackage(Base):
    """Monetary and in-kind sponsorship package definitions."""

    __tablename__ = "sponsor_packages"

    package_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    package_code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    tier: Mapped[str] = mapped_column(String(24), nullable=False, default="GOLD")
    contribution_type: Mapped[str] = mapped_column(
        String(16), nullable=False, default="MONETARY"
    )  # MONETARY | IN_KIND
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    benefits: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class SponsorContract(Base):
    """Versioned sponsorship agreement with industry/scope exclusivity & Super Admin approval."""

    __tablename__ = "sponsor_contracts"

    contract_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    contract_code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    sponsor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("sponsors.sponsor_id"), nullable=False, index=True
    )
    package_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("sponsor_packages.package_id"), nullable=False
    )
    scope_type: Mapped[str] = mapped_column(String(24), nullable=False, default="LEAGUE")
    scope_ref: Mapped[str] = mapped_column(String(64), nullable=False, default="ALL")
    industry: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    exclusive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    starts_on: Mapped[date] = mapped_column(Date, nullable=False)
    ends_on: Mapped[date] = mapped_column(Date, nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="REVIEW"
    )  # DRAFT | REVIEW | ACTIVE | EXPIRED | TERMINATED
    approved_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class SponsorDeliverable(Base):
    """Scheduled child-safe sponsor branding placements and aggregate impression/click tracking."""

    __tablename__ = "sponsor_deliverables"

    deliverable_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    contract_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("sponsor_contracts.contract_id"), nullable=False, index=True
    )
    placement: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    impressions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    clicks: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    evidence_ref: Mapped[str | None] = mapped_column(String(240), nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
