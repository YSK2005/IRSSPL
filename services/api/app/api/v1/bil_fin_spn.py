from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import uuid
from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import AuthContext, require_any_permission, require_permission, require_roles
from app.core.security import utcnow
from app.db.session import get_db
from app.models.admin_ops import Invoice
from app.models.iam import Account, Person
from app.models.org_mem import MembershipPeriod
from app.models.student_portal import Membership
from app.models.registration import GuardianLink
from app.services.notification_service import send_portal_notification
from app.services.task_routing_service import create_routed_task
from app.models.bil_fin_spn import (
    ExpenseRecord,
    FinancialPeriod,
    LedgerEntry,
    PaymentTransaction,
    RefundRequest,
    Sponsor,
    SponsorContract,
    SponsorDeliverable,
    SponsorPackage,
)
from app.services.iam_service import record_audit
from app.services.integrations import create_gateway_order
from app.services.org_mem_service import sync_membership_for_paid_invoice

router = APIRouter(tags=["billing-finance-sponsorship"])


# ---------- Schemas ----------


class PaymentIntentRequest(BaseModel):
    invoice_id: str
    method: Literal["UPI", "CARD", "NETBANKING"] = "UPI"
    idempotency_key: str | None = Field(default=None, max_length=128)


class RazorpayVerifyRequest(BaseModel):
    transaction_ref: str = Field(min_length=4, max_length=120)
    razorpay_order_id: str = Field(min_length=4, max_length=120)
    razorpay_payment_id: str = Field(min_length=4, max_length=120)
    razorpay_signature: str = Field(min_length=16, max_length=256)


class OfflinePaymentProofRequest(BaseModel):
    invoice_id: str
    method: Literal["CASH", "BANK_TRANSFER"]
    transaction_ref: str = Field(min_length=4, max_length=120)
    amount_minor: int = Field(ge=100)
    proof_ref: str = Field(min_length=3, max_length=300)


class RefundCreateRequest(BaseModel):
    payment_id: str
    amount_minor: int = Field(ge=100)
    reason: str = Field(min_length=4, max_length=500)


class RefundDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]
    expected_version: int = Field(ge=1)


class RefundExecuteRequest(BaseModel):
    expected_version: int = Field(ge=1)
    settlement_ref: str = Field(min_length=3, max_length=120)


class PeriodCreateRequest(BaseModel):
    period_code: str = Field(min_length=4, max_length=16)
    starts_on: date
    ends_on: date


class ExpenseCreateRequest(BaseModel):
    academy_id: str | None = None
    period_code: str = Field(min_length=4, max_length=16)
    category: Literal["SALARY", "COMMISSION", "VENUE", "EQUIPMENT", "OPERATIONS"]
    payee_user_code: str | None = Field(default=None, max_length=32)
    amount_minor: int = Field(ge=100)
    description: str = Field(min_length=3, max_length=300)
    evidence_ref: str | None = Field(default=None, max_length=240)


class PublicSponsorEnquiryRequest(BaseModel):
    organization_name: str = Field(min_length=2, max_length=160)
    industry: str = Field(min_length=2, max_length=80)
    contact_name: str = Field(min_length=2, max_length=160)
    contact_email: str = Field(min_length=5, max_length=255)
    contact_phone: str | None = Field(default=None, max_length=32)


class SponsorPackageCreateRequest(BaseModel):
    package_code: str = Field(min_length=3, max_length=48)
    name: str = Field(min_length=3, max_length=160)
    tier: Literal["TITLE", "PLATINUM", "GOLD", "SILVER", "IN_KIND"] = "GOLD"
    contribution_type: Literal["MONETARY", "IN_KIND"] = "MONETARY"
    amount_minor: int = Field(ge=0)
    benefits: dict[str, Any] = Field(default_factory=dict)


class SponsorContractCreateRequest(BaseModel):
    sponsor_id: str
    package_id: str
    scope_type: Literal["LEAGUE", "SEASON", "EVENT", "ACADEMY"] = "LEAGUE"
    scope_ref: str = Field(default="ALL", min_length=1, max_length=64)
    exclusive: bool = False
    amount_minor: int = Field(ge=0)
    starts_on: date
    ends_on: date


class DeliverableCreateRequest(BaseModel):
    placement: Literal["WEBSITE_BANNER", "EVENT_VENUE", "LEADERBOARD", "CERTIFICATE"]
    title: str = Field(min_length=3, max_length=160)
    evidence_ref: str | None = Field(default=None, max_length=240)


# ---------- Ledger & Period Helpers ----------


def _assert_period_open(db: Session, period_code: str) -> None:
    fp = db.scalar(select(FinancialPeriod).where(FinancialPeriod.period_code == period_code))
    if fp is not None and fp.status == "CLOSED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "FINANCIAL_PERIOD_CLOSED",
                "message": f"Financial period {period_code} is closed; postings require Super Admin reopen.",
            },
        )


