from __future__ import annotations

import secrets
import uuid
from datetime import date, datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, get_current_auth, require_any_permission, require_roles
from app.core.security import utcnow
from app.db.session import get_db
from app.models.admin_ops import Batch, Invoice
from app.models.iam import Account, Person, Role
from app.services.notification_service import send_portal_notification
from app.models.org_mem import (
    AcademyTransfer,
    AthleteAcademyProfile,
    BatchEnrollment,
    CoachAssignment,
    DigitalCard,
    MembershipPeriod,
    PersonalCoachingAssignment,
)
from app.models.registration import GuardianLink, RegistrationApplication
from app.models.student_portal import Membership
from app.models.superadmin import Academy, FeePlan
from app.services.card_export_service import (
    STALE_REVOCATION_WARNING,
    render_digital_card_pdf,
    render_digital_card_png,
    verify_signed_card_payload,
)
from app.services.iam_service import record_audit
from app.services.org_mem_service import (
    activate_membership,
    apply_academy_transfer_if_ready,
    build_credential_payload,
    revoke_credential,
)

router = APIRouter(tags=["org-and-membership"])


# ---------- Schemas ----------


class EnrollmentCreateRequest(BaseModel):
    batch_id: str
    target_user_code: str | None = Field(default=None, max_length=32)
    enrollment_type: Literal["PRIMARY", "CROSS_ACADEMY_TRAINING"] = "PRIMARY"
    starts_on: date | None = None


class CoachAssignmentCreateRequest(BaseModel):
    coach_user_code: str = Field(min_length=4, max_length=32)
    batch_id: str
    is_substitute: bool = False
    effective_from: date | None = None
    effective_to: date | None = None


class PersonalCoachingCreateRequest(BaseModel):
    coach_user_code: str = Field(min_length=4, max_length=32)
    academy_id: str
    target_user_code: str | None = Field(default=None, max_length=32)
    schedule_notes: str | None = Field(default=None, max_length=240)


class PersonalCoachingDecisionRequest(BaseModel):
    decision: Literal["ACTIVE", "REJECTED", "ENDED"]


class TransferCreateRequest(BaseModel):
    to_academy_id: str
    target_user_code: str | None = Field(default=None, max_length=32)
    reason: str = Field(min_length=4, max_length=500)
    effective_date: date | None = None


class TransferDecisionRequest(BaseModel):
    check_side: Literal["RELEASING", "RECEIVING"]
    decision: Literal["APPROVED", "REJECTED"]
    note: str = Field(min_length=3, max_length=300)
    expected_version: int = Field(ge=1)


class MembershipCreateRequest(BaseModel):
    target_user_code: str | None = Field(default=None, max_length=32)
    fee_plan_code: str | None = Field(default=None, max_length=48)
    academy_id: str | None = None
    skate_type: Literal["QUAD", "INLINE"] | None = None
    physical_card_requested: bool = False


class MembershipRenewRequest(BaseModel):
    fee_plan_code: str | None = Field(default=None, max_length=48)
    physical_card_requested: bool = False


class CredentialRevokeRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=240)


class VerifySignedCredentialRequest(BaseModel):
    signed_qr_payload: str = Field(min_length=10)
    qr_signature: str = Field(min_length=16, max_length=128)


# ---------- Scope Helpers ----------


def _linked_children_user_codes(db: Session, auth: AuthContext) -> set[str]:
    auth_person = db.get(Person, auth.account.person_id)
    auth_email = (auth_person.email if auth_person and auth_person.email else "").strip().lower()
    links = db.scalars(
        select(GuardianLink).where(
            GuardianLink.verification_status == "VERIFIED",
            or_(
                GuardianLink.guardian_account_id == auth.account.account_id,
                GuardianLink.guardian_email == auth_email,
            ),
        )
    ).all()
    if not links:
        return set()
    person_ids = [gl.athlete_person_id for gl in links]
    accs = db.scalars(select(Account).where(Account.person_id.in_(person_ids))).all()
    return {a.user_code for a in accs}


def _resolve_scoped_account(
    db: Session,
    auth: AuthContext,
    target_user_code: str | None,
    *,
    allow_coach_self: bool = False,
) -> tuple[Account, Person]:
    desired = (target_user_code or auth.account.user_code).strip()

    if auth.role_code in ("ADMIN", "SUPER_ADMIN"):
        acc = db.scalar(select(Account).where(Account.user_code == desired))
        if acc is None:
            raise HTTPException(status_code=404, detail="Target account not found.")
        person = db.get(Person, acc.person_id)
        assert person is not None
        return acc, person

    if auth.role_code == "COACH":
        if not allow_coach_self or desired != auth.account.user_code:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"code": "RECORD_SCOPE_DENIED", "message": "Access denied for target user_code."},
            )
        person = db.get(Person, auth.account.person_id)
        assert person is not None
        return auth.account, person

    if auth.role_code == "STUDENT":
        if desired == auth.account.user_code or desired in _linked_children_user_codes(db, auth):
            acc = db.scalar(select(Account).where(Account.user_code == desired))
            if acc is None:
                raise HTTPException(status_code=404, detail="Target account not found.")
            person = db.get(Person, acc.person_id)
            assert person is not None
            return acc, person

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={"code": "RECORD_SCOPE_DENIED", "message": "Access denied for target user_code."},
    )


