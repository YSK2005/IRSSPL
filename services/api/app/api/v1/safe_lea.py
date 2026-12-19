from __future__ import annotations

import uuid
from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, require_roles
from app.core.security import decrypt_sensitive_text, encrypt_sensitive_text, utcnow
from app.db.session import get_db
from app.models.admin_ops import Batch
from app.models.iam import Account, Person
from app.models.org_mem import (
    AthleteAcademyProfile,
    BatchEnrollment,
    CoachAssignment,
    PersonalCoachingAssignment,
)
from app.models.registration import GuardianLink
from app.models.safe_lea import (
    ActivityRestriction,
    LeagueTeam,
    MedicalProfile,
    SafetyChecklist,
    SafetyIncident,
    Season,
    TeamRoster,
)
from app.models.student_portal import EventEntry, Membership
from app.models.superadmin import Academy
from app.services.iam_service import record_audit

router = APIRouter(tags=["safety-and-league"])


# ---------- Schemas ----------


class MedicalProfileUpsertRequest(BaseModel):
    blood_group: str | None = Field(default=None, max_length=16)
    medical_details: str | None = Field(default=None, max_length=1000)
    allergies: str | None = Field(default=None, max_length=300)
    emergency_contact_name: str = Field(min_length=2, max_length=160)
    emergency_contact_phone: str = Field(min_length=8, max_length=32)
    fitness_declared: bool = True


class SafetyChecklistCreateRequest(BaseModel):
    scope_type: Literal["TRAINING_SESSION", "COMPETITION"]
    scope_ref: str = Field(min_length=2, max_length=64)
    helmet_ok: bool = True
    guards_ok: bool = True
    skates_ok: bool = True
    track_surface_ok: bool = True
    first_aid_kit_ready: bool = True
    notes: str | None = Field(default=None, max_length=300)


class SafetyIncidentCreateRequest(BaseModel):
    athlete_user_code: str = Field(min_length=4, max_length=32)
    scope_type: Literal["TRAINING", "COMPETITION", "SAFEGUARDING"]
    scope_ref: str | None = Field(default=None, max_length=64)
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "MEDIUM"
    is_safeguarding: bool = False
    description: str = Field(min_length=5, max_length=1500)
    first_aid_notes: str | None = Field(default=None, max_length=1000)


class IncidentActionRequest(BaseModel):
    status: Literal["TRIAGED", "ESCALATED_SUPER_ADMIN", "RESOLVED"]
    resolution_notes: str = Field(min_length=3, max_length=1000)


class RestrictionCreateRequest(BaseModel):
    athlete_user_code: str = Field(min_length=4, max_length=32)
    reason: str = Field(min_length=3, max_length=300)


class RestrictionClearRequest(BaseModel):
    clearance_note: str = Field(min_length=3, max_length=300)


class SeasonCreateRequest(BaseModel):
    season_code: str = Field(min_length=3, max_length=32)
    name: str = Field(min_length=3, max_length=160)
    start_date: date
    end_date: date


class LeagueTeamCreateRequest(BaseModel):
    season_id: str
    academy_id: str
    name: str = Field(min_length=2, max_length=160)
    category: str = Field(min_length=2, max_length=80)
    coach_user_code: str | None = Field(default=None, max_length=32)
    max_size: int = Field(default=10, ge=1, le=50)


class RosterNominationRequest(BaseModel):
    athlete_user_code: str = Field(min_length=4, max_length=32)
    roster_role: Literal["CAPTAIN", "MAIN", "RESERVE"] = "MAIN"
    trial_score: int | None = Field(default=None, ge=0, le=1000)
    selection_rationale: str | None = Field(default=None, max_length=300)


class RosterReplacementRequest(BaseModel):
    replacement_athlete_user_code: str = Field(min_length=4, max_length=32)
    reason: str = Field(min_length=3, max_length=300)
    expected_version: int = Field(ge=1)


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


