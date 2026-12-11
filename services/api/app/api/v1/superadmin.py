from __future__ import annotations

import uuid
from datetime import datetime, timedelta
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, require_roles
from app.core.security import utcnow
from app.db.session import get_db
from app.models.com_prv_off import LegalHold
from app.models.iam import (
    Account,
    AccountPermission,
    AccountSession,
    AdminTask,
    AuditLog,
    OnboardingToken,
    Permission,
    Person,
    Role,
)
from app.models.superadmin import Academy, FeePlan, MasterSetting, RulebookVersion
from app.services.iam_service import ensure_roles_and_permissions, record_audit

router = APIRouter(prefix="/superadmin", tags=["superadmin"])


class CreateAcademyRequest(BaseModel):
    code: str = Field(min_length=3, max_length=32)
    name: str = Field(min_length=3, max_length=160)
    address: str = Field(min_length=4, max_length=500)
    city: str = Field(min_length=2, max_length=80)
    district: str = Field(min_length=2, max_length=80)
    state: str = Field(min_length=2, max_length=80)
    pin_code: str = Field(min_length=4, max_length=16)
    capacity: int = Field(default=100, ge=10, le=10000)


class UpdateAcademyStatusRequest(BaseModel):
    status: Literal["ACTIVE", "INACTIVE"]


class CreateFeePlanRequest(BaseModel):
    plan_code: str = Field(min_length=3, max_length=48)
    title: str = Field(min_length=3, max_length=160)
    applies_to: Literal[
        "STUDENT_MEMBERSHIP", "COACH_MEMBERSHIP", "COMPETITION_ENTRY", "TRAINING_BATCH"
    ]
    amount_minor: int = Field(ge=0, le=100_000_000)
    currency: str = Field(default="INR", min_length=3, max_length=8)
    billing_cycle: Literal["ANNUAL", "ONE_TIME", "MONTHLY"] = "ANNUAL"


class ToggleFeePlanRequest(BaseModel):
    is_active: bool


class CreateRulebookRequest(BaseModel):
    version_code: str = Field(min_length=3, max_length=32)
    title: str = Field(min_length=3, max_length=160)
    discipline: Literal["SPEED_TRACK", "SLALOM", "ROAD", "ALL"] = "ALL"
    scoring_rules: dict[str, Any] = Field(default_factory=dict)
    effective_from: datetime | None = None


class UpsertMasterSettingRequest(BaseModel):
    setting_value: dict[str, Any]
    description: str = Field(default="", max_length=255)


class CreateCriticalApprovalRequest(BaseModel):
    task_type: str = Field(min_length=3, max_length=64)
    object_id: str = Field(min_length=1, max_length=64)


class CriticalDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED", "CORRECTION_REQUIRED"]
    reason: str = Field(min_length=3, max_length=500)