def _assert_invoice_access(db: Session, auth: AuthContext, inv: Invoice) -> None:
    if auth.role_code == "SUPER_ADMIN":
        return
    if auth.role_code == "ADMIN":
        if "finance.routine" in auth.permissions or inv.user_code == auth.account.user_code:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "PERMISSION_DENIED", "message": "Missing required permission: finance.routine"},
        )
    if inv.user_code and inv.user_code == auth.account.user_code:
        return
    auth_email = (
        auth.account.person.email.strip().lower()
        if auth.account.person and auth.account.person.email
        else ""
    )
    if auth_email and inv.person_email and inv.person_email.strip().lower() == auth_email:
        return
    guardian_links = db.scalars(
        select(GuardianLink).where(
            GuardianLink.verification_status == "VERIFIED",
            or_(
                GuardianLink.guardian_account_id == auth.account.account_id,
                GuardianLink.guardian_email == auth_email,
            )
            if auth_email
            else GuardianLink.guardian_account_id == auth.account.account_id,
        )
    ).all()
    if guardian_links:
        ward_person_ids = [g.athlete_person_id for g in guardian_links]
        ward_emails = {
            e.strip().lower()
            for e in db.scalars(
                select(Person.email).where(Person.person_id.in_(ward_person_ids))
            ).all()
            if e
        }
        ward_codes = set(
            db.scalars(
                select(Account.user_code).where(Account.person_id.in_(ward_person_ids))
            ).all()
        )
        if (inv.user_code and inv.user_code in ward_codes) or (
            inv.person_email and inv.person_email.strip().lower() in ward_emails
        ):
            return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={"code": "INVOICE_ACCESS_DENIED", "message": "You are not authorized to act on this invoice."},
    )


def _post_balanced_journal(
    db: Session,
    *,
    period_code: str,
    debit_account: str,
    credit_account: str,
    amount_minor: int,
    description: str,
    actor_account_id: uuid.UUID | None = None,
    payment_id: uuid.UUID | None = None,
    refund_id: uuid.UUID | None = None,
    academy_id: uuid.UUID | None = None,
    event_id: uuid.UUID | None = None,
) -> uuid.UUID:
    _assert_period_open(db, period_code)
    gid = uuid.uuid4()
    db.add(
        LedgerEntry(
            journal_group_id=gid,
            period_code=period_code,
            academy_id=academy_id,
            event_id=event_id,
            payment_id=payment_id,
            refund_id=refund_id,
            account_code=debit_account,
            entry_type="DEBIT",
            amount_minor=amount_minor,
            description=description,
            created_by_account_id=actor_account_id,
        )
    )
    db.add(
        LedgerEntry(
            journal_group_id=gid,
            period_code=period_code,
            academy_id=academy_id,
            event_id=event_id,
            payment_id=payment_id,
            refund_id=refund_id,
            account_code=credit_account,
            entry_type="CREDIT",
            amount_minor=amount_minor,
            description=description,
            created_by_account_id=actor_account_id,
        )
    )
    return gid


# ---------- Billing & Payment Gateway (FR-BIL) ----------


@router.post("/payments/intents", status_code=status.HTTP_201_CREATED)
def create_payment_intent(
    payload: PaymentIntentRequest,
    idempotency_key_hdr: str | None = Header(default=None, alias="Idempotency-Key"),
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    idem_key = (idempotency_key_hdr or payload.idempotency_key or "").strip() or None
    try:
        iid = uuid.UUID(payload.invoice_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Invoice not found.") from exc
    inv = db.get(Invoice, iid)
    if inv is None:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    _assert_invoice_access(db, auth, inv)
    if inv.status == "PAID":
        raise HTTPException(status_code=409, detail="Invoice is already paid.")

    if idem_key:
        existing = db.scalar(
            select(PaymentTransaction).where(PaymentTransaction.idempotency_key == idem_key)
        )
        if existing is not None:
            if existing.invoice_id != inv.invoice_id or existing.method != payload.method:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "IDEMPOTENCY_MISMATCH", "message": "Idempotency key reused with different payload."},
                )
            return {
                "payment_id": str(existing.payment_id),
                "transaction_ref": existing.transaction_ref,
                "amount_minor": existing.amount_minor,
                "status": existing.status,
            }

    txn_ref = f"GW-{secrets.token_hex(6).upper()}"
    txn = PaymentTransaction(
        invoice_id=inv.invoice_id,
        transaction_ref=txn_ref,
        idempotency_key=idem_key,
        method=payload.method,
        amount_minor=inv.amount_minor,
        currency=inv.currency,
        status="INITIATED",
    )
    db.add(txn)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PAYMENT_INTENT_CREATED",
        entity_type="PAYMENT_TRANSACTION",
        entity_id=str(txn.payment_id),
        details={"transaction_ref": txn_ref, "invoice_number": inv.invoice_number},
    )
    db.commit()
    gateway_order = create_gateway_order(
        receipt=txn.transaction_ref,
        amount_minor=txn.amount_minor,
        currency=txn.currency,
        method=txn.method,
    )
    return {
        "payment_id": str(txn.payment_id),
        "transaction_ref": txn.transaction_ref,
        "amount_minor": txn.amount_minor,
        "currency": txn.currency,
        "status": txn.status,
        "gateway_order": gateway_order,
    }


def _settle_gateway_payment(
    db: Session,
    *,
    txn: PaymentTransaction,
    inv: Invoice,
    proof_ref: str | None = None,
) -> None:
    """Mark gateway payment succeeded, post ledger entry, and activate linked membership."""
    txn.status = "SUCCEEDED"
    txn.settled_at = utcnow()
    if proof_ref:
        txn.proof_ref = proof_ref
    inv.status = "PAID"
    inv.payment_ref = txn.transaction_ref
    inv.paid_at = txn.settled_at

    period_code = utcnow().strftime("%Y-%m")
    _post_balanced_journal(
        db,
        period_code=period_code,
        debit_account="CASH_GATEWAY",
        credit_account="MEMBERSHIP_REVENUE",
        amount_minor=txn.amount_minor,
        description=f"Verified gateway payment {txn.transaction_ref} for {inv.invoice_number}",
        payment_id=txn.payment_id,
    )
    sync_membership_for_paid_invoice(
        db, invoice=inv, actor_account_id=inv.created_by_account_id
    )