def _coach_can_view_athlete_medical(db: Session, coach_user_code: str, athlete_user_code: str) -> bool:
    # Need-to-know: athlete in assigned batch, personal coaching, or confirmed BYOC event
    batch_ids = set(
        db.scalars(
            select(Batch.batch_id).where(
                Batch.coach_user_code == coach_user_code, Batch.status == "ACTIVE"
            )
        ).all()
    ) | set(
        db.scalars(
            select(CoachAssignment.batch_id).where(
                CoachAssignment.coach_user_code == coach_user_code,
                CoachAssignment.status == "ACTIVE",
            )
        ).all()
    )
    if batch_ids:
        enr = db.scalar(
            select(BatchEnrollment).where(
                BatchEnrollment.athlete_user_code == athlete_user_code,
                BatchEnrollment.batch_id.in_(batch_ids),
                BatchEnrollment.status == "ACTIVE",
            )
        )
        if enr is not None:
            return True

    pc = db.scalar(
        select(PersonalCoachingAssignment).where(
            PersonalCoachingAssignment.athlete_user_code == athlete_user_code,
            PersonalCoachingAssignment.coach_user_code == coach_user_code,
            PersonalCoachingAssignment.status == "ACTIVE",
        )
    )
    if pc is not None:
        return True

    byoc = db.scalar(
        select(EventEntry).where(
            EventEntry.athlete_user_code == athlete_user_code,
            EventEntry.coach_user_code == coach_user_code,
            EventEntry.byoc_status == "COACH_CONFIRMED",
        )
    )
    return byoc is not None


def _resolve_athlete_scope(
    db: Session, auth: AuthContext, athlete_user_code: str | None
) -> str:
    target = (athlete_user_code or auth.account.user_code).strip()
    if auth.role_code in ("ADMIN", "SUPER_ADMIN"):
        return target
    if auth.role_code == "STUDENT":
        if target == auth.account.user_code or target in _linked_children_user_codes(db, auth):
            return target
    if auth.role_code == "COACH":
        if _coach_can_view_athlete_medical(db, auth.account.user_code, target):
            return target
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={"code": "RECORD_SCOPE_DENIED", "message": "Medical/safety scope denied."},
    )


# ---------- FR-SAFE Endpoints ----------