def _find_membership_by_ref(db: Session, ref: str) -> Membership | None:
    cleaned = ref.strip()
    try:
        uid = uuid.UUID(cleaned)
        mem = db.get(Membership, uid)
        if mem is not None:
            return mem
        card = db.get(DigitalCard, uid)
        if card is not None:
            return db.get(Membership, card.membership_id)
    except ValueError:
        pass

    mem = db.scalar(
        select(Membership).where(
            or_(Membership.user_code == cleaned, Membership.card_number == cleaned)
        )
    )
    if mem is not None:
        return mem
    card = db.scalar(select(DigitalCard).where(DigitalCard.card_number == cleaned))
    if card is not None:
        return db.get(Membership, card.membership_id)
    return None


def _coach_assigned_batch_ids(db: Session, coach_user_code: str) -> set[uuid.UUID]:
    batch_ids = set(
        db.scalars(
            select(Batch.batch_id).where(
                Batch.coach_user_code == coach_user_code, Batch.status == "ACTIVE"
            )
        ).all()
    )
    assigned_ids = set(
        db.scalars(
            select(CoachAssignment.batch_id).where(
                CoachAssignment.coach_user_code == coach_user_code,
                CoachAssignment.status == "ACTIVE",
            )
        ).all()
    )
    return batch_ids | assigned_ids


# ---------- FR-ORG Endpoints ----------


