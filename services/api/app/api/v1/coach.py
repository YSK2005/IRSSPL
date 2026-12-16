from __future__ import annotations

import uuid
from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, require_roles
from app.db.session import get_db
from app.models.admin_ops import Batch, Competition, CompetitionResult, Invoice
from app.models.coach_portal import CoachLap, PerformanceAssessment
from app.models.com_prv_off import Notification
from app.models.iam import Account, Person
from app.models.org_mem import BatchEnrollment, CoachAssignment
from app.models.registration import RegistrationApplication
from app.models.safe_lea import ActivityRestriction, MedicalProfile
from app.models.student_portal import AttendanceRecord, EventEntry, TimingRecord
from app.services.coach_scope import (
    assert_coach_can_access_athlete,
    assert_coach_can_access_attendance,
    ensure_approved_coach,
    ensure_external_coach_event_scope,
    get_coach_scope,
    is_external_coach_context,
)
from app.services.iam_service import record_audit

router = APIRouter(prefix="/coach", tags=["coach"])


class MarkAttendanceRequest(BaseModel):
    user_code: str = Field(min_length=4, max_length=32)
    batch_name: str = Field(min_length=2, max_length=120)
    session_date: date
    status: Literal["PRESENT", "ABSENT", "LATE"] = "PRESENT"
    notes: str | None = Field(default=None, max_length=240)


class LapInput(BaseModel):
    lap_number: int = Field(ge=1, le=200)
    duration_ms: int = Field(ge=10, le=3_600_000)
    distance_m: int = Field(ge=10, le=100_000)


class RecordTimingRequest(BaseModel):
    athlete_user_code: str = Field(min_length=4, max_length=32)
    session_label: str = Field(min_length=2, max_length=120)
    distance_m: int = Field(ge=10, le=100_000)
    elapsed_ms: int = Field(ge=10, le=3_600_000)
    laps: list[LapInput] = Field(default_factory=list)


class CreateAssessmentRequest(BaseModel):
    athlete_user_code: str = Field(min_length=4, max_length=32)
    goal: str = Field(min_length=3, max_length=200)
    feedback: str = Field(min_length=3, max_length=1000)
    rating: int = Field(ge=1, le=10)


class ByocRespondRequest(BaseModel):
    decision: Literal["COACH_CONFIRMED", "DECLINED"]


class BatchScheduleNoticeRequest(BaseModel):
    notice_type: Literal["RESCHEDULE", "CANCEL", "SUBSTITUTE_REQUEST"]
    session_date: date
    details: str = Field(min_length=3, max_length=300)


