from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timedelta
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, require_any_permission, require_permission, require_roles
from app.core.security import generate_opaque_token, hash_token, utcnow
from app.db.session import get_db
from app.models.admin_ops import Batch, Competition, CompetitionResult, Invoice
from app.models.iam import Account, AdminTask, OnboardingToken, Person, Role
from app.models.registration import (
    GuardianLink,
    RegistrationApplication,
    RegistrationQr,
    RegistrationStatusHistory,
)
from app.models.superadmin import Academy, FeePlan
from app.services.iam_service import (
    ensure_roles_and_permissions,
    generate_user_code,
    record_audit,
)
from app.services.org_mem_service import sync_membership_for_paid_invoice

router = APIRouter(prefix="/admin/ops", tags=["admin-ops"])


class VerifyRegistrationRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED", "CORRECTION_REQUIRED"]
    note: str = Field(min_length=3, max_length=500)


class UpdateGuardianLinkRequest(BaseModel):
    verification_status: Literal["VERIFIED", "REVOKED"]


class CreateBatchRequest(BaseModel):
    academy_id: str
    name: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=80)
    schedule_summary: str = Field(min_length=3, max_length=160)
    capacity: int = Field(default=30, ge=1, le=500)
    coach_user_code: str | None = Field(default=None, max_length=32)


class AssignBatchCoachRequest(BaseModel):
    coach_user_code: str = Field(min_length=4, max_length=32)


class CreateCompetitionRequest(BaseModel):
    event_code: str = Field(min_length=3, max_length=64)
    title: str = Field(min_length=3, max_length=200)
    venue: str = Field(min_length=3, max_length=200)
    event_tier: Literal["ORDINARY", "MAJOR"] = "ORDINARY"
    starts_at: datetime
    ends_at: datetime
    rule_version_code: str | None = Field(default=None, max_length=32)


class CreateResultRequest(BaseModel):
    event_id: str
    athlete_code: str = Field(min_length=3, max_length=32)
    athlete_name: str = Field(min_length=2, max_length=160)
    category: str = Field(min_length=2, max_length=80)
    position: int = Field(ge=1, le=500)
    official_time_ms: int = Field(ge=100, le=3_600_000)
    points: int = Field(default=0, ge=0, le=1000)


class CreateInvoiceRequest(BaseModel):
    person_email: str = Field(min_length=5, max_length=255)
    user_code: str | None = Field(default=None, max_length=32)
    description: str = Field(min_length=3, max_length=240)
    amount_minor: int | None = Field(default=None, ge=100, le=100_000_000)
    fee_plan_id: str | None = None
    discount_minor: int = Field(default=0, ge=0, le=100_000_000)
    currency: str = Field(default="INR", min_length=3, max_length=8)


class MarkInvoicePaidRequest(BaseModel):
    payment_ref: str = Field(min_length=3, max_length=120)