@router.get("/org/assignment-overview")
def get_assignment_overview(
    _auth: AuthContext = Depends(
        require_any_permission("academy.ops", "coach.assignment.manage", "student.assignment.manage")
    ),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    academies = db.scalars(select(Academy).order_by(Academy.name.asc())).all()
    acad_map = {a.academy_id: a for a in academies}
    batches = db.scalars(select(Batch).order_by(Batch.created_at.desc())).all()
    active_enrs = db.scalars(
        select(BatchEnrollment).where(BatchEnrollment.status == "ACTIVE")
    ).all()
    active_coach_assigns = db.scalars(
        select(CoachAssignment).where(CoachAssignment.status == "ACTIVE")
    ).all()
    enr_by_student: dict[str, list[BatchEnrollment]] = {}
    occ_by_batch: dict[uuid.UUID, int] = {}
    for e in active_enrs:
        enr_by_student.setdefault(e.athlete_user_code, []).append(e)
        occ_by_batch[e.batch_id] = occ_by_batch.get(e.batch_id, 0) + 1

    assigns_by_coach: dict[str, list[CoachAssignment]] = {}
    for ca in active_coach_assigns:
        assigns_by_coach.setdefault(ca.coach_user_code, []).append(ca)

    mems = {m.user_code: m for m in db.scalars(select(Membership)).all()}
    apps_by_email: dict[str, RegistrationApplication] = {}
    for ra in db.scalars(select(RegistrationApplication).order_by(RegistrationApplication.created_at.desc())).all():
        apps_by_email.setdefault((ra.google_email or "").lower(), ra)

    student_role = db.scalar(select(Role).where(Role.role_code == "STUDENT"))
    coach_role = db.scalar(select(Role).where(Role.role_code == "COACH"))

    students_out = []
    if student_role is not None:
        for acc in db.scalars(
            select(Account).where(Account.role_id == student_role.role_id).order_by(Account.created_at.desc())
        ).all():
            email = (acc.person.email or "").lower() if acc.person else ""
            ra = apps_by_email.get(email)
            mem = mems.get(acc.user_code)
            enrs = enr_by_student.get(acc.user_code, [])
            students_out.append(
                {
                    "user_code": acc.user_code,
                    "full_name": acc.person.full_name if acc.person else acc.user_code,
                    "account_status": acc.status,
                    "membership_status": mem.status if mem else "PENDING_PAYMENT",
                    "skate_type": (mem.skate_type if mem else None) or (ra.skate_type if ra else None),
                    "skill_level": ra.skill_level if ra else None,
                    "city": ra.city if ra else None,
                    "preferred_academy": (mem.academy_name if mem else None) or (ra.academy_preference if ra else None),
                    "assigned_batches": [str(e.batch_id) for e in enrs],
                    "awaiting_assignment": len(enrs) == 0,
                }
            )

    coaches_out = []
    if coach_role is not None:
        for acc in db.scalars(
            select(Account).where(Account.role_id == coach_role.role_id).order_by(Account.created_at.desc())
        ).all():
            email = (acc.person.email or "").lower() if acc.person else ""
            ra = apps_by_email.get(email)
            mem = mems.get(acc.user_code)
            c_assigns = assigns_by_coach.get(acc.user_code, [])
            coaches_out.append(
                {
                    "user_code": acc.user_code,
                    "full_name": acc.person.full_name if acc.person else acc.user_code,
                    "account_status": acc.status,
                    "membership_status": mem.status if mem else "PENDING_PAYMENT",
                    "specialization": ra.coach_specialty if ra else None,
                    "skate_type": (mem.skate_type if mem else None) or (ra.skate_type if ra else None),
                    "city": ra.city if ra else None,
                    "preferred_academy": (mem.academy_name if mem else None) or (ra.academy_preference if ra else None),
                    "assigned_batches": [str(ca.batch_id) for ca in c_assigns],
                    "verified_active": acc.status in {"ACTIVE", "ACTIVE_LIMITED"},
                }
            )

    return {
        "students": students_out,
        "coaches": coaches_out,
        "academies": [
            {"academy_id": str(a.academy_id), "code": a.code, "name": a.name, "city": a.city}
            for a in academies
        ],
        "batches": [
            {
                "batch_id": str(b.batch_id),
                "academy_id": str(b.academy_id),
                "academy_code": acad_map[b.academy_id].code if b.academy_id in acad_map else None,
                "name": b.name,
                "category": b.category,
                "schedule_summary": b.schedule_summary,
                "capacity": b.capacity,
                "occupied": occ_by_batch.get(b.batch_id, 0),
                "is_active": b.status == "ACTIVE",
            }
            for b in batches
        ],
    }


@router.get("/org/academies")
def list_org_academies(
    _auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(Academy).where(Academy.status == "ACTIVE").order_by(Academy.name)).all()
    return [
        {
            "academy_id": str(a.academy_id),
            "code": a.code,
            "name": a.name,
            "city": a.city,
            "district": a.district,
            "state": a.state,
            "capacity": a.capacity,
        }
        for a in rows
    ]


@router.get("/org/batches")
def list_org_batches(
    _auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    batches = db.scalars(
        select(Batch).where(Batch.status == "ACTIVE").order_by(Batch.created_at.desc())
    ).all()
    academies = {a.academy_id: a for a in db.scalars(select(Academy)).all()}
    counts = dict(
        db.execute(
            select(BatchEnrollment.batch_id, func.count(BatchEnrollment.enrollment_id))
            .where(BatchEnrollment.status == "ACTIVE")
            .group_by(BatchEnrollment.batch_id)
        ).all()
    )
    return [
        {
            "batch_id": str(b.batch_id),
            "academy_id": str(b.academy_id),
            "academy_name": academies[b.academy_id].name if b.academy_id in academies else None,
            "name": b.name,
            "category": b.category,
            "schedule_summary": b.schedule_summary,
            "capacity": b.capacity,
            "enrolled_count": int(counts.get(b.batch_id, 0)),
            "seats_available": max(0, b.capacity - int(counts.get(b.batch_id, 0))),
            "coach_user_code": b.coach_user_code,
        }
        for b in batches
    ]


@router.get("/org/enrollments")
def list_enrollments(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(BatchEnrollment).order_by(BatchEnrollment.created_at.desc())
    if auth.role_code == "STUDENT":
        acc, _ = _resolve_scoped_account(db, auth, target_user_code)
        stmt = stmt.where(BatchEnrollment.athlete_user_code == acc.user_code)
    elif auth.role_code == "COACH":
        batch_ids = _coach_assigned_batch_ids(db, auth.account.user_code)
        if not batch_ids:
            return []
        stmt = stmt.where(BatchEnrollment.batch_id.in_(batch_ids))
    elif target_user_code:
        stmt = stmt.where(BatchEnrollment.athlete_user_code == target_user_code.strip())

    rows = db.scalars(stmt).all()
    academies = {a.academy_id: a.name for a in db.scalars(select(Academy)).all()}
    batches = {b.batch_id: b.name for b in db.scalars(select(Batch)).all()}
    return [
        {
            "enrollment_id": str(e.enrollment_id),
            "athlete_user_code": e.athlete_user_code,
            "academy_id": str(e.academy_id),
            "academy_name": academies.get(e.academy_id),
            "batch_id": str(e.batch_id),
            "batch_name": batches.get(e.batch_id),
            "enrollment_type": e.enrollment_type,
            "starts_on": e.starts_on.isoformat(),
            "status": e.status,
        }
        for e in rows
    ]


@router.post("/org/enrollments", status_code=status.HTTP_201_CREATED)
def create_enrollment(
    payload: EnrollmentCreateRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        bid = uuid.UUID(payload.batch_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Batch not found.") from exc

    acc, _ = _resolve_scoped_account(db, auth, payload.target_user_code)
    if acc.role.role_code != "STUDENT":
        raise HTTPException(status_code=422, detail="Only student athletes can enroll in batches.")

    # Row-level lock on PostgreSQL prevents concurrent last-seat oversubscription
    batch_stmt = select(Batch).where(Batch.batch_id == bid)
    if db.bind and db.bind.dialect.name != "sqlite":
        batch_stmt = batch_stmt.with_for_update()
    batch = db.scalar(batch_stmt)
    if batch is None or batch.status != "ACTIVE":
        raise HTTPException(status_code=404, detail="Active batch not found.")

    dup = db.scalar(
        select(BatchEnrollment).where(
            BatchEnrollment.athlete_user_code == acc.user_code,
            BatchEnrollment.batch_id == batch.batch_id,
            BatchEnrollment.status == "ACTIVE",
        )
    )
    if dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "ALREADY_ENROLLED", "message": "Athlete is already enrolled in this batch."},
        )

    active_count = (
        db.scalar(
            select(func.count(BatchEnrollment.enrollment_id)).where(
                BatchEnrollment.batch_id == batch.batch_id,
                BatchEnrollment.status == "ACTIVE",
            )
        )
        or 0
    )
    if active_count >= batch.capacity:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "BATCH_CAPACITY_EXCEEDED",
                "message": f"Batch {batch.name} has reached its capacity of {batch.capacity}.",
            },
        )

    profile = db.scalar(
        select(AthleteAcademyProfile).where(AthleteAcademyProfile.user_code == acc.user_code)
    )
    if payload.enrollment_type == "PRIMARY":
        if profile is not None and profile.primary_academy_id and profile.primary_academy_id != batch.academy_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "USE_ACADEMY_TRANSFER",
                    "message": (
                        "Athlete already has a primary academy. Submit an academy transfer "
                        "or choose CROSS_ACADEMY_TRAINING."
                    ),
                },
            )
        if profile is None:
            profile = AthleteAcademyProfile(
                person_id=acc.person_id,
                user_code=acc.user_code,
                primary_academy_id=batch.academy_id,
            )
            db.add(profile)
        elif profile.primary_academy_id is None:
            profile.primary_academy_id = batch.academy_id

    enr = BatchEnrollment(
        athlete_user_code=acc.user_code,
        academy_id=batch.academy_id,
        batch_id=batch.batch_id,
        enrollment_type=payload.enrollment_type,
        starts_on=payload.starts_on or date.today(),
        status="ACTIVE",
        approved_by_account_id=auth.account.account_id if auth.role_code in ("ADMIN", "SUPER_ADMIN") else None,
    )
    db.add(enr)
    db.flush()

    send_portal_notification(
        db,
        account_id=acc.account_id,
        title="Academy & Batch Assigned",
        body=f"You have been enrolled in batch {batch.name} ({batch.schedule_summary}).",
        category="ASSIGNMENT",
    )
    batch_coaches = db.scalars(
        select(CoachAssignment).where(
            CoachAssignment.batch_id == batch.batch_id,
            CoachAssignment.status == "ACTIVE",
        )
    ).all()
    for bc in batch_coaches:
        c_acc = db.scalar(select(Account).where(Account.user_code == bc.coach_user_code))
        send_portal_notification(
            db,
            account_id=c_acc.account_id if c_acc else None,
            title="New Student Assigned to Your Batch",
            body=f"Student {acc.user_code} has been assigned to batch {batch.name}.",
            category="ASSIGNMENT",
        )

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="BATCH_ENROLLED",
        entity_type="BATCH_ENROLLMENT",
        entity_id=str(enr.enrollment_id),
        details={
            "athlete_user_code": acc.user_code,
            "batch_id": str(batch.batch_id),
            "enrollment_type": payload.enrollment_type,
        },
    )
    db.commit()
    return {
        "enrollment_id": str(enr.enrollment_id),
        "athlete_user_code": enr.athlete_user_code,
        "batch_id": str(enr.batch_id),
        "enrollment_type": enr.enrollment_type,
        "status": enr.status,
    }