@router.get("/overview")
def get_coach_overview(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    restricted_mode = is_external_coach_context(auth)
    reg = db.scalar(
        select(RegistrationApplication)
        .where(
            RegistrationApplication.person_id == auth.account.person_id,
            RegistrationApplication.application_type == "COACH",
        )
        .order_by(RegistrationApplication.created_at.desc())
    )
    assigned_batches = 0
    if not restricted_mode:
        assigned_batch_ids = set(
            db.scalars(
                select(Batch.batch_id).where(
                    Batch.coach_user_code == auth.account.user_code,
                    Batch.status == "ACTIVE",
                )
            ).all()
        ) | set(
            db.scalars(
                select(CoachAssignment.batch_id).where(
                    CoachAssignment.coach_user_code == auth.account.user_code,
                    CoachAssignment.status == "ACTIVE",
                )
            ).all()
        )
        assigned_batches = len(assigned_batch_ids)
    pending_byoc = (
        db.scalar(
            select(func.count(EventEntry.entry_id)).where(
                EventEntry.coach_user_code == auth.account.user_code,
                EventEntry.byoc_status == "PENDING_COACH",
            )
        )
        or 0
    )
    assessments_count = (
        0
        if restricted_mode
        else (
            db.scalar(
                select(func.count(PerformanceAssessment.assessment_id)).where(
                    PerformanceAssessment.coach_user_code == auth.account.user_code
                )
            )
            or 0
        )
    )
    return {
        "user_code": auth.account.user_code,
        "account_status": auth.account.status,
        "restricted_mode": restricted_mode,
        "verification_status": (
            "EXTERNAL_EVENT_VERIFIED"
            if restricted_mode
            else (reg.status if reg else "VERIFIED")
        ),
        "assigned_batches": assigned_batches,
        "pending_byoc": pending_byoc,
        "assessments_count": assessments_count,
    }


@router.get("/batches")
def list_assigned_batches(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    ensure_approved_coach(auth, db)
    stmt = select(Batch).where(Batch.status == "ACTIVE").order_by(Batch.created_at.desc())
    if auth.role_code == "COACH":
        assigned_ids = db.scalars(
            select(CoachAssignment.batch_id).where(
                CoachAssignment.coach_user_code == auth.account.user_code,
                CoachAssignment.status == "ACTIVE",
            )
        ).all()
        if assigned_ids:
            stmt = stmt.where(
                or_(
                    Batch.coach_user_code == auth.account.user_code,
                    Batch.batch_id.in_(assigned_ids),
                )
            )
        else:
            stmt = stmt.where(Batch.coach_user_code == auth.account.user_code)
    rows = db.scalars(stmt).all()
    return [
        {
            "batch_id": str(b.batch_id),
            "name": b.name,
            "category": b.category,
            "schedule_summary": b.schedule_summary,
            "capacity": b.capacity,
            "coach_user_code": b.coach_user_code,
        }
        for b in rows
    ]


@router.get("/students")
def list_assigned_students(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    ensure_approved_coach(auth, db)
    _, assigned_codes = get_coach_scope(db, auth.account.user_code)
    if not assigned_codes:
        return []
    rows = db.execute(
        select(Account, Person)
        .join(Person, Person.person_id == Account.person_id)
        .where(Account.user_code.in_(sorted(assigned_codes)))
        .order_by(Person.full_name.asc())
    ).all()
    enroll_rows = db.execute(
        select(BatchEnrollment.user_code, Batch.name)
        .join(Batch, Batch.batch_id == BatchEnrollment.batch_id)
        .where(
            BatchEnrollment.user_code.in_(sorted(assigned_codes)),
            BatchEnrollment.status == "ACTIVE",
        )
    ).all()
    batch_map: dict[str, list[str]] = {}
    for u_code, b_name in enroll_rows:
        batch_map.setdefault(u_code, [])
        if b_name not in batch_map[u_code]:
            batch_map[u_code].append(b_name)
    return [
        {
            "user_code": acc.user_code,
            "full_name": person.full_name,
            "status": acc.status,
            "batch_names": batch_map.get(acc.user_code, []),
        }
        for acc, person in rows
    ]


class RecordWinRequest(BaseModel):
    athlete_user_code: str = Field(min_length=4, max_length=64)
    event_id: str
    category: str = Field(min_length=2, max_length=80)
    position: int = Field(ge=1, le=999)
    official_time_ms: int = Field(ge=100, le=3_600_000)
    points: int = Field(default=0, ge=0, le=10000)


@router.get("/wins")
def list_coach_wins(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_approved_coach(auth, db)
    _, assigned_codes = get_coach_scope(db, auth.account.user_code)
    comps = db.scalars(select(Competition).order_by(Competition.starts_at.desc())).all()
    wins = (
        db.scalars(
            select(CompetitionResult)
            .where(CompetitionResult.athlete_code.in_(sorted(assigned_codes)))
            .order_by(CompetitionResult.created_at.desc())
        ).all()
        if assigned_codes
        else []
    )
    comp_map = {str(c.event_id): c for c in comps}
    return {
        "competitions": [
            {
                "event_id": str(c.event_id),
                "event_code": c.event_code,
                "title": c.title,
            }
            for c in comps
        ],
        "wins": [
            {
                "result_id": str(w.result_id),
                "event_id": str(w.event_id),
                "event_code": comp_map[str(w.event_id)].event_code if str(w.event_id) in comp_map else "",
                "event_title": comp_map[str(w.event_id)].title if str(w.event_id) in comp_map else "",
                "athlete_code": w.athlete_code,
                "athlete_name": w.athlete_name,
                "category": w.category,
                "position": w.position,
                "official_time_ms": w.official_time_ms,
                "points": w.points,
                "result_status": w.result_status,
                "created_at": w.created_at.isoformat(),
            }
            for w in wins
        ],
    }


@router.post("/wins", status_code=status.HTTP_201_CREATED)
def record_coach_win(
    payload: RecordWinRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_approved_coach(auth, db)
    assert_coach_can_access_athlete(db, auth, athlete_user_code=payload.athlete_user_code)
    try:
        eid = uuid.UUID(payload.event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    comp = db.get(Competition, eid)
    if comp is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    row = db.execute(
        select(Account, Person)
        .join(Person, Person.person_id == Account.person_id)
        .where(Account.user_code == payload.athlete_user_code)
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Athlete not found.")
    _, person = row

    res = CompetitionResult(
        event_id=comp.event_id,
        athlete_code=payload.athlete_user_code,
        athlete_name=person.full_name,
        category=payload.category.strip(),
        position=payload.position,
        official_time_ms=payload.official_time_ms,
        points=payload.points,
        result_status="FINAL",
        qualification_confirmed=True,
        confirmed_by_account_id=auth.account.account_id,
    )
    db.add(res)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="COACH_WIN_LOGGED",
        entity_type="COMPETITION_RESULT",
        entity_id=str(res.result_id),
        details={
            "athlete_code": res.athlete_code,
            "event_code": comp.event_code,
            "position": res.position,
        },
    )
    db.commit()
    return {
        "result_id": str(res.result_id),
        "athlete_code": res.athlete_code,
        "position": res.position,
    }


@router.get("/invoices")
def list_coach_invoices(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    person = db.get(Person, auth.account.person_id)
    email = (person.email or "") if person else ""
    rows = db.scalars(
        select(Invoice)
        .where(
            or_(
                Invoice.user_code == auth.account.user_code,
                Invoice.person_email == email if email else Invoice.user_code == auth.account.user_code,
            )
        )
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


@router.get("/attendance")
def list_coach_attendance(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    ensure_approved_coach(auth, db)
    stmt = select(AttendanceRecord)
    if auth.role_code == "COACH":
        batch_names, athlete_codes = get_coach_scope(db, auth.account.user_code)
        if not batch_names or not athlete_codes:
            return []
        stmt = stmt.where(
            AttendanceRecord.batch_name.in_(batch_names),
            AttendanceRecord.user_code.in_(athlete_codes),
        )
    rows = db.scalars(stmt.order_by(AttendanceRecord.session_date.desc()).limit(50)).all()
    return [
        {
            "attendance_id": str(a.attendance_id),
            "user_code": a.user_code,
            "batch_name": a.batch_name,
            "session_date": a.session_date.isoformat(),
            "status": a.status,
            "notes": a.notes,
        }
        for a in rows
    ]


@router.post("/attendance", status_code=status.HTTP_201_CREATED)
def mark_attendance(
    payload: MarkAttendanceRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    target_user = payload.user_code.strip()
    target_batch = payload.batch_name.strip()
    assert_coach_can_access_attendance(
        db,
        auth,
        athlete_user_code=target_user,
        batch_name=target_batch,
    )
    existing = db.scalar(
        select(AttendanceRecord).where(
            AttendanceRecord.user_code == target_user,
            AttendanceRecord.batch_name == target_batch,
            AttendanceRecord.session_date == payload.session_date,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Attendance already recorded for this athlete, batch, and date.",
        )

    rec = AttendanceRecord(
        user_code=payload.user_code.strip(),
        batch_name=payload.batch_name.strip(),
        session_date=payload.session_date,
        status=payload.status,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(rec)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ATTENDANCE_MARKED",
        entity_type="ATTENDANCE",
        entity_id=str(rec.attendance_id),
        details={"user_code": rec.user_code, "status": rec.status},
    )
    db.commit()
    return {"attendance_id": str(rec.attendance_id), "status": rec.status}


@router.get("/timings")
def list_coach_timings(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    ensure_approved_coach(auth, db)
    stmt = select(TimingRecord).where(TimingRecord.is_official.is_(False))
    if auth.role_code == "COACH":
        _, athlete_codes = get_coach_scope(db, auth.account.user_code)
        if not athlete_codes:
            return []
        stmt = stmt.where(TimingRecord.user_code.in_(athlete_codes))
    rows = db.scalars(stmt.order_by(TimingRecord.recorded_at.desc()).limit(50)).all()
    return [
        {
            "timing_id": str(t.timing_id),
            "user_code": t.user_code,
            "session_label": t.session_label,
            "distance_m": t.distance_m,
            "elapsed_ms": t.elapsed_ms,
            "recorded_at": t.recorded_at.isoformat(),
        }
        for t in rows
    ]


@router.post("/timings", status_code=status.HTTP_201_CREATED)
def record_training_timing(
    payload: RecordTimingRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    assert_coach_can_access_athlete(
        db,
        auth,
        athlete_user_code=payload.athlete_user_code.strip(),
    )
    rec = TimingRecord(
        user_code=payload.athlete_user_code.strip(),
        session_label=payload.session_label.strip(),
        distance_m=payload.distance_m,
        elapsed_ms=payload.elapsed_ms,
        is_official=False,
    )
    db.add(rec)
    db.flush()

    for lap in payload.laps:
        db.add(
            CoachLap(
                timing_id=rec.timing_id,
                lap_number=lap.lap_number,
                duration_ms=lap.duration_ms,
                distance_m=lap.distance_m,
            )
        )

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TRAINING_TIMING_RECORDED",
        entity_type="TIMING_RECORD",
        entity_id=str(rec.timing_id),
        details={
            "athlete_user_code": rec.user_code,
            "elapsed_ms": rec.elapsed_ms,
            "laps": len(payload.laps),
        },
    )
    db.commit()
    return {"timing_id": str(rec.timing_id), "elapsed_ms": rec.elapsed_ms, "is_official": False}


@router.get("/assessments")
def list_assessments(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    ensure_approved_coach(auth, db)
    stmt = select(PerformanceAssessment).order_by(PerformanceAssessment.created_at.desc())
    if auth.role_code == "COACH":
        stmt = stmt.where(PerformanceAssessment.coach_user_code == auth.account.user_code)
    rows = db.scalars(stmt).all()
    return [
        {
            "assessment_id": str(a.assessment_id),
            "athlete_user_code": a.athlete_user_code,
            "coach_user_code": a.coach_user_code,
            "goal": a.goal,
            "feedback": a.feedback,
            "rating": a.rating,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]


@router.post("/assessments", status_code=status.HTTP_201_CREATED)
def create_assessment(
    payload: CreateAssessmentRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    assert_coach_can_access_athlete(
        db,
        auth,
        athlete_user_code=payload.athlete_user_code.strip(),
    )
    rec = PerformanceAssessment(
        athlete_user_code=payload.athlete_user_code.strip(),
        coach_user_code=auth.account.user_code,
        goal=payload.goal.strip(),
        feedback=payload.feedback.strip(),
        rating=payload.rating,
    )
    db.add(rec)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ASSESSMENT_CREATED",
        entity_type="PERFORMANCE_ASSESSMENT",
        entity_id=str(rec.assessment_id),
        details={"athlete_user_code": rec.athlete_user_code, "rating": rec.rating},
    )
    db.commit()
    return {"assessment_id": str(rec.assessment_id), "rating": rec.rating}


@router.get("/byoc-requests")
def list_byoc_requests(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(EventEntry).where(EventEntry.coach_user_code.is_not(None))
    if auth.role_code == "COACH":
        stmt = stmt.where(EventEntry.coach_user_code == auth.account.user_code)
    rows = db.scalars(stmt.order_by(EventEntry.created_at.desc())).all()
    return [
        {
            "entry_id": str(e.entry_id),
            "event_code": e.event_code,
            "athlete_user_code": e.athlete_user_code,
            "category": e.category,
            "coach_user_code": e.coach_user_code,
            "byoc_status": e.byoc_status,
        }
        for e in rows
    ]


@router.post("/byoc-requests/{entry_id}/respond")
def respond_byoc_request(
    entry_id: str,
    payload: ByocRespondRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if not is_external_coach_context(auth):
        ensure_approved_coach(auth, db)
    try:
        eid = uuid.UUID(entry_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="BYOC entry not found.") from exc
    entry = db.get(EventEntry, eid)
    if entry is None:
        raise HTTPException(status_code=404, detail="BYOC entry not found.")
    if is_external_coach_context(auth):
        ensure_external_coach_event_scope(
            db, auth, event_id=entry.event_id, athlete_user_code=entry.athlete_user_code
        )

    if auth.role_code == "COACH" and entry.coach_user_code != auth.account.user_code:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only respond to BYOC requests naming your Coach User ID.",
        )

    entry.byoc_status = payload.decision
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="BYOC_COACH_RESPONDED",
        entity_type="EVENT_ENTRY",
        entity_id=str(entry.entry_id),
        details={"decision": payload.decision},
    )
    db.commit()
    return {"entry_id": str(entry.entry_id), "byoc_status": entry.byoc_status}


@router.get("/students/{athlete_user_code}/emergency-medical")
def get_scoped_athlete_emergency_medical(
    athlete_user_code: str,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Need-to-know emergency & safety clearance view for assigned coach (excludes clinical notes)."""
    code = athlete_user_code.strip()
    if auth.role_code == "COACH":
        assert_coach_can_access_athlete(db, auth, athlete_user_code=code)

    med = db.scalar(select(MedicalProfile).where(MedicalProfile.athlete_user_code == code))
    restriction = db.scalar(
        select(ActivityRestriction)
        .where(
            ActivityRestriction.athlete_user_code == code,
            ActivityRestriction.status == "ACTIVE",
        )
        .order_by(ActivityRestriction.created_at.desc())
    )
    return {
        "athlete_user_code": code,
        "blood_group": med.blood_group if med else None,
        "allergies": med.allergies if med else None,
        "emergency_contact_name": med.emergency_contact_name if med else "Not on file",
        "emergency_contact_phone": med.emergency_contact_phone if med else "-",
        "fitness_declared": med.fitness_declared if med else False,
        "clearance_status": med.clearance_status if med else "PENDING_REVIEW",
        "active_restriction_reason": restriction.reason if restriction else None,
    }


@router.post("/batches/{batch_id}/schedule-notice", status_code=status.HTTP_201_CREATED)
def send_batch_schedule_notice(
    batch_id: str,
    payload: BatchScheduleNoticeRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if not is_external_coach_context(auth):
        ensure_approved_coach(auth, db)
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="External coaches cannot manage internal academy batch schedules.",
        )
    try:
        bid = uuid.UUID(batch_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Batch not found.") from exc
    batch = db.get(Batch, bid)
    if batch is None:
        raise HTTPException(status_code=404, detail="Batch not found.")

    if auth.role_code == "COACH":
        has_assignment = (
            batch.coach_user_code == auth.account.user_code
            or db.scalar(
                select(CoachAssignment).where(
                    CoachAssignment.batch_id == batch.batch_id,
                    CoachAssignment.coach_user_code == auth.account.user_code,
                    CoachAssignment.status == "ACTIVE",
                )
            )
            is not None
        )
        if not has_assignment:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not assigned to this batch.",
            )

    enrollments = db.scalars(
        select(BatchEnrollment).where(
            BatchEnrollment.batch_id == batch.batch_id,
            BatchEnrollment.status == "ACTIVE",
        )
    ).all()
    notified_count = 0
    for p in enrollments:
        athlete_acc = db.scalar(select(Account).where(Account.user_code == p.athlete_user_code))
        if athlete_acc is None:
            continue
        db.add(
            Notification(
                account_id=athlete_acc.account_id,
                user_code=athlete_acc.user_code,
                channel="IN_APP",
                event_key=f"batch_notice:{batch.batch_id}:{uuid.uuid4().hex[:8]}",
                title=f"{batch.name}: {payload.notice_type.replace('_', ' ')} ({payload.session_date.isoformat()})",
                message=payload.details.strip(),
                status="DELIVERED",
            )
        )
        notified_count += 1
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="BATCH_SCHEDULE_NOTICE",
        entity_type="BATCH",
        entity_id=str(batch.batch_id),
        details={
            "notice_type": payload.notice_type,
            "session_date": payload.session_date.isoformat(),
            "notified_athletes": notified_count,
        },
    )
    db.commit()
    return {
        "batch_id": str(batch.batch_id),
        "batch_name": batch.name,
        "notice_type": payload.notice_type,
        "session_date": payload.session_date.isoformat(),
        "notified_athletes_count": notified_count,
    }