@router.get("/safety/medical")
def get_medical_profile(
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    target = _resolve_athlete_scope(db, auth, target_user_code)
    prof = db.scalar(select(MedicalProfile).where(MedicalProfile.athlete_user_code == target))
    restrictions = db.scalars(
        select(ActivityRestriction)
        .where(
            ActivityRestriction.athlete_user_code == target,
            ActivityRestriction.status == "ACTIVE",
        )
        .order_by(ActivityRestriction.created_at.desc())
    ).all()

    details: str | None = None
    if prof and prof.encrypted_medical_details:
        try:
            details = decrypt_sensitive_text(prof.encrypted_medical_details)
        except Exception:
            details = "[Encrypted payload unavailable]"

    return {
        "athlete_user_code": target,
        "blood_group": prof.blood_group if prof else None,
        "medical_details": details,
        "allergies": prof.allergies if prof else None,
        "emergency_contact_name": prof.emergency_contact_name if prof else None,
        "emergency_contact_phone": prof.emergency_contact_phone if prof else None,
        "fitness_declared": prof.fitness_declared if prof else False,
        "clearance_status": (
            "RESTRICTED" if restrictions else (prof.clearance_status if prof else "CLEARED")
        ),
        "active_restrictions": [
            {
                "restriction_id": str(r.restriction_id),
                "reason": r.reason,
                "imposed_by_user_code": r.imposed_by_user_code,
                "created_at": r.created_at.isoformat(),
            }
            for r in restrictions
        ],
    }


@router.put("/safety/medical")
def upsert_medical_profile(
    payload: MedicalProfileUpsertRequest,
    target_user_code: str | None = Query(default=None),
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    target = _resolve_athlete_scope(db, auth, target_user_code)
    prof = db.scalar(select(MedicalProfile).where(MedicalProfile.athlete_user_code == target))
    encrypted = (
        encrypt_sensitive_text(payload.medical_details.strip())
        if payload.medical_details and payload.medical_details.strip()
        else None
    )
    if prof is None:
        prof = MedicalProfile(
            athlete_user_code=target,
            blood_group=payload.blood_group.strip() if payload.blood_group else None,
            encrypted_medical_details=encrypted,
            allergies=payload.allergies.strip() if payload.allergies else None,
            emergency_contact_name=payload.emergency_contact_name.strip(),
            emergency_contact_phone=payload.emergency_contact_phone.strip(),
            fitness_declared=payload.fitness_declared,
            clearance_status="CLEARED" if payload.fitness_declared else "PENDING_REVIEW",
        )
        db.add(prof)
    else:
        prof.blood_group = payload.blood_group.strip() if payload.blood_group else prof.blood_group
        if encrypted is not None:
            prof.encrypted_medical_details = encrypted
        prof.allergies = payload.allergies.strip() if payload.allergies else None
        prof.emergency_contact_name = payload.emergency_contact_name.strip()
        prof.emergency_contact_phone = payload.emergency_contact_phone.strip()
        prof.fitness_declared = payload.fitness_declared

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="MEDICAL_PROFILE_UPDATED",
        entity_type="MEDICAL_PROFILE",
        entity_id=target,
        details={"fitness_declared": payload.fitness_declared},
    )
    db.commit()
    return {"athlete_user_code": target, "clearance_status": prof.clearance_status}


@router.get("/safety/checklists")
def list_safety_checklists(
    _auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(SafetyChecklist).order_by(SafetyChecklist.checked_at.desc()).limit(50)
    ).all()
    return [
        {
            "checklist_id": str(c.checklist_id),
            "scope_type": c.scope_type,
            "scope_ref": c.scope_ref,
            "inspector_user_code": c.inspector_user_code,
            "passed": c.passed,
            "notes": c.notes,
            "checked_at": c.checked_at.isoformat(),
        }
        for c in rows
    ]


@router.post("/safety/checklists", status_code=status.HTTP_201_CREATED)
def create_safety_checklist(
    payload: SafetyChecklistCreateRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    passed = all(
        [
            payload.helmet_ok,
            payload.guards_ok,
            payload.skates_ok,
            payload.track_surface_ok,
            payload.first_aid_kit_ready,
        ]
    )
    rec = SafetyChecklist(
        scope_type=payload.scope_type,
        scope_ref=payload.scope_ref.strip(),
        inspector_user_code=auth.account.user_code,
        helmet_ok=payload.helmet_ok,
        guards_ok=payload.guards_ok,
        skates_ok=payload.skates_ok,
        track_surface_ok=payload.track_surface_ok,
        first_aid_kit_ready=payload.first_aid_kit_ready,
        notes=payload.notes.strip() if payload.notes else None,
        passed=passed,
    )
    db.add(rec)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SAFETY_CHECKLIST_SUBMITTED",
        entity_type="SAFETY_CHECKLIST",
        entity_id=str(rec.checklist_id),
        details={"scope_type": rec.scope_type, "scope_ref": rec.scope_ref, "passed": passed},
    )
    db.commit()
    return {"checklist_id": str(rec.checklist_id), "passed": rec.passed}


@router.get("/safety/incidents")
def list_safety_incidents(
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("safety.incidents.manage", "safeguarding.review")):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    stmt = select(SafetyIncident).order_by(SafetyIncident.created_at.desc())
    if auth.role_code == "STUDENT":
        allowed = {auth.account.user_code} | _linked_children_user_codes(db, auth)
        stmt = stmt.where(
            or_(
                SafetyIncident.athlete_user_code.in_(allowed),
                SafetyIncident.reporter_user_code == auth.account.user_code,
            )
        )
    elif auth.role_code == "COACH":
        stmt = stmt.where(
            SafetyIncident.reporter_user_code == auth.account.user_code,
        )

    rows = db.scalars(stmt).all()
    return [
        {
            "incident_id": str(i.incident_id),
            "athlete_user_code": i.athlete_user_code,
            "reporter_user_code": i.reporter_user_code,
            "scope_type": i.scope_type,
            "scope_ref": i.scope_ref,
            "severity": i.severity,
            "is_safeguarding": i.is_safeguarding,
            "description": i.description,
            "first_aid_notes": i.first_aid_notes,
            "guardian_alert_sent": i.guardian_alert_sent,
            "status": i.status,
            "resolution_notes": i.resolution_notes,
            "created_at": i.created_at.isoformat(),
        }
        for i in rows
    ]


@router.post("/safety/incidents", status_code=status.HTTP_201_CREATED)
def create_safety_incident(
    payload: SafetyIncidentCreateRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    athlete_code = payload.athlete_user_code.strip()
    if auth.role_code == "STUDENT":
        allowed = {auth.account.user_code} | _linked_children_user_codes(db, auth)
        if athlete_code not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Students/guardians can only report incidents for self or linked wards.",
            )

    urgent = payload.severity in ("HIGH", "CRITICAL") and not payload.is_safeguarding
    initial_status = (
        "ESCALATED_SUPER_ADMIN"
        if (payload.severity == "CRITICAL" and payload.is_safeguarding)
        else "OPEN"
    )
    inc = SafetyIncident(
        athlete_user_code=athlete_code,
        reporter_user_code=auth.account.user_code,
        scope_type=payload.scope_type,
        scope_ref=payload.scope_ref.strip() if payload.scope_ref else None,
        severity=payload.severity,
        is_safeguarding=payload.is_safeguarding,
        description=payload.description.strip(),
        first_aid_notes=payload.first_aid_notes.strip() if payload.first_aid_notes else None,
        guardian_alert_sent=urgent,
        status=initial_status,
    )
    db.add(inc)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SAFETY_INCIDENT_REPORTED",
        entity_type="SAFETY_INCIDENT",
        entity_id=str(inc.incident_id),
        details={
            "severity": inc.severity,
            "is_safeguarding": inc.is_safeguarding,
            "guardian_alert_sent": inc.guardian_alert_sent,
            "status": inc.status,
        },
    )
    db.commit()
    return {
        "incident_id": str(inc.incident_id),
        "status": inc.status,
        "guardian_alert_sent": inc.guardian_alert_sent,
    }