@router.get("/org/coach-assignments")
def list_coach_assignments(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(CoachAssignment).order_by(CoachAssignment.created_at.desc())
    if auth.role_code == "COACH":
        stmt = stmt.where(CoachAssignment.coach_user_code == auth.account.user_code)
    rows = db.scalars(stmt).all()
    batches = {b.batch_id: b.name for b in db.scalars(select(Batch)).all()}
    return [
        {
            "assignment_id": str(r.assignment_id),
            "coach_user_code": r.coach_user_code,
            "academy_id": str(r.academy_id),
            "batch_id": str(r.batch_id),
            "batch_name": batches.get(r.batch_id),
            "is_substitute": r.is_substitute,
            "effective_from": r.effective_from.isoformat(),
            "effective_to": r.effective_to.isoformat() if r.effective_to else None,
            "status": r.status,
        }
        for r in rows
    ]


@router.post("/org/coach-assignments", status_code=status.HTTP_201_CREATED)
def create_coach_assignment(
    payload: CoachAssignmentCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        bid = uuid.UUID(payload.batch_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Batch not found.") from exc
    batch = db.get(Batch, bid)
    if batch is None:
        raise HTTPException(status_code=404, detail="Batch not found.")

    coach_code = payload.coach_user_code.strip()
    coach_acc = db.scalar(select(Account).where(Account.user_code == coach_code))
    if coach_acc is None or coach_acc.role.role_code != "COACH":
        raise HTTPException(status_code=404, detail="Coach account not found.")

    overlap = db.scalar(
        select(CoachAssignment).where(
            CoachAssignment.coach_user_code == coach_code,
            CoachAssignment.batch_id == batch.batch_id,
            CoachAssignment.status == "ACTIVE",
        )
    )
    if overlap is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "OVERLAPPING_COACH_ASSIGNMENT",
                "message": "Coach already has an active assignment for this batch.",
            },
        )

    assign = CoachAssignment(
        coach_user_code=coach_code,
        academy_id=batch.academy_id,
        batch_id=batch.batch_id,
        is_substitute=payload.is_substitute,
        effective_from=payload.effective_from or date.today(),
        effective_to=payload.effective_to,
        status="ACTIVE",
        assigned_by_account_id=auth.account.account_id,
    )
    db.add(assign)
    db.flush()

    coach_acc = db.scalar(select(Account).where(Account.user_code == coach_code))
    send_portal_notification(
        db,
        account_id=coach_acc.account_id if coach_acc else None,
        title="Batch Coaching Assignment Confirmed",
        body=f"You have been assigned to batch {batch.name} ({batch.schedule_summary}).",
        category="ASSIGNMENT",
    )
    batch_students = db.scalars(
        select(BatchEnrollment).where(
            BatchEnrollment.batch_id == batch.batch_id,
            BatchEnrollment.status == "ACTIVE",
        )
    ).all()
    for bs in batch_students:
        s_acc = db.scalar(select(Account).where(Account.user_code == bs.athlete_user_code))
        send_portal_notification(
            db,
            account_id=s_acc.account_id if s_acc else None,
            title="Coach Assigned to Your Batch",
            body=f"Coach {coach_code} has been assigned to your batch {batch.name}.",
            category="ASSIGNMENT",
        )

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="COACH_ASSIGNED_TO_BATCH",
        entity_type="COACH_ASSIGNMENT",
        entity_id=str(assign.assignment_id),
        details={
            "coach_user_code": coach_code,
            "batch_id": str(batch.batch_id),
            "is_substitute": payload.is_substitute,
        },
    )
    db.commit()
    return {
        "assignment_id": str(assign.assignment_id),
        "coach_user_code": assign.coach_user_code,
        "batch_id": str(assign.batch_id),
        "status": assign.status,
    }


