from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.v1.registration import _link_person_photo, resolve_person_photo_url
from app.core.deps import AuthContext, require_roles
from app.db.session import get_db
from app.models.admin_ops import Competition, CompetitionResult, Invoice
from app.models.iam import Account, Person
from app.models.org_mem import AthleteAcademyProfile
from app.models.registration import GuardianLink, RegistrationApplication
from app.models.safe_lea import ActivityRestriction
from app.models.student_portal import (
    AttendanceRecord,
    ConsentPreference,
    EventEntry,
    LeaveRequest,
    Membership,
    TimingRecord,
)
from app.models.superadmin import Academy
from app.services.card_export_service import STALE_REVOCATION_WARNING
from app.services.iam_service import record_audit
from app.services.org_mem_service import build_credential_payload

router = APIRouter(prefix="/student", tags=["student"])


class LeaveRequestCreate(BaseModel):
    from_date: date
    to_date: date
    reason: str = Field(min_length=3, max_length=300)


class EventEntryCreate(BaseModel):
    category: str = Field(min_length=2, max_length=80)
    coach_user_code: str | None = Field(default=None, max_length=32)


class ConsentUpdateRequest(BaseModel):
    media_consent: bool
    marketing_consent: bool


def _linked_children_accounts(db: Session, auth: AuthContext) -> list[tuple[Account, Person]]:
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
        return []
    person_ids = [gl.athlete_person_id for gl in links]
    rows = db.execute(
        select(Account, Person)
        .join(Person, Account.person_id == Person.person_id)
        .where(Account.person_id.in_(person_ids))
    ).all()
    return [(acc, per) for acc, per in rows]


def _resolve_target_account(
    db: Session, auth: AuthContext, target_user_code: str | None
) -> tuple[Account, Person]:
    if not target_user_code or target_user_code.strip() == auth.account.user_code:
        auth_person = db.get(Person, auth.account.person_id)
        assert auth_person is not None
        return auth.account, auth_person

    desired = target_user_code.strip()
    if auth.role_code in ("ADMIN", "SUPER_ADMIN"):
        row = db.execute(
            select(Account, Person)
            .join(Person, Account.person_id == Person.person_id)
            .where(Account.user_code == desired)
        ).first()
        if row is None:
            raise HTTPException(status_code=404, detail="Target student account not found.")
        return row[0], row[1]

    for child_acc, child_person in _linked_children_accounts(db, auth):
        if child_acc.user_code == desired:
            return child_acc, child_person

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={"code": "RECORD_SCOPE_DENIED", "message": "Access denied for target user_code."},
    )


@router.get("/children")
def list_accessible_profiles(
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, str]]:
    auth_person = db.get(Person, auth.account.person_id)
    profiles = [
        {
            "user_code": auth.account.user_code,
            "full_name": auth_person.full_name if auth_person else auth.account.user_code,
            "relationship": "SELF",
        }
    ]
    seen = {auth.account.user_code}
    for child_acc, child_person in _linked_children_accounts(db, auth):
        if child_acc.user_code not in seen:
            seen.add(child_acc.user_code)
            profiles.append(
                {
                    "user_code": child_acc.user_code,
                    "full_name": child_person.full_name,
                    "relationship": "WARD",
                }
            )
    return profiles