@router.post("/safety/incidents/{incident_id}/actions")
def action_safety_incident(
    incident_id: str,
    payload: IncidentActionRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("safety.incidents.manage", "safeguarding.review")):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    try:
        iid = uuid.UUID(incident_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Incident not found.") from exc
    inc = db.get(SafetyIncident, iid)
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found.")

    if inc.is_safeguarding and inc.severity == "CRITICAL" and auth.role_code != "SUPER_ADMIN":
        if payload.status == "RESOLVED":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Critical safeguarding cases require Super Admin resolution.",
            )

    inc.status = payload.status
    inc.resolution_notes = payload.resolution_notes.strip()
    inc.assigned_to_user_code = auth.account.user_code
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SAFETY_INCIDENT_ACTIONED",
        entity_type="SAFETY_INCIDENT",
        entity_id=str(inc.incident_id),
        details={"status": inc.status},
    )
    db.commit()
    return {"incident_id": str(inc.incident_id), "status": inc.status}


@router.post("/safety/restrictions", status_code=status.HTTP_201_CREATED)
def impose_activity_restriction(
    payload: RestrictionCreateRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    athlete_code = payload.athlete_user_code.strip()
    if auth.role_code == "COACH" and not _coach_can_view_athlete_medical(
        db, auth.account.user_code, athlete_code
    ):
        raise HTTPException(status_code=403, detail="Coach not assigned to this athlete.")

    rest = ActivityRestriction(
        athlete_user_code=athlete_code,
        reason=payload.reason.strip(),
        imposed_by_user_code=auth.account.user_code,
        status="ACTIVE",
    )
    db.add(rest)
    prof = db.scalar(select(MedicalProfile).where(MedicalProfile.athlete_user_code == athlete_code))
    if prof:
        prof.clearance_status = "RESTRICTED"
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ACTIVITY_RESTRICTION_IMPOSED",
        entity_type="ACTIVITY_RESTRICTION",
        entity_id=str(rest.restriction_id),
        details={"athlete_user_code": athlete_code},
    )
    db.commit()
    return {"restriction_id": str(rest.restriction_id), "status": rest.status}


