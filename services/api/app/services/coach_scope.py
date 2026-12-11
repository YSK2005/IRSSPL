from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext
from app.core.security import utcnow
from app.models.admin_ops import Batch
from app.models.evt_res import EntryCoachAssociation, EventCoach
from app.models.org_mem import BatchEnrollment, CoachAssignment, PersonalCoachingAssignment
from app.models.registration import RegistrationApplication
from app.models.student_portal import EventEntry


def is_external_coach_context(auth: AuthContext) -> bool:
    return auth.role_code == "COACH" and (
        auth.account.status == "EXTERNAL_EVENT"
        or auth.account.user_code.startswith("EXT-CO-")
    )


def ensure_approved_coach(auth: AuthContext, db: Session) -> None:
    """Block unapproved instant-registered COACH and event-only external COACH accounts from internal ops."""
    if auth.role_code != "COACH":
        return

    if is_external_coach_context(auth):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "EXTERNAL_COACH_RESTRICTED",
                "message": "External coaches operate in event-restricted mode and cannot access internal academy, batch, or training records.",
            },
        )

    if auth.account.status == "ACTIVE":
        return

    approved_reg = db.scalar(
        select(RegistrationApplication).where(
            RegistrationApplication.person_id == auth.account.person_id,
            RegistrationApplication.application_type == "COACH",
            RegistrationApplication.status == "APPROVED",
        )
    )
    if approved_reg is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "COACH_APPROVAL_REQUIRED",
                "message": "Coach operational access requires Admin approval of background and credential verification.",
            },
        )


def get_coach_scope(db: Session, coach_user_code: str) -> tuple[set[str], set[str]]:
    """Return (assigned_batch_names, assigned_athlete_codes) for a coach (P1-05)."""
    assignment_batch_ids = list(
        db.scalars(
            select(CoachAssignment.batch_id).where(
                CoachAssignment.coach_user_code == coach_user_code,
                CoachAssignment.status == "ACTIVE",
            )
        ).all()
    )
    batch_stmt = select(Batch).where(Batch.status == "ACTIVE")
    if assignment_batch_ids:
        batch_stmt = batch_stmt.where(
            or_(
                Batch.coach_user_code == coach_user_code,
                Batch.batch_id.in_(assignment_batch_ids),
            )
        )
    else:
        batch_stmt = batch_stmt.where(Batch.coach_user_code == coach_user_code)

    batches = db.scalars(batch_stmt).all()
    batch_ids = [b.batch_id for b in batches]
    batch_names = {b.name for b in batches}

    athlete_codes: set[str] = set()
    if batch_ids:
        athlete_codes.update(
            db.scalars(
                select(BatchEnrollment.athlete_user_code).where(
                    BatchEnrollment.batch_id.in_(batch_ids),
                    BatchEnrollment.status == "ACTIVE",
                )
            ).all()
        )
    athlete_codes.update(
        db.scalars(
            select(PersonalCoachingAssignment.athlete_user_code).where(
                PersonalCoachingAssignment.coach_user_code == coach_user_code,
                PersonalCoachingAssignment.status == "ACTIVE",
            )
        ).all()
    )
    athlete_codes.update(
        db.scalars(
            select(EventEntry.athlete_user_code).where(
                EventEntry.coach_user_code == coach_user_code,
                EventEntry.byoc_status != "DECLINED",
            )
        ).all()
    )
    return batch_names, athlete_codes


def assert_coach_can_access_attendance(
    db: Session,
    auth: AuthContext,
    *,
    athlete_user_code: str,
    batch_name: str,
) -> None:
    ensure_approved_coach(auth, db)
    if auth.role_code != "COACH":
        return
    batch_names, athlete_codes = get_coach_scope(db, auth.account.user_code)
    if batch_name not in batch_names or athlete_user_code not in athlete_codes:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "COACH_SCOPE_FORBIDDEN",
                "message": "Coach is not assigned to this athlete or batch.",
            },
        )


def assert_coach_can_access_athlete(
    db: Session,
    auth: AuthContext,
    *,
    athlete_user_code: str,
) -> None:
    ensure_approved_coach(auth, db)
    if auth.role_code != "COACH":
        return
    _, athlete_codes = get_coach_scope(db, auth.account.user_code)
    if athlete_user_code not in athlete_codes:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "COACH_SCOPE_FORBIDDEN",
                "message": "Coach is not assigned to this athlete.",
            },
        )


def ensure_external_coach_event_scope(
    db: Session,
    auth: AuthContext,
    *,
    event_id,
    athlete_user_code: str | None = None,
) -> None:
    """Verify active event accreditation & associated athlete link for external coaches (7.17)."""
    if not is_external_coach_context(auth):
        return
    ec = db.scalar(
        select(EventCoach).where(
            EventCoach.event_id == event_id,
            EventCoach.coach_code == auth.account.user_code,
            EventCoach.credential_status == "ACTIVE",
        )
    )
    now = utcnow()
    if ec is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "EXTERNAL_COACH_RESTRICTED",
                "message": "External coach is not verified for this competition.",
            },
        )
    if ec.expires_at is not None:
        exp = ec.expires_at.replace(tzinfo=ec.expires_at.tzinfo or now.tzinfo)
        if exp <= now:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "EXTERNAL_CREDENTIAL_EXPIRED",
                    "message": "External coach credential has expired.",
                },
            )
    if athlete_user_code:
        direct_entry = db.scalar(
            select(EventEntry).where(
                EventEntry.event_id == event_id,
                EventEntry.athlete_user_code == athlete_user_code,
                EventEntry.coach_user_code == auth.account.user_code,
                EventEntry.byoc_status != "DECLINED",
            )
        )
        assoc_entry = db.scalar(
            select(EntryCoachAssociation)
            .join(EventEntry, EventEntry.entry_id == EntryCoachAssociation.entry_id)
            .where(
                EntryCoachAssociation.event_id == event_id,
                EntryCoachAssociation.event_coach_id == ec.event_coach_id,
                EntryCoachAssociation.confirmation_status != "DECLINED",
                EventEntry.athlete_user_code == athlete_user_code,
            )
        )
        if direct_entry is None and assoc_entry is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "EXTERNAL_COACH_RESTRICTED",
                    "message": "External coach access is restricted to associated event athletes.",
                },
            )