@router.get("/overview")
def get_admin_overview(
    _auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    return {
        "pending_registrations": db.scalar(
            select(func.count(RegistrationApplication.application_id)).where(
                RegistrationApplication.status.in_(["SUBMITTED", "UNDER_VERIFICATION"])
            )
        )
        or 0,
        "guardian_links": db.scalar(select(func.count(GuardianLink.link_id))) or 0,
        "active_batches": db.scalar(
            select(func.count(Batch.batch_id)).where(Batch.status == "ACTIVE")
        )
        or 0,
        "competitions": db.scalar(select(func.count(Competition.event_id))) or 0,
        "pending_invoices": db.scalar(
            select(func.count(Invoice.invoice_id)).where(Invoice.status == "PENDING")
        )
        or 0,
        "open_tasks": db.scalar(
            select(func.count(AdminTask.task_id)).where(
                AdminTask.status.in_(["OPEN", "CLAIMED"])
            )
        )
        or 0,
    }


@router.get("/registrations")
def list_registrations(
    _auth: AuthContext = Depends(require_permission("registration.review")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(RegistrationApplication).order_by(RegistrationApplication.created_at.desc())
    ).all()
    return [
        {
            "application_id": str(r.application_id),
            "application_type": r.application_type,
            "status": r.status,
            "full_name": r.full_name,
            "google_email": r.google_email,
            "mobile": r.mobile,
            "academy_preference": r.academy_preference,
            "skate_type": r.skate_type,
            "duplicate_flag": r.duplicate_flag,
            "guardian_consent_verified": r.guardian_consent_verified,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/registrations/{application_id}/verify")
def verify_registration(
    application_id: str,
    payload: VerifyRegistrationRequest,
    auth: AuthContext = Depends(require_permission("registration.review")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        aid = uuid.UUID(application_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Application not found.") from exc

    app_record = db.get(RegistrationApplication, aid)
    if app_record is None:
        raise HTTPException(status_code=404, detail="Application not found.")

    prev_status = app_record.status
    app_record.status = payload.decision
    app_record.reviewer_notes = payload.note.strip()

    db.add(
        RegistrationStatusHistory(
            application_id=app_record.application_id,
            from_status=prev_status,
            to_status=payload.decision,
            changed_by=auth.account.user_code,
            note=payload.note.strip(),
        )
    )

    issued_user_code: str | None = None
    setup_token: str | None = None

    if payload.decision == "APPROVED":
        ensure_roles_and_permissions(db)
        role_code = "STUDENT" if app_record.application_type == "STUDENT" else "COACH"
        role = db.scalar(select(Role).where(Role.role_code == role_code))
        assert role is not None

        if app_record.person_id is None:
            person = Person(
                full_name=app_record.full_name,
                email=app_record.google_email,
                mobile=app_record.mobile,
            )
            db.add(person)
            db.flush()
            app_record.person_id = person.person_id

        existing_account = db.scalar(
            select(Account).where(
                Account.person_id == app_record.person_id,
                Account.role_id == role.role_id,
            )
        )
        if existing_account is None:
            issued_user_code = generate_user_code(db, role_code)
            existing_account = Account(
                person_id=app_record.person_id,
                role_id=role.role_id,
                user_code=issued_user_code,
                status="APPROVED_PENDING_PASSWORD",
            )
            db.add(existing_account)
            db.flush()
            setup_token = generate_opaque_token()
            db.add(
                OnboardingToken(
                    account_id=existing_account.account_id,
                    token_hash=hash_token(setup_token),
                    purpose="PASSWORD_SETUP",
                    expires_at=utcnow() + timedelta(hours=48),
                )
            )
        else:
            issued_user_code = existing_account.user_code

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="REGISTRATION_VERIFIED",
        entity_type="REGISTRATION_APPLICATION",
        entity_id=str(app_record.application_id),
        details={"decision": payload.decision, "issued_user_code": issued_user_code},
    )
    db.commit()

    return {
        "application_id": str(app_record.application_id),
        "status": app_record.status,
        "issued_user_code": issued_user_code,
        "setup_token": setup_token,
    }


@router.get("/guardian-links")
def list_guardian_links(
    _auth: AuthContext = Depends(require_permission("registration.review")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.execute(
        select(GuardianLink, Person)
        .join(Person, GuardianLink.athlete_person_id == Person.person_id)
        .order_by(GuardianLink.created_at.desc())
    ).all()
    return [
        {
            "link_id": str(gl.link_id),
            "guardian_name": gl.guardian_name,
            "guardian_email": gl.guardian_email,
            "relationship": gl.relationship,
            "athlete_name": person.full_name,
            "verification_status": gl.verification_status,
            "created_at": gl.created_at.isoformat(),
        }
        for gl, person in rows
    ]


@router.patch("/guardian-links/{link_id}")
def update_guardian_link(
    link_id: str,
    payload: UpdateGuardianLinkRequest,
    auth: AuthContext = Depends(require_permission("registration.review")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        lid = uuid.UUID(link_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Guardian link not found.") from exc
    link = db.get(GuardianLink, lid)
    if link is None:
        raise HTTPException(status_code=404, detail="Guardian link not found.")
    link.verification_status = payload.verification_status
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="GUARDIAN_LINK_UPDATED",
        entity_type="GUARDIAN_LINK",
        entity_id=str(link.link_id),
        details={"verification_status": payload.verification_status},
    )
    db.commit()
    return {"link_id": str(link.link_id), "verification_status": link.verification_status}


@router.get("/academies")
def list_active_academies(
    _auth: AuthContext = Depends(require_any_permission("academy.ops", "teams.manage", "league.manage")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(Academy).where(Academy.status == "ACTIVE").order_by(Academy.name)).all()
    return [{"academy_id": str(a.academy_id), "code": a.code, "name": a.name} for a in rows]


@router.get("/batches")
def list_batches(
    _auth: AuthContext = Depends(require_permission("academy.ops")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(Batch).order_by(Batch.created_at.desc())).all()
    return [
        {
            "batch_id": str(b.batch_id),
            "academy_id": str(b.academy_id),
            "name": b.name,
            "category": b.category,
            "schedule_summary": b.schedule_summary,
            "capacity": b.capacity,
            "coach_user_code": b.coach_user_code,
            "status": b.status,
        }
        for b in rows
    ]


@router.post("/batches", status_code=status.HTTP_201_CREATED)
def create_batch(
    payload: CreateBatchRequest,
    auth: AuthContext = Depends(require_permission("academy.ops")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        aid = uuid.UUID(payload.academy_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Academy not found.") from exc
    if db.get(Academy, aid) is None:
        raise HTTPException(status_code=404, detail="Academy not found.")

    batch = Batch(
        academy_id=aid,
        name=payload.name.strip(),
        category=payload.category.strip(),
        schedule_summary=payload.schedule_summary.strip(),
        capacity=payload.capacity,
        coach_user_code=payload.coach_user_code.strip() if payload.coach_user_code else None,
        status="ACTIVE",
        created_by_account_id=auth.account.account_id,
    )
    db.add(batch)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="BATCH_CREATED",
        entity_type="BATCH",
        entity_id=str(batch.batch_id),
        details={"name": batch.name, "coach_user_code": batch.coach_user_code},
    )
    db.commit()
    return {"batch_id": str(batch.batch_id), "name": batch.name, "status": batch.status}


@router.patch("/batches/{batch_id}/coach")
def assign_batch_coach(
    batch_id: str,
    payload: AssignBatchCoachRequest,
    auth: AuthContext = Depends(require_permission("academy.ops")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        bid = uuid.UUID(batch_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Batch not found.") from exc
    batch = db.get(Batch, bid)
    if batch is None:
        raise HTTPException(status_code=404, detail="Batch not found.")

    batch.coach_user_code = payload.coach_user_code.strip()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="BATCH_COACH_ASSIGNED",
        entity_type="BATCH",
        entity_id=str(batch.batch_id),
        details={"coach_user_code": batch.coach_user_code},
    )
    db.commit()
    return {"batch_id": str(batch.batch_id), "coach_user_code": batch.coach_user_code}


@router.get("/competitions")
def list_competitions(
    _auth: AuthContext = Depends(require_permission("events.manage")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(Competition).order_by(Competition.starts_at.desc())).all()
    return [
        {
            "event_id": str(c.event_id),
            "event_code": c.event_code,
            "title": c.title,
            "venue": c.venue,
            "event_tier": c.event_tier,
            "starts_at": c.starts_at.isoformat(),
            "ends_at": c.ends_at.isoformat(),
            "rule_version_code": c.rule_version_code,
            "status": c.status,
        }
        for c in rows
    ]


@router.post("/competitions", status_code=status.HTTP_201_CREATED)
def create_competition(
    payload: CreateCompetitionRequest,
    auth: AuthContext = Depends(require_permission("events.manage")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    event_code = payload.event_code.strip().upper()
    if db.scalar(select(Competition).where(Competition.event_code == event_code)) is not None:
        raise HTTPException(status_code=409, detail="Competition event_code already exists.")
    if payload.ends_at <= payload.starts_at:
        raise HTTPException(status_code=422, detail="Competition ends_at must be after starts_at.")

    comp = Competition(
        event_code=event_code,
        title=payload.title.strip(),
        venue=payload.venue.strip(),
        event_tier=payload.event_tier,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        rule_version_code=payload.rule_version_code.strip() if payload.rule_version_code else None,
        status="SCHEDULED",
        created_by_account_id=auth.account.account_id,
    )
    db.add(comp)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="COMPETITION_CREATED",
        entity_type="COMPETITION",
        entity_id=str(comp.event_id),
        details={"event_code": comp.event_code, "venue": comp.venue},
    )
    db.commit()
    return {"event_id": str(comp.event_id), "event_code": comp.event_code, "status": comp.status}


@router.get("/venue-qrs")
def list_venue_qrs(
    _auth: AuthContext = Depends(require_permission("events.manage")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(RegistrationQr).order_by(RegistrationQr.created_at.desc())).all()
    return [
        {
            "qr_id": str(q.qr_id),
            "event_code": q.event_code,
            "event_title": q.event_title,
            "participant_type": q.participant_type,
            "status": q.status,
            "expires_at": q.expires_at.isoformat(),
        }
        for q in rows
    ]


@router.get("/results")
def list_results(
    _auth: AuthContext = Depends(require_permission("results.verify")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(CompetitionResult).order_by(
            CompetitionResult.created_at.desc(), CompetitionResult.position.asc()
        )
    ).all()
    return [
        {
            "result_id": str(r.result_id),
            "event_id": str(r.event_id),
            "athlete_code": r.athlete_code,
            "athlete_name": r.athlete_name,
            "category": r.category,
            "position": r.position,
            "official_time_ms": r.official_time_ms,
            "points": r.points,
            "result_status": r.result_status,
            "qualification_confirmed": r.qualification_confirmed,
        }
        for r in rows
    ]


@router.post("/results", status_code=status.HTTP_201_CREATED)
def record_result(
    payload: CreateResultRequest,
    auth: AuthContext = Depends(require_permission("results.verify")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(payload.event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    if db.get(Competition, eid) is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    res = CompetitionResult(
        event_id=eid,
        athlete_code=payload.athlete_code.strip(),
        athlete_name=payload.athlete_name.strip(),
        category=payload.category.strip(),
        position=payload.position,
        official_time_ms=payload.official_time_ms,
        points=payload.points,
        result_status="PROVISIONAL",
        qualification_confirmed=False,
    )
    db.add(res)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RESULT_RECORDED_PROVISIONAL",
        entity_type="COMPETITION_RESULT",
        entity_id=str(res.result_id),
        details={"athlete_code": res.athlete_code, "position": res.position},
    )
    db.commit()
    return {"result_id": str(res.result_id), "result_status": res.result_status}


@router.post("/results/{result_id}/confirm")
def confirm_result(
    result_id: str,
    auth: AuthContext = Depends(require_permission("results.verify")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(result_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Result not found.") from exc
    res = db.get(CompetitionResult, rid)
    if res is None:
        raise HTTPException(status_code=404, detail="Result not found.")

    res.result_status = "FINAL"
    res.qualification_confirmed = True
    res.confirmed_by_account_id = auth.account.account_id
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RESULT_CONFIRMED_FINAL",
        entity_type="COMPETITION_RESULT",
        entity_id=str(res.result_id),
        details={"athlete_code": res.athlete_code, "position": res.position},
    )
    db.commit()
    return {
        "result_id": str(res.result_id),
        "result_status": res.result_status,
        "qualification_confirmed": res.qualification_confirmed,
    }


@router.get("/invoices")
def list_invoices(
    _auth: AuthContext = Depends(require_permission("finance.routine")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(Invoice).order_by(Invoice.created_at.desc())).all()
    return [
        {
            "invoice_id": str(i.invoice_id),
            "invoice_number": i.invoice_number,
            "person_email": i.person_email,
            "user_code": i.user_code,
            "description": i.description,
            "amount_minor": i.amount_minor,
            "currency": i.currency,
            "status": i.status,
            "payment_ref": i.payment_ref,
        }
        for i in rows
    ]


@router.post("/invoices", status_code=status.HTTP_201_CREATED)
def create_invoice(
    payload: CreateInvoiceRequest,
    auth: AuthContext = Depends(require_permission("finance.routine")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    plan: FeePlan | None = None
    if payload.fee_plan_id:
        try:
            fid = uuid.UUID(payload.fee_plan_id)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail="Fee plan not found.") from exc
        plan = db.get(FeePlan, fid)
        if plan is None:
            raise HTTPException(status_code=404, detail="Fee plan not found.")

    if plan is not None:
        base_minor = plan.amount_minor
        tax_minor = (base_minor * (plan.tax_rate_bps or 0)) // 10000
        discount_minor = min(payload.discount_minor, base_minor)
        net_minor = max(0, base_minor - discount_minor + tax_minor)
        snapshot = {
            "plan_code": plan.plan_code,
            "title": plan.title,
            "applies_to": plan.applies_to,
            "version": plan.version,
            "base_amount_minor": base_minor,
            "tax_rate_bps": plan.tax_rate_bps,
            "tax_minor": tax_minor,
            "discount_minor": discount_minor,
            "effective_from": plan.effective_from.isoformat() if plan.effective_from else None,
            "captured_at": utcnow().isoformat(),
        }
        currency = plan.currency
    else:
        if payload.amount_minor is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide either fee_plan_id or amount_minor.",
            )
        tax_minor = 0
        discount_minor = min(payload.discount_minor, payload.amount_minor)
        net_minor = max(0, payload.amount_minor - discount_minor)
        snapshot = {
            "base_amount_minor": payload.amount_minor,
            "tax_minor": 0,
            "discount_minor": discount_minor,
            "captured_at": utcnow().isoformat(),
        }
        currency = payload.currency.strip().upper()

    inv_num = f"INV-{secrets.randbelow(900000) + 100000}"
    inv = Invoice(
        invoice_number=inv_num,
        person_email=payload.person_email.strip().lower(),
        user_code=payload.user_code.strip() if payload.user_code else None,
        description=payload.description.strip(),
        amount_minor=net_minor,
        tax_minor=tax_minor,
        discount_minor=discount_minor,
        fee_plan_id=plan.fee_plan_id if plan else None,
        pricing_version=plan.version if plan else None,
        pricing_snapshot=snapshot,
        currency=currency,
        status="PENDING",
        created_by_account_id=auth.account.account_id,
    )
    db.add(inv)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="INVOICE_CREATED",
        entity_type="INVOICE",
        entity_id=str(inv.invoice_id),
        details={
            "invoice_number": inv.invoice_number,
            "amount_minor": inv.amount_minor,
            "pricing_version": inv.pricing_version,
        },
    )
    db.commit()
    return {
        "invoice_id": str(inv.invoice_id),
        "invoice_number": inv.invoice_number,
        "status": inv.status,
        "amount_minor": inv.amount_minor,
        "pricing_version": inv.pricing_version,
        "pricing_snapshot": inv.pricing_snapshot,
    }


@router.post("/invoices/{invoice_id}/mark-paid")
def mark_invoice_paid(
    invoice_id: str,
    payload: MarkInvoicePaidRequest,
    auth: AuthContext = Depends(require_permission("finance.routine")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        iid = uuid.UUID(invoice_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Invoice not found.") from exc
    inv = db.get(Invoice, iid)
    if inv is None:
        raise HTTPException(status_code=404, detail="Invoice not found.")

    if inv.status == "PAID":
        activated_mem = sync_membership_for_paid_invoice(
            db, invoice=inv, actor_account_id=auth.account.account_id
        )
        db.commit()
        return {
            "invoice_id": str(inv.invoice_id),
            "status": inv.status,
            "payment_ref": inv.payment_ref,
            "membership_status": activated_mem.status if activated_mem else None,
        }

    inv.status = "PAID"
    inv.payment_ref = payload.payment_ref.strip()
    inv.paid_at = utcnow()
    activated_mem = sync_membership_for_paid_invoice(
        db, invoice=inv, actor_account_id=auth.account.account_id
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="INVOICE_MARKED_PAID",
        entity_type="INVOICE",
        entity_id=str(inv.invoice_id),
        details={
            "invoice_number": inv.invoice_number,
            "payment_ref": inv.payment_ref,
            "membership_activated": activated_mem is not None,
        },
    )
    db.commit()
    return {
        "invoice_id": str(inv.invoice_id),
        "status": inv.status,
        "payment_ref": inv.payment_ref,
        "membership_status": activated_mem.status if activated_mem else None,
    }
