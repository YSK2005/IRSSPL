from __future__ import annotations

import secrets
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import generate_opaque_token, hash_token, utcnow
from app.models.admin_ops import Invoice
from app.models.iam import Account, Person
from app.models.org_mem import (
    AcademyTransfer,
    AthleteAcademyProfile,
    DigitalCard,
    MembershipPeriod,
)
from app.models.registration import PublicVerifyToken, RegistrationApplication
from app.models.student_portal import Membership
from app.models.superadmin import Academy, MasterSetting
from app.services.card_export_service import (
    STALE_REVOCATION_WARNING,
    sign_card_payload,
)
from app.services.iam_service import record_audit
from app.services.notification_service import send_portal_notification
from app.services.task_routing_service import create_routed_task


def _get_validity_days(db: Session, member_type: str) -> int:
    setting = db.get(MasterSetting, "membership_validity_days")
    if setting and isinstance(setting.setting_value, dict):
        key = "coach_days" if member_type == "COACH" else "student_days"
        val = setting.setting_value.get(key)
        if isinstance(val, int) and 30 <= val <= 1825:
            return val
    return 365


def _generate_card_number(db: Session) -> str:
    for _ in range(20):
        candidate = f"IRSSPL-CARD-{secrets.randbelow(900000) + 100000}"
        if db.scalar(select(DigitalCard).where(DigitalCard.card_number == candidate)) is None:
            if db.scalar(select(Membership).where(Membership.card_number == candidate)) is None:
                return candidate
    raise RuntimeError("Failed to allocate unique card number.")


def _upsert_public_verify_token(
    db: Session,
    *,
    verify_token: str,
    person_id: uuid.UUID,
    user_code: str,
    member_type: str,
    academy_name: str | None,
    skate_type: str | None,
    membership_status: str,
    valid_until: date | None,
    revoked_at: datetime | None,
) -> None:
    token_h = hash_token(verify_token)
    pvt = db.scalar(select(PublicVerifyToken).where(PublicVerifyToken.token_hash == token_h))
    if pvt is None:
        pvt = PublicVerifyToken(
            token_hash=token_h,
            person_id=person_id,
            user_code=user_code,
            member_type=member_type,
            academy_name=academy_name,
            skate_type=skate_type,
            membership_status=membership_status,
            valid_until=valid_until,
            revoked_at=revoked_at,
        )
        db.add(pvt)
    else:
        pvt.academy_name = academy_name
        pvt.skate_type = skate_type
        pvt.membership_status = membership_status
        pvt.valid_until = valid_until
        pvt.revoked_at = revoked_at


def _issue_or_refresh_digital_card(
    db: Session,
    *,
    membership: Membership,
    physical_card_requested: bool = False,
) -> DigitalCard:
    now = utcnow()
    if not membership.card_number:
        membership.card_number = _generate_card_number(db)
    if not membership.verify_token:
        membership.verify_token = generate_opaque_token(24)

    valid_until_date = membership.valid_until or (date.today() + timedelta(days=365))
    expires_at_dt = datetime.combine(
        valid_until_date, datetime.max.time().replace(microsecond=0), tzinfo=timezone.utc
    )

    qr_claims = {
        "card_number": membership.card_number,
        "user_code": membership.user_code,
        "member_type": membership.member_type,
        "academy_name": membership.academy_name,
        "skate_type": membership.skate_type,
        "valid_until": valid_until_date.isoformat(),
        "verify_token": membership.verify_token,
        "issued_at": now.isoformat(),
    }
    encoded_payload, signature = sign_card_payload(qr_claims)

    card = db.scalar(
        select(DigitalCard).where(DigitalCard.membership_id == membership.membership_id)
    )
    if card is None:
        card = DigitalCard(
            membership_id=membership.membership_id,
            user_code=membership.user_code,
            card_number=membership.card_number,
            signed_qr_payload=encoded_payload,
            qr_signature=signature,
            verify_token=membership.verify_token,
            physical_card_requested=physical_card_requested,
            issued_at=now,
            expires_at=expires_at_dt,
            revoked_at=None,
            revocation_reason=None,
            last_synced_at=now,
        )
        db.add(card)
    else:
        card.card_number = membership.card_number
        card.signed_qr_payload = encoded_payload
        card.qr_signature = signature
        card.verify_token = membership.verify_token
        if physical_card_requested:
            card.physical_card_requested = True
        card.issued_at = now
        card.expires_at = expires_at_dt
        card.revoked_at = None
        card.revocation_reason = None
        card.last_synced_at = now

    _upsert_public_verify_token(
        db,
        verify_token=membership.verify_token,
        person_id=membership.person_id,
        user_code=membership.user_code,
        member_type=membership.member_type,
        academy_name=membership.academy_name,
        skate_type=membership.skate_type,
        membership_status=membership.status,
        valid_until=valid_until_date,
        revoked_at=None,
    )
    return card