@router.get("/profile")
def get_student_profile(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, person = _resolve_target_account(db, auth, target_user_code)
    reg = db.scalar(
        select(RegistrationApplication)
        .where(RegistrationApplication.person_id == person.person_id)
        .order_by(RegistrationApplication.created_at.desc())
    )
    athlete_prof = db.scalar(
        select(AthleteAcademyProfile).where(AthleteAcademyProfile.user_code == acc.user_code)
    )
    primary_academy_name: str | None = None
    if athlete_prof and athlete_prof.primary_academy_id:
        acad = db.get(Academy, athlete_prof.primary_academy_id)
        if acad:
            primary_academy_name = acad.name
    return {
        "user_code": acc.user_code,
        "full_name": person.full_name,
        "email": person.email,
        "mobile": person.mobile,
        "account_status": acc.status,
        "skate_type": (athlete_prof.skate_type if athlete_prof else None) or (reg.skate_type if reg else None),
        "skill_level": (athlete_prof.skill_level if athlete_prof else None) or (reg.skill_level if reg else None),
        "academy_preference": primary_academy_name or (reg.academy_preference if reg else None),
        "primary_academy_id": str(athlete_prof.primary_academy_id) if athlete_prof and athlete_prof.primary_academy_id else None,
        "blood_group": reg.blood_group if reg else None,
        "dob": reg.dob.isoformat() if reg else None,
        "address": reg.address if reg else None,
        "pin_code": reg.pin_code if reg else None,
        "photo_url": resolve_person_photo_url(person.person_id),
    }


class StudentProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    mobile: str = Field(min_length=8, max_length=32)
    address: str | None = Field(default=None, max_length=500)
    pin_code: str | None = Field(default=None, max_length=16)
    photo_id: str | None = Field(default=None, max_length=64)


@router.patch("/profile")
def update_student_profile(
    payload: StudentProfileUpdateRequest,
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, person = _resolve_target_account(db, auth, target_user_code)
    person.full_name = payload.full_name.strip()
    person.mobile = payload.mobile.strip()

    reg = db.scalar(
        select(RegistrationApplication)
        .where(RegistrationApplication.person_id == person.person_id)
        .order_by(RegistrationApplication.created_at.desc())
    )
    if reg is not None:
        reg.full_name = person.full_name
        reg.mobile = person.mobile
        if payload.address is not None and payload.address.strip():
            reg.address = payload.address.strip()
        if payload.pin_code is not None and payload.pin_code.strip():
            reg.pin_code = payload.pin_code.strip()

    if payload.photo_id:
        _link_person_photo(person.person_id, payload.photo_id)

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="STUDENT_PROFILE_UPDATED",
        entity_type="ACCOUNT",
        entity_id=acc.user_code,
        details={"full_name": person.full_name},
    )
    db.commit()
    return {
        "user_code": acc.user_code,
        "full_name": person.full_name,
        "mobile": person.mobile,
        "address": reg.address if reg else payload.address,
        "pin_code": reg.pin_code if reg else payload.pin_code,
        "photo_url": resolve_person_photo_url(person.person_id),
    }


@router.get("/membership")
def get_student_membership(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, person = _resolve_target_account(db, auth, target_user_code)
    mem = db.scalar(select(Membership).where(Membership.user_code == acc.user_code))
    if mem is None:
        return {
            "membership_id": None,
            "card_id": None,
            "user_code": acc.user_code,
            "full_name": person.full_name,
            "member_type": "STUDENT",
            "status": "PENDING_PAYMENT",
            "card_number": None,
            "academy_name": None,
            "skate_type": None,
            "valid_from": None,
            "valid_until": None,
            "invoice_id": None,
            "verify_url": None,
            "signed_qr_payload": None,
            "qr_signature": None,
            "physical_card_requested": False,
            "issued_at": None,
            "expires_at": None,
            "revoked_at": None,
            "revocation_reason": None,
            "last_synced_at": None,
            "stale_warning": STALE_REVOCATION_WARNING,
            "periods": [],
            "dob": None,
            "blood_group": None,
        }
    return build_credential_payload(db, membership=mem, include_sensitive=True)


@router.get("/training")
def get_student_training(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, _ = _resolve_target_account(db, auth, target_user_code)
    att = db.scalars(
        select(AttendanceRecord)
        .where(AttendanceRecord.user_code == acc.user_code)
        .order_by(AttendanceRecord.session_date.desc())
    ).all()
    leaves = db.scalars(
        select(LeaveRequest)
        .where(LeaveRequest.user_code == acc.user_code)
        .order_by(LeaveRequest.created_at.desc())
    ).all()
    present = sum(1 for a in att if a.status == "PRESENT")
    pct = round((present / len(att)) * 100, 1) if att else 100.0
    return {
        "attendance_percentage": pct,
        "attendance": [
            {
                "attendance_id": str(a.attendance_id),
                "batch_name": a.batch_name,
                "session_date": a.session_date.isoformat(),
                "status": a.status,
                "notes": a.notes,
            }
            for a in att
        ],
        "leave_requests": [
            {
                "leave_id": str(lv.leave_id),
                "from_date": lv.from_date.isoformat(),
                "to_date": lv.to_date.isoformat(),
                "reason": lv.reason,
                "status": lv.status,
            }
            for lv in leaves
        ],
    }


@router.post("/leave-requests", status_code=status.HTTP_201_CREATED)
def submit_leave_request(
    payload: LeaveRequestCreate,
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if payload.to_date < payload.from_date:
        raise HTTPException(status_code=422, detail="to_date cannot be before from_date.")
    acc, _ = _resolve_target_account(db, auth, target_user_code)
    lv = LeaveRequest(
        user_code=acc.user_code,
        from_date=payload.from_date,
        to_date=payload.to_date,
        reason=payload.reason.strip(),
        status="PENDING",
    )
    db.add(lv)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="LEAVE_REQUEST_SUBMITTED",
        entity_type="LEAVE_REQUEST",
        entity_id=str(lv.leave_id),
        details={"user_code": acc.user_code},
    )
    db.commit()
    return {"leave_id": str(lv.leave_id), "status": lv.status}


@router.get("/analytics")
def get_student_analytics(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, _ = _resolve_target_account(db, auth, target_user_code)
    timings = db.scalars(
        select(TimingRecord)
        .where(TimingRecord.user_code == acc.user_code)
        .order_by(TimingRecord.recorded_at.desc())
    ).all()
    official_results = db.scalars(
        select(CompetitionResult)
        .where(CompetitionResult.athlete_code == acc.user_code)
        .order_by(CompetitionResult.created_at.desc())
    ).all()
    return {
        "training_timings": [
            {
                "timing_id": str(t.timing_id),
                "session_label": t.session_label,
                "distance_m": t.distance_m,
                "elapsed_ms": t.elapsed_ms,
                "is_official": t.is_official,
                "recorded_at": t.recorded_at.isoformat(),
            }
            for t in timings
        ],
        "official_results": [
            {
                "result_id": str(r.result_id),
                "category": r.category,
                "position": r.position,
                "official_time_ms": r.official_time_ms,
                "points": r.points,
                "result_status": r.result_status,
            }
            for r in official_results
        ],
    }


@router.get("/competitions")
def list_student_competitions(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, _ = _resolve_target_account(db, auth, target_user_code)
    comps = db.scalars(select(Competition).order_by(Competition.starts_at.asc())).all()
    entries = db.scalars(
        select(EventEntry)
        .where(EventEntry.athlete_user_code == acc.user_code)
        .order_by(EventEntry.created_at.desc())
    ).all()
    return {
        "competitions": [
            {
                "event_id": str(c.event_id),
                "event_code": c.event_code,
                "title": c.title,
                "venue": c.venue,
                "starts_at": c.starts_at.isoformat(),
                "status": c.status,
            }
            for c in comps
        ],
        "my_entries": [
            {
                "entry_id": str(e.entry_id),
                "event_id": str(e.event_id),
                "event_code": e.event_code,
                "category": e.category,
                "coach_user_code": e.coach_user_code,
                "byoc_status": e.byoc_status,
                "status": e.status,
            }
            for e in entries
        ],
    }


@router.post("/competitions/{event_id}/enter", status_code=status.HTTP_201_CREATED)
def enter_competition(
    event_id: str,
    payload: EventEntryCreate,
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    comp = db.get(Competition, eid)
    if comp is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    acc, _ = _resolve_target_account(db, auth, target_user_code)
    active_rest = db.scalar(
        select(ActivityRestriction).where(
            ActivityRestriction.athlete_user_code == acc.user_code,
            ActivityRestriction.status == "ACTIVE",
        )
    )
    if active_rest is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "SAFETY_RESTRICTION_ACTIVE",
                "message": f"Competition entry blocked due to active safety restriction: {active_rest.reason}",
            },
        )
    coach_code = payload.coach_user_code.strip() if payload.coach_user_code else None
    byoc_status = "PENDING_COACH" if coach_code else "NONE"

    entry = EventEntry(
        event_id=comp.event_id,
        event_code=comp.event_code,
        athlete_user_code=acc.user_code,
        category=payload.category.strip(),
        coach_user_code=coach_code,
        byoc_status=byoc_status,
        status="ENTERED",
    )
    db.add(entry)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EVENT_ENTRY_CREATED",
        entity_type="EVENT_ENTRY",
        entity_id=str(entry.entry_id),
        details={
            "event_code": comp.event_code,
            "athlete_user_code": acc.user_code,
            "coach_user_code": coach_code,
        },
    )
    db.commit()
    return {
        "entry_id": str(entry.entry_id),
        "event_code": entry.event_code,
        "byoc_status": entry.byoc_status,
        "status": entry.status,
    }


@router.get("/invoices")
def list_student_invoices(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    acc, person = _resolve_target_account(db, auth, target_user_code)
    rows = db.scalars(
        select(Invoice)
        .where(or_(Invoice.user_code == acc.user_code, Invoice.person_email == (person.email or "")))
        .order_by(Invoice.created_at.desc())
    ).all()
    return [
        {
            "invoice_id": str(i.invoice_id),
            "invoice_number": i.invoice_number,
            "description": i.description,
            "amount_minor": i.amount_minor,
            "currency": i.currency,
            "status": i.status,
            "payment_ref": i.payment_ref,
        }
        for i in rows
    ]


@router.get("/consent")
def get_student_consent(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, _ = _resolve_target_account(db, auth, target_user_code)
    pref = db.scalar(select(ConsentPreference).where(ConsentPreference.user_code == acc.user_code))
    if pref is None:
        return {
            "user_code": acc.user_code,
            "media_consent": False,
            "marketing_consent": False,
            "policy_version": "v1.1",
        }
    return {
        "user_code": acc.user_code,
        "media_consent": pref.media_consent,
        "marketing_consent": pref.marketing_consent,
        "policy_version": pref.policy_version,
    }


@router.put("/consent")
def update_student_consent(
    payload: ConsentUpdateRequest,
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc, _ = _resolve_target_account(db, auth, target_user_code)
    pref = db.scalar(select(ConsentPreference).where(ConsentPreference.user_code == acc.user_code))
    if pref is None:
        pref = ConsentPreference(
            user_code=acc.user_code,
            media_consent=payload.media_consent,
            marketing_consent=payload.marketing_consent,
        )
        db.add(pref)
    else:
        pref.media_consent = payload.media_consent
        pref.marketing_consent = payload.marketing_consent

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="CONSENT_UPDATED",
        entity_type="CONSENT_PREFERENCE",
        entity_id=acc.user_code,
        details={
            "media_consent": payload.media_consent,
            "marketing_consent": payload.marketing_consent,
        },
    )
    db.commit()
    return {
        "user_code": acc.user_code,
        "media_consent": pref.media_consent,
        "marketing_consent": pref.marketing_consent,
        "policy_version": pref.policy_version,
    }