@router.get("/overview")
def get_superadmin_overview(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_roles_and_permissions(db)
    admin_role = db.scalar(select(Role).where(Role.role_code == "ADMIN"))
    admin_count = 0
    if admin_role is not None:
        admin_count = (
            db.scalar(
                select(func.count(Account.account_id)).where(Account.role_id == admin_role.role_id)
            )
            or 0
        )

    academies_total = db.scalar(select(func.count(Academy.academy_id))) or 0
    academies_active = (
        db.scalar(select(func.count(Academy.academy_id)).where(Academy.status == "ACTIVE")) or 0
    )
    fee_plans_active = (
        db.scalar(select(func.count(FeePlan.fee_plan_id)).where(FeePlan.is_active.is_(True))) or 0
    )
    published_rulebooks = (
        db.scalar(
            select(func.count(RulebookVersion.rule_version_id)).where(
                RulebookVersion.status == "PUBLISHED"
            )
        )
        or 0
    )
    pending_approvals = (
        db.scalar(
            select(func.count(AdminTask.task_id)).where(
                AdminTask.status.in_(["OPEN", "CLAIMED"])
            )
        )
        or 0
    )
    audit_events = db.scalar(select(func.count(AuditLog.audit_id))) or 0

    return {
        "academies_total": academies_total,
        "academies_active": academies_active,
        "admin_accounts": admin_count,
        "active_fee_plans": fee_plans_active,
        "published_rulebooks": published_rulebooks,
        "pending_approvals": pending_approvals,
        "audit_events": audit_events,
    }


@router.get("/academies")
def list_academies(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(Academy).order_by(Academy.created_at.desc())).all()
    return [
        {
            "academy_id": str(a.academy_id),
            "code": a.code,
            "name": a.name,
            "address": a.address,
            "city": a.city,
            "district": a.district,
            "state": a.state,
            "pin_code": a.pin_code,
            "capacity": a.capacity,
            "status": a.status,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]


@router.post("/academies", status_code=status.HTTP_201_CREATED)
def create_academy(
    payload: CreateAcademyRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    code = payload.code.strip().upper()
    if db.scalar(select(Academy).where(Academy.code == code)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "DUPLICATE_ACADEMY_CODE", "message": f"Academy code {code} exists."},
        )

    academy = Academy(
        code=code,
        name=payload.name.strip(),
        address=payload.address.strip(),
        city=payload.city.strip(),
        district=payload.district.strip(),
        state=payload.state.strip(),
        pin_code=payload.pin_code.strip(),
        capacity=payload.capacity,
        status="ACTIVE",
        created_by_account_id=auth.account.account_id,
    )
    db.add(academy)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ACADEMY_CREATED",
        entity_type="ACADEMY",
        entity_id=str(academy.academy_id),
        details={"code": academy.code, "name": academy.name, "city": academy.city},
    )
    db.commit()
    return {
        "academy_id": str(academy.academy_id),
        "code": academy.code,
        "name": academy.name,
        "status": academy.status,
    }


@router.patch("/academies/{academy_id}")
def update_academy_status(
    academy_id: str,
    payload: UpdateAcademyStatusRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        aid = uuid.UUID(academy_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Academy not found.") from exc
    academy = db.get(Academy, aid)
    if academy is None:
        raise HTTPException(status_code=404, detail="Academy not found.")

    academy.status = payload.status
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ACADEMY_STATUS_UPDATED",
        entity_type="ACADEMY",
        entity_id=str(academy.academy_id),
        details={"status": payload.status},
    )
    db.commit()
    return {"academy_id": str(academy.academy_id), "status": academy.status}


@router.get("/admins")
def list_admin_accounts(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    ensure_roles_and_permissions(db)
    admin_role = db.scalar(select(Role).where(Role.role_code == "ADMIN"))
    if admin_role is None:
        return []

    rows = db.execute(
        select(Account, Person)
        .join(Person, Account.person_id == Person.person_id)
        .where(Account.role_id == admin_role.role_id)
        .order_by(Account.created_at.desc())
    ).all()

    available_permissions = [
        p.permission_code for p in db.scalars(select(Permission).order_by(Permission.permission_code)).all()
    ]

    result: list[dict[str, Any]] = []
    for account, person in rows:
        grants = db.execute(
            select(Permission.permission_code, AccountPermission.scope)
            .join(AccountPermission, Permission.permission_id == AccountPermission.permission_id)
            .where(AccountPermission.account_id == account.account_id)
        ).all()
        result.append(
            {
                "account_id": str(account.account_id),
                "user_code": account.user_code,
                "full_name": person.full_name,
                "email": person.email,
                "status": account.status,
                "mfa_enabled": account.mfa_enabled,
                "permissions": {code: scope for code, scope in grants},
                "available_permissions": available_permissions,
            }
        )
    return result


@router.get("/fee-plans")
def list_fee_plans(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(FeePlan).order_by(FeePlan.created_at.desc())).all()
    return [
        {
            "fee_plan_id": str(f.fee_plan_id),
            "plan_code": f.plan_code,
            "title": f.title,
            "applies_to": f.applies_to,
            "amount_minor": f.amount_minor,
            "currency": f.currency,
            "billing_cycle": f.billing_cycle,
            "is_active": f.is_active,
        }
        for f in rows
    ]


@router.post("/fee-plans", status_code=status.HTTP_201_CREATED)
def create_fee_plan(
    payload: CreateFeePlanRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    plan_code = payload.plan_code.strip().upper()
    if db.scalar(select(FeePlan).where(FeePlan.plan_code == plan_code)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "DUPLICATE_FEE_PLAN", "message": f"Plan code {plan_code} exists."},
        )

    plan = FeePlan(
        plan_code=plan_code,
        title=payload.title.strip(),
        applies_to=payload.applies_to,
        amount_minor=payload.amount_minor,
        currency=payload.currency.strip().upper(),
        billing_cycle=payload.billing_cycle,
        is_active=True,
        created_by_account_id=auth.account.account_id,
    )
    db.add(plan)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="FEE_PLAN_CREATED",
        entity_type="FEE_PLAN",
        entity_id=str(plan.fee_plan_id),
        details={"plan_code": plan.plan_code, "amount_minor": plan.amount_minor},
    )
    db.commit()
    return {
        "fee_plan_id": str(plan.fee_plan_id),
        "plan_code": plan.plan_code,
        "is_active": plan.is_active,
    }


@router.patch("/fee-plans/{fee_plan_id}")
def toggle_fee_plan(
    fee_plan_id: str,
    payload: ToggleFeePlanRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        fid = uuid.UUID(fee_plan_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Fee plan not found.") from exc
    plan = db.get(FeePlan, fid)
    if plan is None:
        raise HTTPException(status_code=404, detail="Fee plan not found.")

    plan.is_active = payload.is_active
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="FEE_PLAN_TOGGLED",
        entity_type="FEE_PLAN",
        entity_id=str(plan.fee_plan_id),
        details={"is_active": payload.is_active},
    )
    db.commit()
    return {"fee_plan_id": str(plan.fee_plan_id), "is_active": plan.is_active}


@router.get("/rulebooks")
def list_rulebooks(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(RulebookVersion).order_by(RulebookVersion.created_at.desc())
    ).all()
    return [
        {
            "rule_version_id": str(r.rule_version_id),
            "version_code": r.version_code,
            "title": r.title,
            "discipline": r.discipline,
            "scoring_rules": r.scoring_rules,
            "effective_from": r.effective_from.isoformat(),
            "status": r.status,
        }
        for r in rows
    ]


@router.post("/rulebooks", status_code=status.HTTP_201_CREATED)
def create_rulebook(
    payload: CreateRulebookRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    version_code = payload.version_code.strip().upper()
    if (
        db.scalar(select(RulebookVersion).where(RulebookVersion.version_code == version_code))
        is not None
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "DUPLICATE_RULEBOOK",
                "message": f"Rulebook version {version_code} already exists.",
            },
        )

    rb = RulebookVersion(
        version_code=version_code,
        title=payload.title.strip(),
        discipline=payload.discipline,
        scoring_rules=payload.scoring_rules,
        effective_from=payload.effective_from or utcnow(),
        status="DRAFT",
        created_by_account_id=auth.account.account_id,
    )
    db.add(rb)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RULEBOOK_CREATED",
        entity_type="RULEBOOK_VERSION",
        entity_id=str(rb.rule_version_id),
        details={"version_code": rb.version_code, "discipline": rb.discipline},
    )
    db.commit()
    return {
        "rule_version_id": str(rb.rule_version_id),
        "version_code": rb.version_code,
        "status": rb.status,
    }


@router.post("/rulebooks/{rule_version_id}/publish")
def publish_rulebook(
    rule_version_id: str,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(rule_version_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Rulebook not found.") from exc
    rb = db.get(RulebookVersion, rid)
    if rb is None:
        raise HTTPException(status_code=404, detail="Rulebook not found.")

    prior_published = db.scalars(
        select(RulebookVersion).where(
            RulebookVersion.discipline == rb.discipline,
            RulebookVersion.status == "PUBLISHED",
            RulebookVersion.rule_version_id != rb.rule_version_id,
        )
    ).all()
    for prior in prior_published:
        prior.status = "ARCHIVED"

    rb.status = "PUBLISHED"
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RULEBOOK_PUBLISHED",
        entity_type="RULEBOOK_VERSION",
        entity_id=str(rb.rule_version_id),
        details={"version_code": rb.version_code, "discipline": rb.discipline},
    )
    db.commit()
    return {
        "rule_version_id": str(rb.rule_version_id),
        "version_code": rb.version_code,
        "status": rb.status,
    }


@router.get("/settings")
def list_master_settings(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(MasterSetting).order_by(MasterSetting.setting_key.asc())).all()
    return [
        {
            "setting_key": s.setting_key,
            "setting_value": s.setting_value,
            "description": s.description,
            "updated_at": s.updated_at.isoformat(),
        }
        for s in rows
    ]


@router.put("/settings/{setting_key}")
def upsert_master_setting(
    setting_key: str,
    payload: UpsertMasterSettingRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    key = setting_key.strip().lower()
    existing = db.get(MasterSetting, key)
    if existing is None:
        existing = MasterSetting(
            setting_key=key,
            setting_value=payload.setting_value,
            description=payload.description.strip(),
            updated_by_account_id=auth.account.account_id,
        )
        db.add(existing)
    else:
        existing.setting_value = payload.setting_value
        existing.description = payload.description.strip()
        existing.updated_by_account_id = auth.account.account_id

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="MASTER_SETTING_UPDATED",
        entity_type="MASTER_SETTING",
        entity_id=key,
        details={"setting_value": payload.setting_value},
    )
    db.commit()
    return {
        "setting_key": existing.setting_key,
        "setting_value": existing.setting_value,
        "description": existing.description,
    }


@router.get("/approvals")
def list_critical_approvals(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(AdminTask).order_by(AdminTask.created_at.desc())).all()
    return [
        {
            "task_id": str(t.task_id),
            "task_type": t.task_type,
            "object_id": t.object_id,
            "status": t.status,
            "version": t.version,
            "assigned_admin_id": str(t.assigned_admin_id) if t.assigned_admin_id else None,
            "decided_by": str(t.decided_by) if t.decided_by else None,
            "decision_reason": t.decision_reason,
            "created_at": t.created_at.isoformat(),
        }
        for t in rows
    ]


@router.post("/approvals", status_code=status.HTTP_201_CREATED)
def create_critical_approval(
    payload: CreateCriticalApprovalRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    task = AdminTask(
        task_type=payload.task_type.strip().upper(),
        object_id=payload.object_id.strip(),
        assigned_by=auth.account.account_id,
        status="OPEN",
    )
    db.add(task)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="CRITICAL_APPROVAL_CREATED",
        entity_type="ADMIN_TASK",
        entity_id=str(task.task_id),
        details={"task_type": task.task_type, "object_id": task.object_id},
    )
    db.commit()
    return {"task_id": str(task.task_id), "status": task.status, "version": task.version}


@router.post("/approvals/{task_id}/decision")
def decide_critical_approval(
    task_id: str,
    payload: CriticalDecisionRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        tid = uuid.UUID(task_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Approval task not found.") from exc

    task = db.get(AdminTask, tid)
    if task is None:
        raise HTTPException(status_code=404, detail="Approval task not found.")

    task.status = payload.decision
    task.decided_by = auth.account.account_id
    task.decision_reason = payload.reason.strip()
    task.version += 1

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="CRITICAL_APPROVAL_DECIDED",
        entity_type="ADMIN_TASK",
        entity_id=str(task.task_id),
        details={"decision": payload.decision, "reason": payload.reason.strip()},
    )
    db.commit()
    return {"task_id": str(task.task_id), "status": task.status, "version": task.version}


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    ).all()
    return [
        {
            "audit_id": str(log.audit_id),
            "actor_account_id": str(log.actor_account_id) if log.actor_account_id else None,
            "action": log.action,
            "entity_type": log.entity_type,
            "entity_id": log.entity_id,
            "details": log.details,
            "created_at": log.created_at.isoformat(),
        }
        for log in rows
    ]


@router.post("/retention/run")
def run_data_retention(
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Execute retention purge for expired tokens/sessions while honoring active legal holds."""
    setting = db.scalar(
        select(MasterSetting).where(MasterSetting.setting_key == "data_retention_days")
    )
    retention_days = 365
    if setting and isinstance(setting.setting_value, dict):
        try:
            retention_days = max(30, int(setting.setting_value.get("days", 365)))
        except (TypeError, ValueError):
            retention_days = 365

    now = utcnow()
    held_user_codes = set(
        db.scalars(select(LegalHold.user_code).where(LegalHold.status == "ACTIVE")).all()
    )
    held_account_ids = (
        list(db.scalars(select(Account.account_id).where(Account.user_code.in_(held_user_codes))).all())
        if held_user_codes
        else []
    )

    sess_stmt = delete(AccountSession).where(AccountSession.expires_at < now)
    tok_stmt = delete(OnboardingToken).where(OnboardingToken.expires_at < now)
    if held_account_ids:
        sess_stmt = sess_stmt.where(AccountSession.account_id.not_in(held_account_ids))
        tok_stmt = tok_stmt.where(OnboardingToken.account_id.not_in(held_account_ids))

    purged_sessions = (
        db.execute(sess_stmt.execution_options(synchronize_session=False)).rowcount or 0
    )
    purged_tokens = (
        db.execute(tok_stmt.execution_options(synchronize_session=False)).rowcount or 0
    )
    _ = now - timedelta(days=retention_days)

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="DATA_RETENTION_RUN",
        entity_type="RETENTION_POLICY",
        entity_id="GLOBAL",
        details={
            "retention_days": retention_days,
            "purged_expired_sessions": purged_sessions,
            "purged_expired_tokens": purged_tokens,
            "active_legal_holds_skipped": len(held_user_codes),
        },
    )
    db.commit()
    return {
        "retention_days": retention_days,
        "purged_expired_sessions": int(purged_sessions),
        "purged_expired_tokens": int(purged_tokens),
        "active_legal_holds_skipped": len(held_user_codes),
        "executed_at": now.isoformat(),
    }