def activate_membership(
    db: Session,
    *,
    membership: Membership,
    actor_account_id: uuid.UUID,
    period: MembershipPeriod | None = None,
) -> tuple[Membership, DigitalCard]:
    """Activate membership ONLY when linked invoice is verified PAID (FR-MEM-03)."""
    inv_id = period.invoice_id if period and period.invoice_id else membership.invoice_id
    if inv_id is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "PAYMENT_REQUIRED",
                "message": "Membership cannot be activated without an issued and paid invoice.",
            },
        )
    inv = db.get(Invoice, inv_id)
    if inv is None or inv.status != "PAID":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "PAYMENT_REQUIRED",
                "message": "Membership cannot be activated until full required payment is verified.",
            },
        )

    today = date.today()
    days = _get_validity_days(db, membership.member_type)

    if period is not None and membership.status == "ACTIVE" and membership.valid_until and membership.valid_until >= today:
        new_from = membership.valid_from or today
        new_until = membership.valid_until + timedelta(days=days)
    else:
        new_from = today
        new_until = today + timedelta(days=days)

    membership.status = "ACTIVE"
    membership.valid_from = new_from
    membership.valid_until = new_until
    membership.invoice_id = inv.invoice_id

    if period is None:
        period = db.scalar(
            select(MembershipPeriod)
            .where(MembershipPeriod.invoice_id == inv.invoice_id)
            .order_by(MembershipPeriod.created_at.desc())
        )
    if period is not None:
        period.status = "ACTIVE"
        period.valid_from = new_from
        period.valid_until = new_until

    card = _issue_or_refresh_digital_card(db, membership=membership)

    member_acc = db.scalar(select(Account).where(Account.user_code == membership.user_code))
    if member_acc is not None:
        if member_acc.status == "ACTIVE_LIMITED":
            member_acc.status = "ACTIVE"
        send_portal_notification(
            db,
            account_id=member_acc.account_id,
            title="Membership Activated & Digital ID Ready",
            body=(
                f"Your {membership.member_type} membership ({card.card_number}) is active from "
                f"{new_from.isoformat()} to {new_until.isoformat()}."
            ),
            category="MEMBERSHIP",
        )
        create_routed_task(
            db,
            task_type="ACADEMY_COACH_ASSIGNMENT",
            object_id=membership.user_code,
            title=f"Assign Academy, Batch & Coach · {membership.user_code}",
            description=f"Membership activated for {membership.user_code}; assign academy, batch & coach.",
            actor_account_id=actor_account_id,
        )

    record_audit(
        db,
        actor_account_id=actor_account_id,
        action="MEMBERSHIP_ACTIVATED",
        entity_type="MEMBERSHIP",
        entity_id=str(membership.membership_id),
        details={
            "user_code": membership.user_code,
            "invoice_number": inv.invoice_number,
            "card_number": card.card_number,
            "valid_until": new_until.isoformat(),
        },
    )
    return membership, card


def sync_membership_for_paid_invoice(
    db: Session,
    *,
    invoice: Invoice,
    actor_account_id: uuid.UUID,
) -> Membership | None:
    """Called when an invoice is verified PAID; activates linked pending membership/renewal."""
    if invoice.status != "PAID":
        return None

    period = db.scalar(
        select(MembershipPeriod).where(MembershipPeriod.invoice_id == invoice.invoice_id)
    )
    membership: Membership | None = None
    if period is not None:
        membership = db.get(Membership, period.membership_id)
    if membership is None:
        membership = db.scalar(
            select(Membership).where(Membership.invoice_id == invoice.invoice_id)
        )
    if membership is None and invoice.user_code:
        membership = db.scalar(
            select(Membership).where(Membership.user_code == invoice.user_code)
        )
        if membership is not None and membership.invoice_id is None:
            membership.invoice_id = invoice.invoice_id
    if membership is None:
        return None
    if period is not None and period.status == "ACTIVE":
        return membership
    if period is None and membership.status == "ACTIVE":
        return membership

    activated, _ = activate_membership(
        db, membership=membership, actor_account_id=actor_account_id, period=period
    )
    return activated


def revoke_credential(
    db: Session,
    *,
    membership: Membership,
    reason: str,
    actor_account_id: uuid.UUID,
) -> DigitalCard | None:
    now = utcnow()
    membership.status = "REVOKED"
    card = db.scalar(
        select(DigitalCard).where(DigitalCard.membership_id == membership.membership_id)
    )
    if card is not None:
        card.revoked_at = now
        card.revocation_reason = reason.strip()
        card.last_synced_at = now

    if membership.verify_token:
        _upsert_public_verify_token(
            db,
            verify_token=membership.verify_token,
            person_id=membership.person_id,
            user_code=membership.user_code,
            member_type=membership.member_type,
            academy_name=membership.academy_name,
            skate_type=membership.skate_type,
            membership_status="REVOKED",
            valid_until=membership.valid_until,
            revoked_at=now,
        )

    active_periods = db.scalars(
        select(MembershipPeriod).where(
            MembershipPeriod.membership_id == membership.membership_id,
            MembershipPeriod.status == "ACTIVE",
        )
    ).all()
    for p in active_periods:
        p.status = "REVOKED"

    record_audit(
        db,
        actor_account_id=actor_account_id,
        action="CREDENTIAL_REVOKED",
        entity_type="MEMBERSHIP",
        entity_id=str(membership.membership_id),
        details={"user_code": membership.user_code, "reason": reason.strip()},
    )
    return card