@router.post("/safety/restrictions/{restriction_id}/clear")
def clear_activity_restriction(
    restriction_id: str,
    payload: RestrictionClearRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(restriction_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Restriction not found.") from exc
    rest = db.get(ActivityRestriction, rid)
    if rest is None:
        raise HTTPException(status_code=404, detail="Restriction not found.")
    rest.status = "CLEARED"
    rest.clearance_note = payload.clearance_note.strip()
    rest.cleared_by_user_code = auth.account.user_code
    rest.cleared_at = utcnow()

    remaining = db.scalar(
        select(func.count(ActivityRestriction.restriction_id)).where(
            ActivityRestriction.athlete_user_code == rest.athlete_user_code,
            ActivityRestriction.status == "ACTIVE",
            ActivityRestriction.restriction_id != rest.restriction_id,
        )
    )
    if not remaining:
        prof = db.scalar(
            select(MedicalProfile).where(
                MedicalProfile.athlete_user_code == rest.athlete_user_code
            )
        )
        if prof:
            prof.clearance_status = "CLEARED"

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ACTIVITY_RESTRICTION_CLEARED",
        entity_type="ACTIVITY_RESTRICTION",
        entity_id=str(rest.restriction_id),
        details={"athlete_user_code": rest.athlete_user_code},
    )
    db.commit()
    return {"restriction_id": str(rest.restriction_id), "status": rest.status}


# ---------- FR-LEA Endpoints ----------


@router.get("/league/seasons")
def list_seasons(
    _auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(Season).order_by(Season.start_date.desc())).all()
    return [
        {
            "season_id": str(s.season_id),
            "season_code": s.season_code,
            "name": s.name,
            "start_date": s.start_date.isoformat(),
            "end_date": s.end_date.isoformat(),
            "status": s.status,
        }
        for s in rows
    ]


@router.post("/league/seasons", status_code=status.HTTP_201_CREATED)
def create_season(
    payload: SeasonCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("league.manage",)):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    if payload.end_date <= payload.start_date:
        raise HTTPException(status_code=422, detail="end_date must be after start_date.")
    code = payload.season_code.strip().upper()
    if db.scalar(select(Season).where(Season.season_code == code)) is not None:
        raise HTTPException(status_code=409, detail="Season code already exists.")

    s = Season(
        season_code=code,
        name=payload.name.strip(),
        start_date=payload.start_date,
        end_date=payload.end_date,
        status="ACTIVE",
        created_by_account_id=auth.account.account_id,
    )
    db.add(s)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SEASON_CREATED",
        entity_type="SEASON",
        entity_id=str(s.season_id),
        details={"season_code": s.season_code},
    )
    db.commit()
    return {"season_id": str(s.season_id), "season_code": s.season_code, "status": s.status}