@router.post("/payments/razorpay/verify")
def verify_razorpay_payment(
    payload: RazorpayVerifyRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    settings = get_settings()
    if not settings.razorpay_key_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Razorpay secret is not configured on the server.",
        )

    txn = db.scalar(
        select(PaymentTransaction).where(
            PaymentTransaction.transaction_ref == payload.transaction_ref.strip()
        )
    )
    if txn is None:
        raise HTTPException(status_code=404, detail="Payment transaction not found.")
    inv = db.get(Invoice, txn.invoice_id)
    if inv is None:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    _assert_invoice_access(db, auth, inv)

    if txn.status == "SUCCEEDED":
        return {
            "transaction_ref": txn.transaction_ref,
            "status": txn.status,
            "invoice_status": inv.status,
            "razorpay_payment_id": payload.razorpay_payment_id,
        }

    message = f"{payload.razorpay_order_id.strip()}|{payload.razorpay_payment_id.strip()}".encode("utf-8")
    expected_sig = hmac.new(
        settings.razorpay_key_secret.encode("utf-8"),
        message,
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected_sig, payload.razorpay_signature.strip().lower()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Razorpay payment signature.",
        )

    _settle_gateway_payment(
        db,
        txn=txn,
        inv=inv,
        proof_ref=f"razorpay:{payload.razorpay_payment_id.strip()}",
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RAZORPAY_PAYMENT_VERIFIED",
        entity_type="PAYMENT_TRANSACTION",
        entity_id=str(txn.payment_id),
        details={
            "transaction_ref": txn.transaction_ref,
            "razorpay_order_id": payload.razorpay_order_id.strip(),
            "razorpay_payment_id": payload.razorpay_payment_id.strip(),
        },
    )
    db.commit()
    return {
        "transaction_ref": txn.transaction_ref,
        "status": txn.status,
        "invoice_status": inv.status,
        "razorpay_payment_id": payload.razorpay_payment_id.strip(),
    }