def apply_academy_transfer_if_ready(
    db: Session,
    *,
    transfer: AcademyTransfer,
    actor_account_id: uuid.UUID,
) -> None:
    """Apply transfer when both releasing and receiving checks pass, preserving User ID & history."""
    if transfer.releasing_check_status == "REJECTED" or transfer.receiving_check_status == "REJECTED":
        transfer.status = "REJECTED"
        return

    if transfer.releasing_check_status != "APPROVED" or transfer.receiving_check_status != "APPROVED":
        return

    to_academy = db.get(Academy, transfer.to_academy_id)
    if to_academy is None:
        raise HTTPException(status_code=404, detail="Destination academy not found.")

    if transfer.effective_date <= date.today():
        transfer.status = "EFFECTIVE"
    else:
        transfer.status = "APPROVED"

    account = db.scalar(select(Account).where(Account.user_code == transfer.athlete_user_code))
    if account is not None:
        profile = db.scalar(
            select(AthleteAcademyProfile).where(
                AthleteAcademyProfile.user_code == transfer.athlete_user_code
            )
        )
        if profile is None:
            profile = AthleteAcademyProfile(
                person_id=account.person_id,
                user_code=account.user_code,
                primary_academy_id=transfer.to_academy_id,
            )
            db.add(profile)
        else:
            profile.primary_academy_id = transfer.to_academy_id

    membership = db.scalar(
        select(Membership).where(Membership.user_code == transfer.athlete_user_code)
    )
    if membership is not None:
        membership.academy_name = to_academy.name
        if membership.status == "ACTIVE" and membership.verify_token:
            _issue_or_refresh_digital_card(db, membership=membership)

    record_audit(
        db,
        actor_account_id=actor_account_id,
        action="ACADEMY_TRANSFER_COMPLETED",
        entity_type="ACADEMY_TRANSFER",
        entity_id=str(transfer.transfer_id),
        details={
            "athlete_user_code": transfer.athlete_user_code,
            "to_academy_code": to_academy.code,
            "status": transfer.status,
        },
    )


def build_credential_payload(
    db: Session,
    *,
    membership: Membership,
    include_sensitive: bool = True,
) -> dict[str, Any]:
    person = db.get(Person, membership.person_id)
    card = db.scalar(
        select(DigitalCard).where(DigitalCard.membership_id == membership.membership_id)
    )
    reg = db.scalar(
        select(RegistrationApplication)
        .where(RegistrationApplication.person_id == membership.person_id)
        .order_by(RegistrationApplication.created_at.desc())
    )
    periods = db.scalars(
        select(MembershipPeriod)
        .where(MembershipPeriod.membership_id == membership.membership_id)
        .order_by(MembershipPeriod.created_at.desc())
    ).all()

    data: dict[str, Any] = {
        "membership_id": str(membership.membership_id),
        "card_id": str(card.card_id) if card else None,
        "user_code": membership.user_code,
        "full_name": person.full_name if person else membership.user_code,
        "member_type": membership.member_type,
        "status": membership.status,
        "card_number": card.card_number if card else membership.card_number,
        "academy_name": membership.academy_name,
        "skate_type": membership.skate_type,
        "valid_from": membership.valid_from.isoformat() if membership.valid_from else None,
        "valid_until": membership.valid_until.isoformat() if membership.valid_until else None,
        "invoice_id": str(membership.invoice_id) if membership.invoice_id else None,
        "verify_url": f"/public/verify/{membership.verify_token}" if membership.verify_token else None,
        "signed_qr_payload": card.signed_qr_payload if card else None,
        "qr_signature": card.qr_signature if card else None,
        "physical_card_requested": card.physical_card_requested if card else False,
        "issued_at": card.issued_at.isoformat() if card else None,
        "expires_at": card.expires_at.isoformat() if card else None,
        "revoked_at": card.revoked_at.isoformat() if card and card.revoked_at else None,
        "revocation_reason": card.revocation_reason if card else None,
        "last_synced_at": card.last_synced_at.isoformat() if card else utcnow().isoformat(),
        "stale_warning": STALE_REVOCATION_WARNING,
        "periods": [
            {
                "period_id": str(p.period_id),
                "invoice_id": str(p.invoice_id) if p.invoice_id else None,
                "fee_plan_code": p.fee_plan_code,
                "valid_from": p.valid_from.isoformat() if p.valid_from else None,
                "valid_until": p.valid_until.isoformat() if p.valid_until else None,
                "status": p.status,
            }
            for p in periods
        ],
    }
    if include_sensitive:
        data["dob"] = reg.dob.isoformat() if reg else None
        data["blood_group"] = reg.blood_group if reg else None
    return data