@router.get("/league/teams")
def list_league_teams(
    _auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    teams = db.scalars(select(LeagueTeam).order_by(LeagueTeam.created_at.desc())).all()
    academies = {a.academy_id: a.name for a in db.scalars(select(Academy)).all()}
    seasons = {s.season_id: s.name for s in db.scalars(select(Season)).all()}
    return [
        {
            "team_id": str(t.team_id),
            "season_id": str(t.season_id),
            "season_name": seasons.get(t.season_id),
            "academy_id": str(t.academy_id),
            "academy_name": academies.get(t.academy_id),
            "name": t.name,
            "category": t.category,
            "coach_user_code": t.coach_user_code,
            "max_size": t.max_size,
            "status": t.status,
            "version": t.version,
        }
        for t in teams
    ]


@router.post("/league/teams", status_code=status.HTTP_201_CREATED)
def create_league_team(
    payload: LeagueTeamCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("teams.manage", "league.manage")):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    try:
        sid = uuid.UUID(payload.season_id)
        aid = uuid.UUID(payload.academy_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Season or Academy not found.") from exc
    if db.get(Season, sid) is None or db.get(Academy, aid) is None:
        raise HTTPException(status_code=404, detail="Season or Academy not found.")

    team = LeagueTeam(
        season_id=sid,
        academy_id=aid,
        name=payload.name.strip(),
        category=payload.category.strip(),
        coach_user_code=payload.coach_user_code.strip() if payload.coach_user_code else None,
        max_size=payload.max_size,
        status="DRAFT",
        version=1,
    )
    db.add(team)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="LEAGUE_TEAM_CREATED",
        entity_type="LEAGUE_TEAM",
        entity_id=str(team.team_id),
        details={"name": team.name, "academy_id": str(aid)},
    )
    db.commit()
    return {"team_id": str(team.team_id), "status": team.status, "version": team.version}


@router.get("/league/teams/{team_id}/rosters")
def list_team_rosters(
    team_id: str,
    _auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    try:
        tid = uuid.UUID(team_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Team not found.") from exc
    rows = db.scalars(
        select(TeamRoster).where(TeamRoster.team_id == tid).order_by(TeamRoster.created_at.asc())
    ).all()
    return [
        {
            "roster_id": str(r.roster_id),
            "team_id": str(r.team_id),
            "athlete_user_code": r.athlete_user_code,
            "primary_academy_id": str(r.primary_academy_id),
            "roster_role": r.roster_role,
            "trial_score": r.trial_score,
            "selection_rationale": r.selection_rationale,
            "guardian_confirmed": r.guardian_confirmed,
            "status": r.status,
            "replaced_by_user_code": r.replaced_by_user_code,
            "version": r.version,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/league/teams/{team_id}/nominations", status_code=status.HTTP_201_CREATED)
def nominate_athlete_to_team(
    team_id: str,
    payload: RosterNominationRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        tid = uuid.UUID(team_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Team not found.") from exc
    team = db.get(LeagueTeam, tid)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found.")
    if team.status == "LOCKED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "ROSTER_LOCKED", "message": "Locked roster requires replacement workflow."},
        )

    athlete_code = payload.athlete_user_code.strip()
    mem = db.scalar(select(Membership).where(Membership.user_code == athlete_code))
    if mem is None or mem.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "MEMBERSHIP_INACTIVE", "message": "Athlete must hold active IRSSPL membership."},
        )

    active_rest = db.scalar(
        select(ActivityRestriction).where(
            ActivityRestriction.athlete_user_code == athlete_code,
            ActivityRestriction.status == "ACTIVE",
        )
    )
    if active_rest is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "SAFETY_RESTRICTION_ACTIVE", "message": "Athlete has an active safety restriction."},
        )

    prof = db.scalar(
        select(AthleteAcademyProfile).where(AthleteAcademyProfile.user_code == athlete_code)
    )
    if prof and prof.primary_academy_id and prof.primary_academy_id != team.academy_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "PRIMARY_ACADEMY_MISMATCH",
                "message": "Athlete can only represent their primary academy team.",
            },
        )

    # Prevent conflicting assignment in same season & category
    conflict = db.scalar(
        select(TeamRoster)
        .join(LeagueTeam, TeamRoster.team_id == LeagueTeam.team_id)
        .where(
            TeamRoster.athlete_user_code == athlete_code,
            LeagueTeam.season_id == team.season_id,
            LeagueTeam.category == team.category,
            TeamRoster.status.in_(["PROPOSED", "CONFIRMED", "APPROVED", "LOCKED"]),
        )
    )
    if conflict is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "CONFLICTING_TEAM_ASSIGNMENT",
                "message": "Athlete is already assigned to a team in this season and category.",
            },
        )

    current_count = (
        db.scalar(
            select(func.count(TeamRoster.roster_id)).where(
                TeamRoster.team_id == team.team_id,
                TeamRoster.status.in_(["PROPOSED", "CONFIRMED", "APPROVED", "LOCKED"]),
            )
        )
        or 0
    )
    if current_count >= team.max_size:
        raise HTTPException(status_code=409, detail="Team roster max_size reached.")

    entry = TeamRoster(
        team_id=team.team_id,
        athlete_user_code=athlete_code,
        primary_academy_id=team.academy_id,
        roster_role=payload.roster_role,
        trial_score=payload.trial_score,
        selection_rationale=payload.selection_rationale.strip() if payload.selection_rationale else None,
        guardian_confirmed=False,
        status="PROPOSED",
        version=1,
    )
    db.add(entry)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TEAM_ROSTER_NOMINATED",
        entity_type="TEAM_ROSTER",
        entity_id=str(entry.roster_id),
        details={"team_id": str(team.team_id), "athlete_user_code": athlete_code},
    )
    db.commit()
    return {"roster_id": str(entry.roster_id), "status": entry.status}