@router.get("/org/personal-coaching")
def list_personal_coaching(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(PersonalCoachingAssignment).order_by(PersonalCoachingAssignment.created_at.desc())
    if auth.role_code == "STUDENT":
        acc, _ = _resolve_scoped_account(db, auth, target_user_code)
        stmt = stmt.where(PersonalCoachingAssignment.athlete_user_code == acc.user_code)
    elif auth.role_code == "COACH":
        stmt = stmt.where(PersonalCoachingAssignment.coach_user_code == auth.account.user_code)

    rows = db.scalars(stmt).all()
    academies = {a.academy_id: a.name for a in db.scalars(select(Academy)).all()}
    return [
        {
            "coaching_id": str(r.coaching_id),
            "athlete_user_code": r.athlete_user_code,
            "coach_user_code": r.coach_user_code,
            "academy_id": str(r.academy_id),
            "academy_name": academies.get(r.academy_id),
            "schedule_notes": r.schedule_notes,
            "status": r.status,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/org/personal-coaching", status_code=status.HTTP_201_CREATED)
def request_personal_coaching(
    payload: PersonalCoachingCreateRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        aid = uuid.UUID(payload.academy_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Academy not found.") from exc
    acad = db.get(Academy, aid)
    if acad is None or acad.status != "ACTIVE":
        raise HTTPException(status_code=404, detail="Active academy not found.")

    acc, _ = _resolve_scoped_account(db, auth, payload.target_user_code)
    coach_code = payload.coach_user_code.strip()
    coach_acc = db.scalar(select(Account).where(Account.user_code == coach_code))
    if coach_acc is None or coach_acc.role.role_code != "COACH":
        raise HTTPException(status_code=404, detail="Coach account not found.")

    initial_status = "ACTIVE" if auth.role_code in ("ADMIN", "SUPER_ADMIN") else "REQUESTED"
    rec = PersonalCoachingAssignment(
        athlete_user_code=acc.user_code,
        coach_user_code=coach_code,
        academy_id=acad.academy_id,
        schedule_notes=payload.schedule_notes.strip() if payload.schedule_notes else None,
        status=initial_status,
        approved_by_account_id=auth.account.account_id if initial_status == "ACTIVE" else None,
    )
    db.add(rec)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PERSONAL_COACHING_REQUESTED",
        entity_type="PERSONAL_COACHING",
        entity_id=str(rec.coaching_id),
        details={"athlete_user_code": acc.user_code, "coach_user_code": coach_code, "status": initial_status},
    )
    db.commit()
    return {"coaching_id": str(rec.coaching_id), "status": rec.status}


@router.post("/org/personal-coaching/{coaching_id}/decision")
def decide_personal_coaching(
    coaching_id: str,
    payload: PersonalCoachingDecisionRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        cid = uuid.UUID(coaching_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Personal coaching assignment not found.") from exc
    rec = db.get(PersonalCoachingAssignment, cid)
    if rec is None:
        raise HTTPException(status_code=404, detail="Personal coaching assignment not found.")
    rec.status = payload.decision
    rec.approved_by_account_id = auth.account.account_id
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PERSONAL_COACHING_DECIDED",
        entity_type="PERSONAL_COACHING",
        entity_id=str(rec.coaching_id),
        details={"status": rec.status},
    )
    db.commit()
    return {"coaching_id": str(rec.coaching_id), "status": rec.status}


@router.get("/org/transfers")
def list_academy_transfers(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(AcademyTransfer).order_by(AcademyTransfer.created_at.desc())
    if auth.role_code == "STUDENT":
        acc, _ = _resolve_scoped_account(db, auth, target_user_code)
        stmt = stmt.where(AcademyTransfer.athlete_user_code == acc.user_code)
    elif target_user_code:
        stmt = stmt.where(AcademyTransfer.athlete_user_code == target_user_code.strip())

    rows = db.scalars(stmt).all()
    academies = {a.academy_id: a.name for a in db.scalars(select(Academy)).all()}
    return [
        {
            "transfer_id": str(t.transfer_id),
            "athlete_user_code": t.athlete_user_code,
            "from_academy_id": str(t.from_academy_id) if t.from_academy_id else None,
            "from_academy_name": academies.get(t.from_academy_id) if t.from_academy_id else None,
            "to_academy_id": str(t.to_academy_id),
            "to_academy_name": academies.get(t.to_academy_id),
            "reason": t.reason,
            "releasing_check_status": t.releasing_check_status,
            "releasing_note": t.releasing_note,
            "receiving_check_status": t.receiving_check_status,
            "receiving_note": t.receiving_note,
            "effective_date": t.effective_date.isoformat(),
            "status": t.status,
            "version": t.version,
            "created_at": t.created_at.isoformat(),
        }
        for t in rows
    ]


@router.post("/org/transfers", status_code=status.HTTP_201_CREATED)
def request_academy_transfer(
    payload: TransferCreateRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        to_aid = uuid.UUID(payload.to_academy_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Target academy not found.") from exc
    to_acad = db.get(Academy, to_aid)
    if to_acad is None or to_acad.status != "ACTIVE":
        raise HTTPException(status_code=404, detail="Active target academy not found.")

    acc, _ = _resolve_scoped_account(db, auth, payload.target_user_code)
    if acc.role.role_code != "STUDENT":
        raise HTTPException(status_code=422, detail="Academy transfers apply to student athletes.")

    profile = db.scalar(
        select(AthleteAcademyProfile).where(AthleteAcademyProfile.user_code == acc.user_code)
    )
    from_academy_id = profile.primary_academy_id if profile else None
    if from_academy_id is None:
        # Fallback: check membership or registration preference if profile not yet created
        mem = db.scalar(select(Membership).where(Membership.user_code == acc.user_code))
        if mem and mem.academy_name:
            from_acad = db.scalar(select(Academy).where(Academy.name == mem.academy_name))
            if from_acad:
                from_academy_id = from_acad.academy_id

    if from_academy_id == to_aid:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Target academy must differ from current primary academy.",
        )

    pending = db.scalar(
        select(AcademyTransfer).where(
            AcademyTransfer.athlete_user_code == acc.user_code,
            AcademyTransfer.status == "PENDING",
        )
    )
    if pending is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "TRANSFER_ALREADY_PENDING",
                "message": "An academy transfer request is already pending for this athlete.",
            },
        )

    tr = AcademyTransfer(
        athlete_user_code=acc.user_code,
        from_academy_id=from_academy_id,
        to_academy_id=to_aid,
        reason=payload.reason.strip(),
        effective_date=payload.effective_date or date.today(),
        status="PENDING",
        version=1,
        requested_by_account_id=auth.account.account_id,
    )
    db.add(tr)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ACADEMY_TRANSFER_REQUESTED",
        entity_type="ACADEMY_TRANSFER",
        entity_id=str(tr.transfer_id),
        details={"athlete_user_code": acc.user_code, "to_academy_id": str(to_aid)},
    )
    db.commit()
    return {
        "transfer_id": str(tr.transfer_id),
        "athlete_user_code": tr.athlete_user_code,
        "status": tr.status,
        "version": tr.version,
    }


@router.post("/org/transfers/{transfer_id}/decision")
def decide_academy_transfer(
    transfer_id: str,
    payload: TransferDecisionRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        tid = uuid.UUID(transfer_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Transfer request not found.") from exc

    tr = db.get(AcademyTransfer, tid)
    if tr is None:
        raise HTTPException(status_code=404, detail="Transfer request not found.")

    if tr.version != payload.expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "STALE_TRANSFER_VERSION",
                "message": "Transfer request was modified concurrently; refresh and retry.",
            },
        )
    if tr.status in ("EFFECTIVE", "REJECTED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "TRANSFER_FINALIZED", "message": f"Transfer already {tr.status}."},
        )

    if payload.check_side == "RELEASING":
        tr.releasing_check_status = payload.decision
        tr.releasing_checked_by_account_id = auth.account.account_id
        tr.releasing_note = payload.note.strip()
    else:
        tr.receiving_check_status = payload.decision
        tr.receiving_checked_by_account_id = auth.account.account_id
        tr.receiving_note = payload.note.strip()

    tr.version += 1
    apply_academy_transfer_if_ready(db, transfer=tr, actor_account_id=auth.account.account_id)

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ACADEMY_TRANSFER_CHECK_RECORDED",
        entity_type="ACADEMY_TRANSFER",
        entity_id=str(tr.transfer_id),
        details={
            "check_side": payload.check_side,
            "decision": payload.decision,
            "status": tr.status,
        },
    )
    db.commit()
    return {
        "transfer_id": str(tr.transfer_id),
        "releasing_check_status": tr.releasing_check_status,
        "receiving_check_status": tr.receiving_check_status,
        "status": tr.status,
        "version": tr.version,
    }


# ---------- FR-MEM Endpoints ----------


@router.get("/memberships/plans")
def list_membership_plans(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    plans = db.scalars(
        select(FeePlan).where(FeePlan.is_active.is_(True)).order_by(FeePlan.amount_minor.asc())
    ).all()
    return [
        {
            "fee_plan_id": str(p.fee_plan_id),
            "plan_code": p.plan_code,
            "title": p.title,
            "applies_to": p.applies_to,
            "amount_minor": p.amount_minor,
            "currency": p.currency,
            "billing_cycle": p.billing_cycle,
        }
        for p in plans
    ]


@router.get("/memberships")
def list_memberships(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("membership.read", "membership.manage", "digital_id.manage")):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    if auth.role_code in ("ADMIN", "SUPER_ADMIN") and not target_user_code:
        rows = db.scalars(select(Membership).order_by(Membership.created_at.desc())).all()
        pending_invoice_ids = {m.invoice_id for m in rows if m.status == "PENDING_PAYMENT" and m.invoice_id}
        paid_ids = set(db.scalars(
            select(Invoice.invoice_id).where(Invoice.invoice_id.in_(pending_invoice_ids), Invoice.status == "PAID")
        ).all()) if pending_invoice_ids else set()
        return [
            {
                **build_credential_payload(db, membership=m, include_sensitive=True),
                "activation_ready": m.status == "PENDING_PAYMENT" and m.invoice_id in paid_ids,
            }
            for m in rows
        ]

    acc, _ = _resolve_scoped_account(db, auth, target_user_code, allow_coach_self=True)
    mem = db.scalar(select(Membership).where(Membership.user_code == acc.user_code))
    if mem is None:
        return []
    return [build_credential_payload(db, membership=mem, include_sensitive=True)]


def _resolve_membership_fee(
    db: Session,
    *,
    member_type: str,
    fee_plan_code: str | None,
    physical_card_requested: bool,
) -> tuple[int, str | None, str]:
    target_applies = "COACH_MEMBERSHIP" if member_type == "COACH" else "STUDENT_MEMBERSHIP"
    plan: FeePlan | None = None
    if fee_plan_code:
        plan = db.scalar(
            select(FeePlan).where(
                FeePlan.plan_code == fee_plan_code.strip().upper(), FeePlan.is_active.is_(True)
            )
        )
    if plan is None:
        plan = db.scalar(
            select(FeePlan).where(
                FeePlan.applies_to == target_applies, FeePlan.is_active.is_(True)
            )
        )

    base_amount = plan.amount_minor if plan else (350000 if member_type == "COACH" else 250000)
    plan_code = plan.plan_code if plan else f"DEFAULT-{target_applies}"
    desc = plan.title if plan else (
        "Annual IRSSPL Coach Membership" if member_type == "COACH" else "Annual IRSSPL Student Membership"
    )

    if physical_card_requested:
        card_plan = db.scalar(
            select(FeePlan).where(
                FeePlan.plan_code == "PHYSICAL-CARD-OPT", FeePlan.is_active.is_(True)
            )
        )
        base_amount += card_plan.amount_minor if card_plan else 25000
        desc = f"{desc} + Optional Physical Card"

    return base_amount, plan_code, desc


@router.post("/memberships", status_code=status.HTTP_201_CREATED)
def initiate_membership(
    payload: MembershipCreateRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, person = _resolve_scoped_account(
        db, auth, payload.target_user_code, allow_coach_self=True
    )
    role_code = acc.role.role_code
    if role_code not in ("STUDENT", "COACH"):
        raise HTTPException(status_code=422, detail="Memberships apply only to students and coaches.")

    reg = db.scalar(
        select(RegistrationApplication)
        .where(RegistrationApplication.person_id == person.person_id)
        .order_by(RegistrationApplication.created_at.desc())
    )
    academy_name = reg.academy_preference if reg else None
    if payload.academy_id:
        try:
            acad = db.get(Academy, uuid.UUID(payload.academy_id))
        except ValueError as exc:
            raise HTTPException(status_code=404, detail="Academy not found.") from exc
        if acad is None:
            raise HTTPException(status_code=404, detail="Academy not found.")
        academy_name = acad.name

    skate_type = payload.skate_type or (reg.skate_type if reg else None)
    amount_minor, plan_code, desc = _resolve_membership_fee(
        db,
        member_type=role_code,
        fee_plan_code=payload.fee_plan_code,
        physical_card_requested=payload.physical_card_requested,
    )

    inv_num = f"INV-MEM-{secrets.randbelow(900000) + 100000}"
    inv = Invoice(
        invoice_number=inv_num,
        person_email=(person.email or f"{acc.user_code.lower()}@irsspl.in").lower(),
        user_code=acc.user_code,
        description=desc,
        amount_minor=amount_minor,
        currency="INR",
        status="PENDING",
        created_by_account_id=auth.account.account_id,
    )
    db.add(inv)
    db.flush()

    mem = db.scalar(select(Membership).where(Membership.user_code == acc.user_code))
    if mem is None:
        mem = Membership(
            person_id=person.person_id,
            user_code=acc.user_code,
            member_type=role_code,
            academy_name=academy_name,
            skate_type=skate_type,
            status="PENDING_PAYMENT",
            invoice_id=inv.invoice_id,
        )
        db.add(mem)
        db.flush()
    else:
        if mem.status == "ACTIVE":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "MEMBERSHIP_ALREADY_ACTIVE",
                    "message": "Membership is already active; use /renew instead.",
                },
            )
        mem.academy_name = academy_name or mem.academy_name
        mem.skate_type = skate_type or mem.skate_type
        mem.invoice_id = inv.invoice_id
        mem.status = "PENDING_PAYMENT"

    period = MembershipPeriod(
        membership_id=mem.membership_id,
        user_code=acc.user_code,
        invoice_id=inv.invoice_id,
        fee_plan_code=plan_code,
        status="PENDING_PAYMENT",
    )
    db.add(period)
    db.flush()

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="MEMBERSHIP_INITIATED",
        entity_type="MEMBERSHIP",
        entity_id=str(mem.membership_id),
        details={"user_code": acc.user_code, "invoice_number": inv.invoice_number, "status": mem.status},
    )
    db.commit()

    return {
        "membership_id": str(mem.membership_id),
        "user_code": mem.user_code,
        "member_type": mem.member_type,
        "status": mem.status,
        "invoice_id": str(inv.invoice_id),
        "invoice_number": inv.invoice_number,
        "amount_minor": inv.amount_minor,
        "currency": inv.currency,
    }


@router.post("/memberships/{membership_id}/activate")
def activate_membership_endpoint(
    membership_id: str,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("membership.manage",)):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    mem = _find_membership_by_ref(db, membership_id)
    if mem is None:
        raise HTTPException(status_code=404, detail="Membership not found.")

    _resolve_scoped_account(db, auth, mem.user_code, allow_coach_self=True)
    activated, card = activate_membership(db, membership=mem, actor_account_id=auth.account.account_id)
    db.commit()
    return build_credential_payload(db, membership=activated, include_sensitive=True)


@router.post("/memberships/{membership_id}/renew", status_code=status.HTTP_201_CREATED)
def renew_membership_endpoint(
    membership_id: str,
    payload: MembershipRenewRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    mem = _find_membership_by_ref(db, membership_id)
    if mem is None:
        raise HTTPException(status_code=404, detail="Membership not found.")

    acc, person = _resolve_scoped_account(db, auth, mem.user_code, allow_coach_self=True)
    amount_minor, plan_code, desc = _resolve_membership_fee(
        db,
        member_type=mem.member_type,
        fee_plan_code=payload.fee_plan_code,
        physical_card_requested=payload.physical_card_requested,
    )

    inv_num = f"INV-REN-{secrets.randbelow(900000) + 100000}"
    inv = Invoice(
        invoice_number=inv_num,
        person_email=(person.email or f"{acc.user_code.lower()}@irsspl.in").lower(),
        user_code=acc.user_code,
        description=f"Renewal: {desc}",
        amount_minor=amount_minor,
        currency="INR",
        status="PENDING",
        created_by_account_id=auth.account.account_id,
    )
    db.add(inv)
    db.flush()

    period = MembershipPeriod(
        membership_id=mem.membership_id,
        user_code=acc.user_code,
        invoice_id=inv.invoice_id,
        fee_plan_code=plan_code,
        status="PENDING_PAYMENT",
    )
    db.add(period)
    mem.invoice_id = inv.invoice_id
    db.flush()

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="MEMBERSHIP_RENEWAL_INITIATED",
        entity_type="MEMBERSHIP",
        entity_id=str(mem.membership_id),
        details={"user_code": acc.user_code, "invoice_number": inv.invoice_number},
    )
    db.commit()
    return {
        "membership_id": str(mem.membership_id),
        "period_id": str(period.period_id),
        "membership_status": mem.status,
        "renewal_status": period.status,
        "invoice_id": str(inv.invoice_id),
        "invoice_number": inv.invoice_number,
        "amount_minor": inv.amount_minor,
        "currency": inv.currency,
    }


@router.get("/credentials/{credential_ref}")
def get_credential(
    credential_ref: str,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("membership.read", "membership.manage", "digital_id.manage")):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    mem = _find_membership_by_ref(db, credential_ref)
    if mem is None:
        raise HTTPException(status_code=404, detail="Digital credential not found.")
    _resolve_scoped_account(db, auth, mem.user_code, allow_coach_self=True)
    return build_credential_payload(db, membership=mem, include_sensitive=True)


@router.get("/credentials/{credential_ref}/export")
def export_credential(
    credential_ref: str,
    format: Literal["pdf", "png"] = Query(default="pdf"),
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> Response:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("membership.read", "membership.manage", "digital_id.manage")):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    mem = _find_membership_by_ref(db, credential_ref)
    if mem is None:
        raise HTTPException(status_code=404, detail="Digital credential not found.")
    _resolve_scoped_account(db, auth, mem.user_code, allow_coach_self=True)

    card = db.scalar(select(DigitalCard).where(DigitalCard.membership_id == mem.membership_id))
    if card is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "CARD_NOT_ISSUED",
                "message": "Digital ID card is generated only after verified membership payment.",
            },
        )

    payload = build_credential_payload(db, membership=mem, include_sensitive=True)
    if format == "png":
        body = render_digital_card_png(payload)
        return Response(
            content=body,
            media_type="image/png",
            headers={
                "Content-Disposition": f'attachment; filename="IRSSPL-ID-{mem.user_code}.png"',
                "Cache-Control": "no-store",
            },
        )

    body = render_digital_card_pdf(payload)
    return Response(
        content=body,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="IRSSPL-ID-{mem.user_code}.pdf"',
            "Cache-Control": "no-store",
        },
    )


