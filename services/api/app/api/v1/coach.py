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
from app.models.admin_ops import Batch
from app.models.coach_portal import CoachLap, PerformanceAssessment
from app.models.org_mem import CoachAssignment
from app.models.registration import RegistrationApplication
from app.models.student_portal import AttendanceRecord, EventEntry, TimingRecord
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


@router.get("/overview")
def get_coach_overview(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    reg = db.scalar(
        select(RegistrationApplication)
        .where(
            RegistrationApplication.person_id == auth.account.person_id,
            RegistrationApplication.application_type == "COACH",
        )
        .order_by(RegistrationApplication.created_at.desc())
    )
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
        db.scalar(
            select(func.count(PerformanceAssessment.assessment_id)).where(
                PerformanceAssessment.coach_user_code == auth.account.user_code
            )
        )
        or 0
    )
    return {
        "user_code": auth.account.user_code,
        "account_status": auth.account.status,
        "verification_status": reg.status if reg else "VERIFIED",
        "assigned_batches": assigned_batches,
        "pending_byoc": pending_byoc,
        "assessments_count": assessments_count,
    }


@router.get("/batches")
def list_assigned_batches(
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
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


@router.get("/attendance")
def list_coach_attendance(
    _auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(AttendanceRecord).order_by(AttendanceRecord.session_date.desc()).limit(50)
    ).all()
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
    existing = db.scalar(
        select(AttendanceRecord).where(
            AttendanceRecord.user_code == payload.user_code.strip(),
            AttendanceRecord.batch_name == payload.batch_name.strip(),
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
    _auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(TimingRecord)
        .where(TimingRecord.is_official.is_(False))
        .order_by(TimingRecord.recorded_at.desc())
        .limit(50)
    ).all()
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
    try:
        eid = uuid.UUID(entry_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="BYOC entry not found.") from exc
    entry = db.get(EventEntry, eid)
    if entry is None:
        raise HTTPException(status_code=404, detail="BYOC entry not found.")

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