@router.post("/league/rosters/{roster_id}/confirm")
def confirm_roster_participation(
    roster_id: str,
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(roster_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Roster entry not found.") from exc
    entry = db.get(TeamRoster, rid)
    if entry is None:
        raise HTTPException(status_code=404, detail="Roster entry not found.")

    if auth.role_code == "STUDENT":
        allowed = {auth.account.user_code} | _linked_children_user_codes(db, auth)
        if entry.athlete_user_code not in allowed:
            raise HTTPException(status_code=403, detail="Cannot confirm for unrelated athlete.")

    active_rest = db.scalar(
        select(ActivityRestriction).where(
            ActivityRestriction.athlete_user_code == entry.athlete_user_code,
            ActivityRestriction.status == "ACTIVE",
        )
    )
    if active_rest is not None:
        raise HTTPException(status_code=409, detail="Safety restriction blocks confirmation.")

    entry.guardian_confirmed = True
    entry.status = "CONFIRMED"
    entry.version += 1
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TEAM_ROSTER_CONFIRMED",
        entity_type="TEAM_ROSTER",
        entity_id=str(entry.roster_id),
        details={"athlete_user_code": entry.athlete_user_code},
    )
    db.commit()
    return {"roster_id": str(entry.roster_id), "status": entry.status, "guardian_confirmed": True}


@router.post("/league/teams/{team_id}/lock")
def approve_and_lock_team(
    team_id: str,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if auth.role_code == "ADMIN" and not any(code in auth.permissions for code in ("teams.roster.approve",)):
        raise HTTPException(status_code=403, detail="This action is outside your assigned Admin workspace.")
    try:
        tid = uuid.UUID(team_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Team not found.") from exc
    team = db.get(LeagueTeam, tid)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found.")

    entries = db.scalars(
        select(TeamRoster).where(
            TeamRoster.team_id == team.team_id,
            TeamRoster.status.in_(["PROPOSED", "CONFIRMED", "APPROVED"]),
        )
    ).all()
    unconfirmed = [e.athlete_user_code for e in entries if not e.guardian_confirmed]
    if unconfirmed:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "GUARDIAN_CONFIRMATION_REQUIRED",
                "message": f"Athletes awaiting confirmation: {', '.join(unconfirmed)}",
            },
        )
    for e in entries:
        e.status = "LOCKED"
        e.version += 1
    team.status = "LOCKED"
    team.version += 1
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TEAM_ROSTER_LOCKED",
        entity_type="LEAGUE_TEAM",
        entity_id=str(team.team_id),
        details={"locked_athletes": len(entries)},
    )
    db.commit()
    return {"team_id": str(team.team_id), "status": team.status, "version": team.version}


@router.post("/league/rosters/{roster_id}/replace")
def replace_locked_roster_athlete(
    roster_id: str,
    payload: RosterReplacementRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(roster_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Roster entry not found.") from exc
    entry = db.get(TeamRoster, rid)
    if entry is None:
        raise HTTPException(status_code=404, detail="Roster entry not found.")
    if entry.version != payload.expected_version:
        raise HTTPException(status_code=409, detail="Stale roster version.")

    rep_code = payload.replacement_athlete_user_code.strip()
    mem = db.scalar(select(Membership).where(Membership.user_code == rep_code))
    if mem is None or mem.status != "ACTIVE":
        raise HTTPException(status_code=409, detail="Replacement athlete requires active membership.")

    entry.status = "REPLACED"
    entry.replaced_by_user_code = rep_code
    entry.version += 1

    new_entry = TeamRoster(
        team_id=entry.team_id,
        athlete_user_code=rep_code,
        primary_academy_id=entry.primary_academy_id,
        roster_role=entry.roster_role,
        selection_rationale=f"Replacement for {entry.athlete_user_code}: {payload.reason.strip()}",
        guardian_confirmed=True,
        status="LOCKED",
        version=1,
    )
    db.add(new_entry)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TEAM_ROSTER_REPLACED",
        entity_type="TEAM_ROSTER",
        entity_id=str(entry.roster_id),
        details={"replaced": entry.athlete_user_code, "replacement": rep_code},
    )
    db.commit()
    return {
        "old_roster_id": str(entry.roster_id),
        "new_roster_id": str(new_entry.roster_id),
        "status": new_entry.status,
    }