@router.post("/credentials/{credential_ref}/revoke")
def revoke_credential_endpoint(
    credential_ref: str,
    payload: CredentialRevokeRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("digital_id.manage",)):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    mem = _find_membership_by_ref(db, credential_ref)
    if mem is None:
        raise HTTPException(status_code=404, detail="Digital credential not found.")

    card = revoke_credential(
        db, membership=mem, reason=payload.reason, actor_account_id=auth.account.account_id
    )
    db.commit()
    return {
        "membership_id": str(mem.membership_id),
        "user_code": mem.user_code,
        "status": mem.status,
        "revoked_at": card.revoked_at.isoformat() if card and card.revoked_at else utcnow().isoformat(),
    }


@router.post("/credentials/verify-signed")
def verify_signed_offline_credential(
    payload: VerifySignedCredentialRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Verify HMAC-signed offline QR payload and cross-check live DB revocation without leaking private fields."""
    sig_ok, claims = verify_signed_card_payload(payload.signed_qr_payload, payload.qr_signature)
    if not sig_ok or claims is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_QR_SIGNATURE", "message": "QR signature verification failed."},
        )

    user_code = str(claims.get("user_code") or "")
    mem = db.scalar(select(Membership).where(Membership.user_code == user_code))
    card = (
        db.scalar(select(DigitalCard).where(DigitalCard.membership_id == mem.membership_id))
        if mem
        else None
    )

    live_status = mem.status if mem else "UNKNOWN"
    revoked_at = card.revoked_at if card else None
    valid_until_str = claims.get("valid_until")
    not_expired = True
    if valid_until_str:
        try:
            not_expired = date.fromisoformat(str(valid_until_str)) >= date.today()
        except ValueError:
            not_expired = False

    is_valid = sig_ok and live_status == "ACTIVE" and revoked_at is None and not_expired
    return {
        "signature_valid": sig_ok,
        "valid": is_valid,
        "user_code": user_code,
        "card_number": claims.get("card_number"),
        "member_type": claims.get("member_type"),
        "academy_name": mem.academy_name if mem else claims.get("academy_name"),
        "skate_type": mem.skate_type if mem else claims.get("skate_type"),
        "membership_status": live_status,
        "valid_until": mem.valid_until.isoformat() if mem and mem.valid_until else valid_until_str,
        "revoked_at": revoked_at.isoformat() if revoked_at else None,
        "last_synced_at": card.last_synced_at.isoformat() if card else None,
        "stale_warning": STALE_REVOCATION_WARNING,
    }