@router.post("/webhooks/payment-provider")
async def handle_payment_webhook(
    request: Request,
    signature: str | None = Header(default=None, alias="X-IRSSPL-Signature"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    raw_body = await request.body()
    settings = get_settings()
    expected = hmac.new(
        settings.secret_key.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()
    if not signature or not hmac.compare_digest(expected, signature.strip().lower()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_WEBHOOK_SIGNATURE", "message": "Webhook signature invalid."},
        )

    try:
        data = json.loads(raw_body.decode("utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Malformed webhook JSON.") from exc

    txn_ref = str(data.get("transaction_ref") or "").strip()
    event_status = str(data.get("status") or "").upper()
    if not txn_ref:
        raise HTTPException(status_code=422, detail="transaction_ref required.")

    txn = db.scalar(
        select(PaymentTransaction).where(PaymentTransaction.transaction_ref == txn_ref)
    )
    if txn is None:
        raise HTTPException(status_code=404, detail="Payment transaction not found.")

    # Idempotent replay guard
    if txn.status == "SUCCEEDED":
        return {"transaction_ref": txn.transaction_ref, "status": txn.status, "deduplicated": True}

    inv = db.get(Invoice, txn.invoice_id)
    assert inv is not None
    if event_status == "SUCCEEDED":
        _settle_gateway_payment(db, txn=txn, inv=inv)
    else:
        txn.status = "FAILED"

    record_audit(
        db,
        actor_account_id=None,
        action="PAYMENT_WEBHOOK_PROCESSED",
        entity_type="PAYMENT_TRANSACTION",
        entity_id=str(txn.payment_id),
        details={"transaction_ref": txn.transaction_ref, "status": txn.status},
    )
    db.commit()
    return {"transaction_ref": txn.transaction_ref, "status": txn.status, "deduplicated": False}


@router.post("/payments/offline", status_code=status.HTTP_201_CREATED)
def submit_offline_payment_proof(
    payload: OfflinePaymentProofRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        iid = uuid.UUID(payload.invoice_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Invoice not found.") from exc
    inv = db.get(Invoice, iid)
    if inv is None:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    _assert_invoice_access(db, auth, inv)

    ref = payload.transaction_ref.strip()
    if db.scalar(select(PaymentTransaction).where(PaymentTransaction.transaction_ref == ref)):
        raise HTTPException(status_code=409, detail="Duplicate transaction reference.")

    txn = PaymentTransaction(
        invoice_id=inv.invoice_id,
        transaction_ref=ref,
        method=payload.method,
        amount_minor=payload.amount_minor,
        currency=inv.currency,
        proof_ref=payload.proof_ref.strip(),
        status="PENDING_VERIFICATION",
    )
    db.add(txn)
    db.flush()

    create_routed_task(
        db,
        task_type="PAYMENT_VERIFICATION",
        object_id=str(txn.payment_id),
        title=f"Payment Verification · {inv.invoice_number} ({payload.method})",
        description=f"Verify offline/proof payment {ref} for {inv.user_code or inv.person_email}.",
        actor_account_id=auth.account.account_id,
    )
    send_portal_notification(
        db,
        account_id=auth.account.account_id,
        title="Membership Payment Submitted",
        body=f"Payment reference {ref} for invoice {inv.invoice_number} is queued for Admin 4 verification.",
        category="PAYMENT",
    )

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="OFFLINE_PAYMENT_PROOF_SUBMITTED",
        entity_type="PAYMENT_TRANSACTION",
        entity_id=str(txn.payment_id),
        details={"transaction_ref": ref, "method": payload.method},
    )
    db.commit()
    return {"payment_id": str(txn.payment_id), "status": txn.status}


class PaymentVerifyDecisionRequest(BaseModel):
    decision: Literal["VERIFY", "REJECT", "REQUEST_INFO", "ESCALATE"] = "VERIFY"
    remarks: str = Field(default="", max_length=500)


def _finance_payment_review(auth: AuthContext) -> bool:
    return auth.role_code == "SUPER_ADMIN" or "finance.routine" in auth.permissions


def _is_membership_invoice(invoice_id):
    return or_(
        invoice_id.in_(select(Membership.invoice_id).where(Membership.invoice_id.is_not(None))),
        invoice_id.in_(select(MembershipPeriod.invoice_id).where(MembershipPeriod.invoice_id.is_not(None))),
    )


@router.get("/payments/verification-queue")
def list_payment_verification_queue(
    auth: AuthContext = Depends(require_any_permission("payments.verify", "finance.routine")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(PaymentTransaction).order_by(PaymentTransaction.created_at.desc())
    if not _finance_payment_review(auth):
        stmt = stmt.where(_is_membership_invoice(PaymentTransaction.invoice_id))
    txns = db.scalars(stmt).all()
    invoice_ids = {txn.invoice_id for txn in txns}
    inv_map = {i.invoice_id: i for i in db.scalars(select(Invoice).where(Invoice.invoice_id.in_(invoice_ids))).all()}
    count_by_inv: dict[uuid.UUID, int] = {}
    for t in txns:
        count_by_inv[t.invoice_id] = count_by_inv.get(t.invoice_id, 0) + 1

    return [
        {
            "payment_id": str(t.payment_id),
            "invoice_id": str(t.invoice_id),
            "invoice_number": inv_map[t.invoice_id].invoice_number if t.invoice_id in inv_map else None,
            "user_code": inv_map[t.invoice_id].user_code if t.invoice_id in inv_map else None,
            "person_email": inv_map[t.invoice_id].person_email if t.invoice_id in inv_map else None,
            "transaction_ref": t.transaction_ref,
            "method": t.method,
            "amount_minor": t.amount_minor,
            "currency": t.currency,
            "proof_ref": t.proof_ref,
            "status": t.status,
            "duplicate_warning": count_by_inv.get(t.invoice_id, 0) > 1,
            "verified_by_account_id": str(t.verified_by_account_id) if t.verified_by_account_id else None,
            "settled_at": t.settled_at.isoformat() if t.settled_at else None,
            "created_at": t.created_at.isoformat(),
        }
        for t in txns
    ]


@router.post("/payments/{payment_id}/verify")
def verify_offline_payment(
    payment_id: str,
    payload: PaymentVerifyDecisionRequest | None = Body(default=None),
    auth: AuthContext = Depends(require_any_permission("payments.verify", "finance.routine")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        pid = uuid.UUID(payment_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Payment not found.") from exc
    stmt = select(PaymentTransaction).where(PaymentTransaction.payment_id == pid)
    if not _finance_payment_review(auth):
        stmt = stmt.where(_is_membership_invoice(PaymentTransaction.invoice_id))
    txn = db.scalar(stmt)
    if txn is None:
        raise HTTPException(status_code=404, detail="Payment not found.")

    decision = payload.decision if payload else "VERIFY"
    remarks = payload.remarks.strip() if payload and payload.remarks else ""

    if decision == "VERIFY" and txn.status == "SUCCEEDED":
        return {"payment_id": str(txn.payment_id), "status": txn.status, "deduplicated": True}

    inv = db.get(Invoice, txn.invoice_id)
    assert inv is not None
    payer_acc = (
        db.scalar(select(Account).where(Account.user_code == inv.user_code))
        if inv.user_code
        else None
    )

    if decision == "REJECT":
        txn.status = "FAILED"
        txn.verified_by_account_id = auth.account.account_id
        send_portal_notification(
            db,
            account_id=payer_acc.account_id if payer_acc else None,
            title="Payment Verification Rejected",
            body=f"Payment {txn.transaction_ref} for {inv.invoice_number} was rejected. {remarks}".strip(),
            category="PAYMENT",
        )
        record_audit(
            db,
            actor_account_id=auth.account.account_id,
            action="OFFLINE_PAYMENT_REJECTED",
            entity_type="PAYMENT_TRANSACTION",
            entity_id=str(txn.payment_id),
            details={"transaction_ref": txn.transaction_ref, "remarks": remarks},
        )
        db.commit()
        return {"payment_id": str(txn.payment_id), "status": txn.status, "invoice_status": inv.status}

    if decision == "REQUEST_INFO":
        txn.status = "INFO_REQUIRED"
        send_portal_notification(
            db,
            account_id=payer_acc.account_id if payer_acc else None,
            title="Additional Payment Information Required",
            body=f"Please provide clarification for payment {txn.transaction_ref}: {remarks}".strip(),
            category="PAYMENT",
        )
        record_audit(
            db,
            actor_account_id=auth.account.account_id,
            action="OFFLINE_PAYMENT_INFO_REQUESTED",
            entity_type="PAYMENT_TRANSACTION",
            entity_id=str(txn.payment_id),
            details={"transaction_ref": txn.transaction_ref, "remarks": remarks},
        )
        db.commit()
        return {"payment_id": str(txn.payment_id), "status": txn.status, "invoice_status": inv.status}

    if decision == "ESCALATE":
        txn.status = "ESCALATED"
        create_routed_task(
            db,
            task_type="FINANCIAL_DISCREPANCY",
            object_id=str(txn.payment_id),
            title=f"Financial Discrepancy · {inv.invoice_number}",
            description=remarks or f"Escalated payment {txn.transaction_ref} for Admin 3 / Super Admin review.",
            actor_account_id=auth.account.account_id,
        )
        record_audit(
            db,
            actor_account_id=auth.account.account_id,
            action="OFFLINE_PAYMENT_ESCALATED",
            entity_type="PAYMENT_TRANSACTION",
            entity_id=str(txn.payment_id),
            details={"transaction_ref": txn.transaction_ref, "remarks": remarks},
        )
        db.commit()
        return {"payment_id": str(txn.payment_id), "status": txn.status, "invoice_status": inv.status}

    txn.status = "SUCCEEDED"
    txn.verified_by_account_id = auth.account.account_id
    txn.settled_at = utcnow()
    if txn.amount_minor >= inv.amount_minor:
        inv.status = "PAID"
        inv.payment_ref = txn.transaction_ref
        inv.paid_at = txn.settled_at
        sync_membership_for_paid_invoice(
            db, invoice=inv, actor_account_id=auth.account.account_id
        )

    _post_balanced_journal(
        db,
        period_code=utcnow().strftime("%Y-%m"),
        debit_account="CASH_GATEWAY",
        credit_account="MEMBERSHIP_REVENUE",
        amount_minor=txn.amount_minor,
        description=f"Verified offline {txn.method} {txn.transaction_ref}",
        actor_account_id=auth.account.account_id,
        payment_id=txn.payment_id,
    )
    send_portal_notification(
        db,
        account_id=payer_acc.account_id if payer_acc else None,
        title="Payment Verified",
        body=f"Payment {txn.transaction_ref} for invoice {inv.invoice_number} has been verified.",
        category="PAYMENT",
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="OFFLINE_PAYMENT_VERIFIED",
        entity_type="PAYMENT_TRANSACTION",
        entity_id=str(txn.payment_id),
        details={"transaction_ref": txn.transaction_ref, "remarks": remarks},
    )
    db.commit()
    return {"payment_id": str(txn.payment_id), "status": txn.status, "invoice_status": inv.status}


# ---------- Refunds, Ledger, Expenses & Period Close (FR-FIN) ----------


@router.get("/refunds")
def list_refunds(
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(RefundRequest).order_by(RefundRequest.created_at.desc())
    if auth.role_code in ("STUDENT", "COACH"):
        stmt = stmt.where(RefundRequest.requested_by_user_code == auth.account.user_code)
    rows = db.scalars(stmt).all()
    return [
        {
            "refund_id": str(r.refund_id),
            "payment_id": str(r.payment_id),
            "invoice_id": str(r.invoice_id),
            "requested_by_user_code": r.requested_by_user_code,
            "amount_minor": r.amount_minor,
            "reason": r.reason,
            "status": r.status,
            "version": r.version,
        }
        for r in rows
    ]


@router.post("/refunds", status_code=status.HTTP_201_CREATED)
def request_refund(
    payload: RefundCreateRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        pid = uuid.UUID(payload.payment_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Payment not found.") from exc
    txn = db.get(PaymentTransaction, pid)
    if txn is None or txn.status != "SUCCEEDED":
        raise HTTPException(status_code=409, detail="Refunds apply only to succeeded payments.")
    inv = db.get(Invoice, txn.invoice_id)
    if inv is None:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    _assert_invoice_access(db, auth, inv)

    existing_refunded = (
        db.scalar(
            select(func.coalesce(func.sum(RefundRequest.amount_minor), 0)).where(
                RefundRequest.payment_id == txn.payment_id,
                RefundRequest.status.in_(["APPROVED", "SUCCEEDED"]),
            )
        )
        or 0
    )
    if existing_refunded + payload.amount_minor > txn.amount_minor:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "REFUND_EXCEEDS_PAYMENT",
                "message": "Requested refund exceeds remaining captured payment balance.",
            },
        )

    ref = RefundRequest(
        payment_id=txn.payment_id,
        invoice_id=txn.invoice_id,
        requested_by_user_code=auth.account.user_code,
        amount_minor=payload.amount_minor,
        reason=payload.reason.strip(),
        status="REQUESTED",
        version=1,
    )
    db.add(ref)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="REFUND_REQUESTED",
        entity_type="REFUND_REQUEST",
        entity_id=str(ref.refund_id),
        details={"amount_minor": ref.amount_minor},
    )
    db.commit()
    return {"refund_id": str(ref.refund_id), "status": ref.status, "version": ref.version}


@router.post("/refunds/{refund_id}/decision")
def decide_refund(
    refund_id: str,
    payload: RefundDecisionRequest,
    auth: AuthContext = Depends(require_permission("finance.routine")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(refund_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Refund request not found.") from exc
    ref = db.get(RefundRequest, rid)
    if ref is None:
        raise HTTPException(status_code=404, detail="Refund request not found.")
    if ref.version != payload.expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "STALE_REFUND_VERSION", "message": "Refund modified concurrently."},
        )
    if ref.status in ("APPROVED", "SUCCEEDED", "REJECTED"):
        raise HTTPException(status_code=409, detail=f"Refund already {ref.status}.")

    if payload.decision == "APPROVED":
        txn_stmt = select(PaymentTransaction).where(PaymentTransaction.payment_id == ref.payment_id)
        if db.bind and db.bind.dialect.name != "sqlite":
            txn_stmt = txn_stmt.with_for_update()
        txn = db.scalar(txn_stmt)
        assert txn is not None
        prior_sum = (
            db.scalar(
                select(func.coalesce(func.sum(RefundRequest.amount_minor), 0)).where(
                    RefundRequest.payment_id == txn.payment_id,
                    RefundRequest.status.in_(["APPROVED", "SUCCEEDED"]),
                )
            )
            or 0
        )
        if prior_sum + ref.amount_minor > txn.amount_minor:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "REFUND_EXCEEDS_PAYMENT",
                    "message": "Cumulative refunds cannot exceed captured payment amount.",
                },
            )
        ref.status = "APPROVED"
        ref.approved_by_account_id = auth.account.account_id
    else:
        ref.status = "REJECTED"
        ref.approved_by_account_id = auth.account.account_id
        ref.processed_at = utcnow()

    ref.version += 1
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="REFUND_DECIDED",
        entity_type="REFUND_REQUEST",
        entity_id=str(ref.refund_id),
        details={"status": ref.status, "amount_minor": ref.amount_minor},
    )
    db.commit()
    return {"refund_id": str(ref.refund_id), "status": ref.status, "version": ref.version}


@router.post("/refunds/{refund_id}/execute")
def execute_refund_settlement(
    refund_id: str,
    payload: RefundExecuteRequest,
    auth: AuthContext = Depends(require_permission("finance.routine")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(refund_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Refund request not found.") from exc
    ref = db.get(RefundRequest, rid)
    if ref is None:
        raise HTTPException(status_code=404, detail="Refund request not found.")
    if ref.version != payload.expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "STALE_REFUND_VERSION", "message": "Refund modified concurrently."},
        )
    if ref.status != "APPROVED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "REFUND_NOT_APPROVED",
                "message": f"Refund must be APPROVED before settlement execution (current: {ref.status}).",
            },
        )

    settlement_ref = payload.settlement_ref.strip()
    ref.status = "SUCCEEDED"
    ref.processed_at = utcnow()
    ref.version += 1
    _post_balanced_journal(
        db,
        period_code=utcnow().strftime("%Y-%m"),
        debit_account="REFUND_LIABILITY",
        credit_account="CASH_GATEWAY",
        amount_minor=ref.amount_minor,
        description=f"Settled refund {ref.refund_id} ({settlement_ref})",
        actor_account_id=auth.account.account_id,
        payment_id=ref.payment_id,
        refund_id=ref.refund_id,
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="REFUND_EXECUTED",
        entity_type="REFUND_REQUEST",
        entity_id=str(ref.refund_id),
        details={
            "status": ref.status,
            "amount_minor": ref.amount_minor,
            "settlement_ref": settlement_ref,
        },
    )
    db.commit()
    return {
        "refund_id": str(ref.refund_id),
        "status": ref.status,
        "version": ref.version,
        "settlement_ref": settlement_ref,
    }


@router.post("/finance/periods", status_code=status.HTTP_201_CREATED)
def create_financial_period(
    payload: PeriodCreateRequest,
    auth: AuthContext = Depends(require_permission("finance.routine")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    code = payload.period_code.strip()
    if db.scalar(select(FinancialPeriod).where(FinancialPeriod.period_code == code)):
        raise HTTPException(status_code=409, detail="Financial period already exists.")
    fp = FinancialPeriod(
        period_code=code, starts_on=payload.starts_on, ends_on=payload.ends_on, status="OPEN"
    )
    db.add(fp)
    db.commit()
    return {"period_code": fp.period_code, "status": fp.status}


@router.post("/finance/periods/{period_code}/close")
def close_financial_period(
    period_code: str,
    auth: AuthContext = Depends(require_permission("finance.routine")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    fp = db.scalar(select(FinancialPeriod).where(FinancialPeriod.period_code == period_code.strip()))
    if fp is None:
        fp = FinancialPeriod(
            period_code=period_code.strip(),
            starts_on=date.today().replace(day=1),
            ends_on=date.today(),
            status="CLOSED",
            closed_by_account_id=auth.account.account_id,
            closed_at=utcnow(),
        )
        db.add(fp)
    else:
        fp.status = "CLOSED"
        fp.closed_by_account_id = auth.account.account_id
        fp.closed_at = utcnow()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="FINANCIAL_PERIOD_CLOSED",
        entity_type="FINANCIAL_PERIOD",
        entity_id=fp.period_code,
    )
    db.commit()
    return {"period_code": fp.period_code, "status": fp.status}


@router.post("/finance/periods/{period_code}/reopen")
def reopen_financial_period(
    period_code: str,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    fp = db.scalar(select(FinancialPeriod).where(FinancialPeriod.period_code == period_code.strip()))
    if fp is None:
        raise HTTPException(status_code=404, detail="Financial period not found.")
    fp.status = "OPEN"
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="FINANCIAL_PERIOD_REOPENED",
        entity_type="FINANCIAL_PERIOD",
        entity_id=fp.period_code,
    )
    db.commit()
    return {"period_code": fp.period_code, "status": fp.status}


@router.post("/expenses", status_code=status.HTTP_201_CREATED)
def record_expense(
    payload: ExpenseCreateRequest,
    auth: AuthContext = Depends(require_permission("finance.routine")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    _assert_period_open(db, payload.period_code.strip())
    aid = uuid.UUID(payload.academy_id) if payload.academy_id else None
    exp = ExpenseRecord(
        academy_id=aid,
        period_code=payload.period_code.strip(),
        category=payload.category,
        payee_user_code=payload.payee_user_code.strip() if payload.payee_user_code else None,
        amount_minor=payload.amount_minor,
        description=payload.description.strip(),
        evidence_ref=payload.evidence_ref.strip() if payload.evidence_ref else None,
        status="APPROVED",
        approved_by_account_id=auth.account.account_id,
    )
    db.add(exp)
    db.flush()
    _post_balanced_journal(
        db,
        period_code=exp.period_code,
        debit_account="EXPENSE_PAYABLE",
        credit_account="CASH_GATEWAY",
        amount_minor=exp.amount_minor,
        description=f"Expense ({exp.category}): {exp.description}",
        actor_account_id=auth.account.account_id,
        academy_id=aid,
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EXPENSE_RECORDED",
        entity_type="EXPENSE",
        entity_id=str(exp.expense_id),
        details={"category": exp.category, "amount_minor": exp.amount_minor},
    )
    db.commit()
    return {"expense_id": str(exp.expense_id), "status": exp.status}


@router.get("/finance/reconciliation")
def get_finance_reconciliation(
    _auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    debits = (
        db.scalar(
            select(func.coalesce(func.sum(LedgerEntry.amount_minor), 0)).where(
                LedgerEntry.entry_type == "DEBIT"
            )
        )
        or 0
    )
    credits = (
        db.scalar(
            select(func.coalesce(func.sum(LedgerEntry.amount_minor), 0)).where(
                LedgerEntry.entry_type == "CREDIT"
            )
        )
        or 0
    )
    payments_succeeded = (
        db.scalar(
            select(func.coalesce(func.sum(PaymentTransaction.amount_minor), 0)).where(
                PaymentTransaction.status == "SUCCEEDED"
            )
        )
        or 0
    )
    refunds_succeeded = (
        db.scalar(
            select(func.coalesce(func.sum(RefundRequest.amount_minor), 0)).where(
                RefundRequest.status == "SUCCEEDED"
            )
        )
        or 0
    )
    expenses_total = (
        db.scalar(select(func.coalesce(func.sum(ExpenseRecord.amount_minor), 0))) or 0
    )
    return {
        "ledger_debits_minor": int(debits),
        "ledger_credits_minor": int(credits),
        "ledger_balanced": int(debits) == int(credits),
        "payments_succeeded_minor": int(payments_succeeded),
        "refunds_succeeded_minor": int(refunds_succeeded),
        "expenses_total_minor": int(expenses_total),
        "net_cash_minor": int(payments_succeeded) - int(refunds_succeeded) - int(expenses_total),
    }


@router.get("/coach/earnings")
def get_coach_own_earnings(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(ExpenseRecord)
        .where(ExpenseRecord.payee_user_code == auth.account.user_code)
        .order_by(ExpenseRecord.created_at.desc())
    ).all()
    return [
        {
            "expense_id": str(e.expense_id),
            "category": e.category,
            "period_code": e.period_code,
            "amount_minor": e.amount_minor,
            "description": e.description,
            "status": e.status,
        }
        for e in rows
    ]


# ---------- Sponsorship CRM, Exclusivity, Contracts & Deliverables (FR-SPN) ----------


@router.post("/public/sponsor-enquiries", status_code=status.HTTP_201_CREATED)
def submit_sponsor_enquiry(
    payload: PublicSponsorEnquiryRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    sp = Sponsor(
        organization_name=payload.organization_name.strip(),
        industry=payload.industry.strip().upper(),
        contact_name=payload.contact_name.strip(),
        contact_email=payload.contact_email.strip().lower(),
        contact_phone=payload.contact_phone.strip() if payload.contact_phone else None,
        status="LEAD",
    )
    db.add(sp)
    db.flush()
    record_audit(
        db,
        actor_account_id=None,
        action="SPONSOR_ENQUIRY_SUBMITTED",
        entity_type="SPONSOR",
        entity_id=str(sp.sponsor_id),
        details={"organization_name": sp.organization_name, "industry": sp.industry},
    )
    db.commit()
    return {"sponsor_id": str(sp.sponsor_id), "status": sp.status}


@router.get("/sponsors")
def list_sponsors(
    _auth: AuthContext = Depends(require_any_permission("sponsors.manage", "sponsors.proposals.manage")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(Sponsor).order_by(Sponsor.created_at.desc())).all()
    return [
        {
            "sponsor_id": str(s.sponsor_id),
            "organization_name": s.organization_name,
            "industry": s.industry,
            "contact_name": s.contact_name,
            "contact_email": s.contact_email,
            "status": s.status,
        }
        for s in rows
    ]


@router.post("/sponsor-packages", status_code=status.HTTP_201_CREATED)
def create_sponsor_package(
    payload: SponsorPackageCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    code = payload.package_code.strip().upper()
    if db.scalar(select(SponsorPackage).where(SponsorPackage.package_code == code)):
        raise HTTPException(status_code=409, detail="Package code already exists.")
    pkg = SponsorPackage(
        package_code=code,
        name=payload.name.strip(),
        tier=payload.tier,
        contribution_type=payload.contribution_type,
        amount_minor=payload.amount_minor,
        benefits=payload.benefits,
        is_active=True,
    )
    db.add(pkg)
    db.commit()
    return {"package_id": str(pkg.package_id), "package_code": pkg.package_code}


@router.get("/sponsor-packages")
def list_sponsor_packages(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(SponsorPackage).where(SponsorPackage.is_active.is_(True))
    ).all()
    return [
        {
            "package_id": str(p.package_id),
            "package_code": p.package_code,
            "name": p.name,
            "tier": p.tier,
            "contribution_type": p.contribution_type,
            "amount_minor": p.amount_minor,
            "benefits": p.benefits,
        }
        for p in rows
    ]


@router.post("/sponsor-contracts", status_code=status.HTTP_201_CREATED)
def create_sponsor_contract(
    payload: SponsorContractCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        sid = uuid.UUID(payload.sponsor_id)
        pid = uuid.UUID(payload.package_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Sponsor or package not found.") from exc
    sponsor = db.get(Sponsor, sid)
    pkg = db.get(SponsorPackage, pid)
    if sponsor is None or pkg is None:
        raise HTTPException(status_code=404, detail="Sponsor or package not found.")
    if payload.ends_on <= payload.starts_on:
        raise HTTPException(status_code=422, detail="ends_on must be after starts_on.")

    # Exclusivity overlap guard (FR-SPN-03)
    if payload.exclusive:
        conflict = db.scalar(
            select(SponsorContract).where(
                SponsorContract.industry == sponsor.industry,
                SponsorContract.scope_type == payload.scope_type,
                SponsorContract.scope_ref == payload.scope_ref.strip(),
                SponsorContract.exclusive.is_(True),
                SponsorContract.status.in_(["REVIEW", "ACTIVE"]),
                SponsorContract.starts_on <= payload.ends_on,
                SponsorContract.ends_on >= payload.starts_on,
            )
        )
        if conflict is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "EXCLUSIVE_CONFLICT",
                    "message": f"An exclusive {sponsor.industry} contract already covers {payload.scope_type}:{payload.scope_ref}.",
                },
            )

    code = f"SPN-CTR-{secrets.randbelow(900000) + 100000}"
    ctr = SponsorContract(
        contract_code=code,
        sponsor_id=sponsor.sponsor_id,
        package_id=pkg.package_id,
        scope_type=payload.scope_type,
        scope_ref=payload.scope_ref.strip(),
        industry=sponsor.industry,
        exclusive=payload.exclusive,
        amount_minor=payload.amount_minor,
        starts_on=payload.starts_on,
        ends_on=payload.ends_on,
        status="REVIEW",
    )
    db.add(ctr)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SPONSOR_CONTRACT_DRAFTED",
        entity_type="SPONSOR_CONTRACT",
        entity_id=str(ctr.contract_id),
        details={"contract_code": code, "exclusive": ctr.exclusive},
    )
    db.commit()
    return {"contract_id": str(ctr.contract_id), "contract_code": ctr.contract_code, "status": ctr.status}


@router.get("/sponsor-contracts")
def list_sponsor_contracts(
    _auth: AuthContext = Depends(require_any_permission("sponsors.manage", "sponsors.proposals.manage")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(SponsorContract).order_by(SponsorContract.created_at.desc())).all()
    sponsors = {s.sponsor_id: s.organization_name for s in db.scalars(select(Sponsor)).all()}
    return [
        {
            "contract_id": str(c.contract_id),
            "contract_code": c.contract_code,
            "sponsor_name": sponsors.get(c.sponsor_id),
            "scope_type": c.scope_type,
            "scope_ref": c.scope_ref,
            "industry": c.industry,
            "exclusive": c.exclusive,
            "amount_minor": c.amount_minor,
            "starts_on": c.starts_on.isoformat(),
            "ends_on": c.ends_on.isoformat(),
            "status": c.status,
            "version": c.version,
        }
        for c in rows
    ]


@router.post("/sponsor-contracts/{contract_id}/approve")
def approve_sponsor_contract(
    contract_id: str,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        cid = uuid.UUID(contract_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Contract not found.") from exc
    ctr = db.get(SponsorContract, cid)
    if ctr is None:
        raise HTTPException(status_code=404, detail="Contract not found.")

    ctr.status = "ACTIVE"
    ctr.approved_by_account_id = auth.account.account_id
    sponsor = db.get(Sponsor, ctr.sponsor_id)
    if sponsor:
        sponsor.status = "ACTIVE"

    if ctr.amount_minor > 0:
        _post_balanced_journal(
            db,
            period_code=utcnow().strftime("%Y-%m"),
            debit_account="CASH_GATEWAY",
            credit_account="SPONSOR_REVENUE",
            amount_minor=ctr.amount_minor,
            description=f"Approved sponsor contract {ctr.contract_code}",
            actor_account_id=auth.account.account_id,
        )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SPONSOR_CONTRACT_APPROVED",
        entity_type="SPONSOR_CONTRACT",
        entity_id=str(ctr.contract_id),
        details={"contract_code": ctr.contract_code},
    )
    db.commit()
    return {"contract_id": str(ctr.contract_id), "status": ctr.status}


@router.post("/sponsor-contracts/{contract_id}/deliverables", status_code=status.HTTP_201_CREATED)
def add_sponsor_deliverable(
    contract_id: str,
    payload: DeliverableCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        cid = uuid.UUID(contract_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Contract not found.") from exc
    if db.get(SponsorContract, cid) is None:
        raise HTTPException(status_code=404, detail="Contract not found.")

    dlv = SponsorDeliverable(
        contract_id=cid,
        placement=payload.placement,
        title=payload.title.strip(),
        evidence_ref=payload.evidence_ref.strip() if payload.evidence_ref else None,
        status="ACTIVE",
    )
    db.add(dlv)
    db.commit()
    return {"deliverable_id": str(dlv.deliverable_id), "status": dlv.status}


@router.get("/public/sponsors")
def public_list_active_sponsors(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    today = date.today()
    contracts = db.scalars(
        select(SponsorContract).where(
            SponsorContract.status == "ACTIVE",
            SponsorContract.starts_on <= today,
            SponsorContract.ends_on >= today,
        )
    ).all()
    sponsors = {s.sponsor_id: s for s in db.scalars(select(Sponsor)).all()}
    deliverables = db.scalars(
        select(SponsorDeliverable).where(SponsorDeliverable.status == "ACTIVE")
    ).all()
    dlv_by_contract: dict[uuid.UUID, list[SponsorDeliverable]] = {}
    for d in deliverables:
        dlv_by_contract.setdefault(d.contract_id, []).append(d)

    return [
        {
            "contract_code": c.contract_code,
            "organization_name": sponsors[c.sponsor_id].organization_name if c.sponsor_id in sponsors else "Sponsor",
            "industry": c.industry,
            "scope_type": c.scope_type,
            "scope_ref": c.scope_ref,
            "targeted_ads_to_minors": False,
            "placements": [
                {
                    "placement": d.placement,
                    "title": d.title,
                    "impressions": d.impressions,
                    "clicks": d.clicks,
                }
                for d in dlv_by_contract.get(c.contract_id, [])
            ],
        }
        for c in contracts
    ]
