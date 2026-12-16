from datetime import datetime, timedelta
from typing import Any
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, require_any_permission, require_permission, require_roles
from app.core.security import generate_opaque_token, hash_token, utcnow
from app.db.session import get_db
from app.models.iam import (
    Account,
    AccountPermission,
    AccountSession,
    AdminGroupAssignment,
    AdminResponsibilityGroup,
    AdminTask,
    OnboardingToken,
    Permission,
    Person,
    Role,
    TaskAssignmentHistory,
)
from app.models.superadmin import MasterSetting
from app.services.iam_service import (
    ensure_roles_and_permissions,
    generate_user_code,
    record_audit,
)
from app.services.task_routing_service import (
    TASK_ALLOCATION_SETTING_KEY,
    VALID_TASK_STATUSES,
    create_routed_task,
    get_account_group_ids,
    get_task_routing_rules,
)

router = APIRouter(prefix="/admin", tags=["admin"])


class CreateAdminAccountRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: str
    permissions: list[str] = Field(default_factory=list)
    scope: dict[str, Any] = Field(default_factory=dict)


class UpdatePermissionsRequest(BaseModel):
    permissions: list[str]
    scope: dict[str, Any] = Field(default_factory=dict)


class AssignGroupsRequest(BaseModel):
    group_codes: list[str]
    apply_default_permissions: bool = True


class TaskClaimRequest(BaseModel):
    expected_version: int = Field(ge=1)


class TaskDecisionRequest(BaseModel):
    expected_version: int = Field(ge=1)
    decision: str = Field(pattern="^(APPROVED|REJECTED|CORRECTION_REQUIRED)$")
    reason: str = Field(min_length=3, max_length=500)


class TaskEscalateRequest(BaseModel):
    expected_version: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=500)


class TaskReassignRequest(BaseModel):
    expected_version: int = Field(ge=1)
    target_admin_user_code: str = Field(min_length=4, max_length=32)
    reason: str | None = Field(default=None, max_length=300)


class CreateTaskRequest(BaseModel):
    task_type: str = Field(min_length=3, max_length=64)
    object_id: str = Field(min_length=1, max_length=64)
    title: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=500)
    priority: str | None = Field(default=None, pattern="^(LOW|NORMAL|HIGH|URGENT)$")
    due_date: datetime | None = None
    group_code_override: str | None = None
    assigned_admin_user_code: str | None = None


class TaskStatusUpdateRequest(BaseModel):
    expected_version: int = Field(ge=1)
    status: str = Field(min_length=3, max_length=32)
    reason: str | None = Field(default=None, max_length=500)


class TaskRoutingOverridesRequest(BaseModel):
    overrides: dict[str, dict[str, Any]]


@router.post("/accounts", status_code=201)
def create_admin_account(
    payload: CreateAdminAccountRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_roles_and_permissions(db)
    if db.scalar(select(Person).where(Person.email == payload.email)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "DUPLICATE_EMAIL", "message": "Email already exists"},
        )

    admin_role = db.scalar(select(Role).where(Role.role_code == "ADMIN"))
    assert admin_role is not None

    person = Person(full_name=payload.full_name, email=payload.email, mobile_verified=False)
    db.add(person)
    db.flush()

    user_code = generate_user_code(db, "ADMIN")
    account = Account(
        person_id=person.person_id,
        role_id=admin_role.role_id,
        user_code=user_code,
        status="APPROVED_PENDING_PASSWORD",
    )
    db.add(account)
    db.flush()

    for perm_code in payload.permissions:
        perm = db.scalar(select(Permission).where(Permission.permission_code == perm_code))
        if perm is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "UNKNOWN_PERMISSION", "message": f"Unknown permission: {perm_code}"},
            )
        db.add(
            AccountPermission(
                account_id=account.account_id,
                permission_id=perm.permission_id,
                granted_by=auth.account.account_id,
                scope=payload.scope,
            )
        )

    raw_setup_token = generate_opaque_token()
    db.add(
        OnboardingToken(
            account_id=account.account_id,
            token_hash=hash_token(raw_setup_token),
            purpose="PASSWORD_SETUP",
            expires_at=utcnow() + timedelta(hours=24),
        )
    )

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ADMIN_ACCOUNT_CREATED",
        entity_type="ACCOUNT",
        entity_id=str(account.account_id),
        details={"user_code": user_code, "permissions": payload.permissions},
    )
    db.commit()

    return {
        "account_id": str(account.account_id),
        "user_code": user_code,
        "status": account.status,
        "password_setup_token": raw_setup_token,
    }


@router.put("/accounts/{account_id}/permissions")
def update_account_permissions(
    account_id: uuid.UUID,
    payload: UpdatePermissionsRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    target = db.get(Account, account_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": "Account not found"},
        )

    now = utcnow()
    # Revoke all existing active grants first
    db.execute(
        update(AccountPermission)
        .where(
            AccountPermission.account_id == account_id,
            AccountPermission.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )

    for perm_code in payload.permissions:
        perm = db.scalar(select(Permission).where(Permission.permission_code == perm_code))
        if perm is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "UNKNOWN_PERMISSION", "message": f"Unknown permission: {perm_code}"},
            )
        existing = db.scalar(
            select(AccountPermission).where(
                AccountPermission.account_id == account_id,
                AccountPermission.permission_id == perm.permission_id,
            )
        )
        if existing is not None:
            existing.revoked_at = None
            existing.granted_by = auth.account.account_id
            existing.scope = payload.scope
        else:
            db.add(
                AccountPermission(
                    account_id=account_id,
                    permission_id=perm.permission_id,
                    granted_by=auth.account.account_id,
                    scope=payload.scope,
                )
            )

    # Revoke active sessions so permission changes take effect immediately
    revoked_sessions = db.execute(
        update(AccountSession)
        .where(
            AccountSession.account_id == account_id,
            AccountSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    ).rowcount

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PERMISSIONS_UPDATED",
        entity_type="ACCOUNT",
        entity_id=str(account_id),
        details={"permissions": payload.permissions, "revoked_sessions": revoked_sessions},
    )
    db.commit()
    return {
        "account_id": str(account_id),
        "permissions": payload.permissions,
        "revoked_sessions": revoked_sessions,
    }


@router.get("/responsibility-groups")
def list_responsibility_groups(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    ensure_roles_and_permissions(db)
    groups = db.scalars(
        select(AdminResponsibilityGroup).order_by(AdminResponsibilityGroup.group_code.asc())
    ).all()
    return [
        {
            "group_id": str(g.group_id),
            "group_code": g.group_code,
            "name": g.name,
            "description": g.description,
            "default_permissions": g.default_permissions or [],
            "is_active": g.is_active,
        }
        for g in groups
    ]


@router.put("/accounts/{account_id}/groups")
def assign_account_groups(
    account_id: uuid.UUID,
    payload: AssignGroupsRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_roles_and_permissions(db)
    target = db.get(Account, account_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": "Account not found"},
        )

    now = utcnow()
    db.execute(
        update(AdminGroupAssignment)
        .where(
            AdminGroupAssignment.account_id == account_id,
            AdminGroupAssignment.is_active.is_(True),
        )
        .values(is_active=False)
    )

    assigned_codes: list[str] = []
    combined_perms: set[str] = set()
    for gcode in payload.group_codes:
        group = db.scalar(
            select(AdminResponsibilityGroup).where(
                AdminResponsibilityGroup.group_code == gcode.strip().upper()
            )
        )
        if group is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "UNKNOWN_GROUP", "message": f"Unknown responsibility group: {gcode}"},
            )
        existing = db.scalar(
            select(AdminGroupAssignment).where(
                AdminGroupAssignment.account_id == account_id,
                AdminGroupAssignment.group_id == group.group_id,
            )
        )
        if existing is not None:
            existing.is_active = True
            existing.assigned_by = auth.account.account_id
        else:
            db.add(
                AdminGroupAssignment(
                    account_id=account_id,
                    group_id=group.group_id,
                    assigned_by=auth.account.account_id,
                    is_active=True,
                )
            )
        assigned_codes.append(group.group_code)
        combined_perms.update(group.default_permissions or [])

    if payload.apply_default_permissions:
        db.execute(
            update(AccountPermission)
            .where(
                AccountPermission.account_id == account_id,
                AccountPermission.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        for perm_code in sorted(combined_perms):
            perm = db.scalar(select(Permission).where(Permission.permission_code == perm_code))
            if perm is None:
                continue
            existing_grant = db.scalar(
                select(AccountPermission).where(
                    AccountPermission.account_id == account_id,
                    AccountPermission.permission_id == perm.permission_id,
                )
            )
            if existing_grant is not None:
                existing_grant.revoked_at = None
                existing_grant.granted_by = auth.account.account_id
                existing_grant.scope = {"groups": assigned_codes}
            else:
                db.add(
                    AccountPermission(
                        account_id=account_id,
                        permission_id=perm.permission_id,
                        granted_by=auth.account.account_id,
                        scope={"groups": assigned_codes},
                    )
                )

    revoked_sessions = db.execute(
        update(AccountSession)
        .where(
            AccountSession.account_id == account_id,
            AccountSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    ).rowcount

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ADMIN_GROUPS_ASSIGNED",
        entity_type="ACCOUNT",
        entity_id=str(account_id),
        details={
            "group_codes": assigned_codes,
            "apply_default_permissions": payload.apply_default_permissions,
            "revoked_sessions": revoked_sessions,
        },
    )
    db.commit()
    return {
        "account_id": str(account_id),
        "group_codes": assigned_codes,
        "revoked_sessions": revoked_sessions,
    }


@router.post("/accounts/{account_id}/revoke-sessions")
def revoke_admin_sessions(
    account_id: uuid.UUID,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    target = db.get(Account, account_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": "Account not found"},
        )
    revoked_sessions = db.execute(
        update(AccountSession)
        .where(
            AccountSession.account_id == account_id,
            AccountSession.revoked_at.is_(None),
        )
        .values(revoked_at=utcnow())
    ).rowcount
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ADMIN_SESSIONS_REVOKED",
        entity_type="ACCOUNT",
        entity_id=str(account_id),
        details={"revoked_sessions": revoked_sessions},
    )
    db.commit()
    return {"account_id": str(account_id), "revoked_sessions": revoked_sessions}


@router.get("/tasks")
def list_tasks(
    group_code: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    priority: str | None = Query(default=None),
    auth: AuthContext = Depends(
        require_any_permission(
            "admin.tasks.manage",
            "admin.tasks.read_assigned",
            "admin.tasks.assign",
            "admin.tasks.reassign",
        )
    ),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    groups_by_id = {
        g.group_id: g for g in db.scalars(select(AdminResponsibilityGroup)).all()
    }
    stmt = select(AdminTask).order_by(AdminTask.created_at.desc())

    is_unrestricted_viewer = auth.role_code == "SUPER_ADMIN" or any(
        p in auth.permissions for p in ("admin.tasks.manage", "admin.tasks.assign")
    )
    if not is_unrestricted_viewer:
        my_group_ids = get_account_group_ids(db, auth.account.account_id)
        conds = [AdminTask.assigned_admin_id == auth.account.account_id]
        if my_group_ids:
            conds.append(AdminTask.responsibility_group_id.in_(my_group_ids))
        stmt = stmt.where(or_(*conds))

    if group_code:
        grp = next(
            (g for g in groups_by_id.values() if g.group_code == group_code.strip().upper()),
            None,
        )
        if grp is None:
            return []
        stmt = stmt.where(AdminTask.responsibility_group_id == grp.group_id)
    if status_filter:
        stmt = stmt.where(AdminTask.status == status_filter.strip().upper())
    if priority:
        stmt = stmt.where(AdminTask.priority == priority.strip().upper())

    tasks = db.scalars(stmt).all()
    return [
        {
            "task_id": str(t.task_id),
            "task_type": t.task_type,
            "object_id": t.object_id,
            "title": t.title or t.task_type,
            "description": t.description or "",
            "priority": t.priority,
            "due_date": t.due_date.isoformat() if t.due_date else None,
            "responsibility_group_id": str(t.responsibility_group_id) if t.responsibility_group_id else None,
            "group_code": groups_by_id[t.responsibility_group_id].group_code
            if t.responsibility_group_id in groups_by_id
            else None,
            "required_permission": t.required_permission,
            "approval_required": t.approval_required,
            "status": t.status,
            "version": t.version,
            "assigned_admin_id": str(t.assigned_admin_id) if t.assigned_admin_id else None,
            "completed_at": t.completed_at.isoformat() if t.completed_at else None,
            "created_at": t.created_at.isoformat() if t.created_at else None,
        }
        for t in tasks
    ]


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
def create_task_endpoint(
    payload: CreateTaskRequest,
    auth: AuthContext = Depends(require_any_permission("admin.tasks.assign", "admin.tasks.manage")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_roles_and_permissions(db)
    assigned_id: uuid.UUID | None = None
    if payload.assigned_admin_user_code:
        target = db.scalar(
            select(Account).where(Account.user_code == payload.assigned_admin_user_code.strip())
        )
        if target is None or target.role.role_code not in {"ADMIN", "SUPER_ADMIN"}:
            raise HTTPException(status_code=404, detail="Target Admin account not found.")
        assigned_id = target.account_id

    task = create_routed_task(
        db,
        task_type=payload.task_type,
        object_id=payload.object_id,
        title=payload.title,
        description=payload.description,
        priority=payload.priority,
        due_date=payload.due_date,
        group_code_override=payload.group_code_override,
        assigned_admin_id=assigned_id,
        actor_account_id=auth.account.account_id,
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TASK_CREATED",
        entity_type="ADMIN_TASK",
        entity_id=str(task.task_id),
        details={"task_type": task.task_type, "priority": task.priority},
    )
    db.commit()
    return {
        "task_id": str(task.task_id),
        "task_type": task.task_type,
        "status": task.status,
        "priority": task.priority,
        "version": task.version,
        "responsibility_group_id": str(task.responsibility_group_id) if task.responsibility_group_id else None,
    }


@router.post("/tasks/{task_id}/claim")
def claim_task(
    task_id: uuid.UUID,
    payload: TaskClaimRequest,
    auth: AuthContext = Depends(require_any_permission("admin.tasks.manage", "admin.tasks.update_assigned")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = db.execute(
        update(AdminTask)
        .where(
            AdminTask.task_id == task_id,
            AdminTask.version == payload.expected_version,
            AdminTask.status.in_(["OPEN", "PENDING", "ASSIGNED"]),
        )
        .values(
            assigned_admin_id=auth.account.account_id,
            status="CLAIMED",
            version=AdminTask.version + 1,
            updated_at=utcnow(),
        )
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "TASK_CONFLICT", "message": "Task already claimed or stale version"},
        )

    db.add(
        TaskAssignmentHistory(
            task_id=task_id,
            from_admin_id=None,
            to_admin_id=auth.account.account_id,
            actor_account_id=auth.account.account_id,
            action="CLAIMED",
            reason=None,
        )
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TASK_CLAIMED",
        entity_type="ADMIN_TASK",
        entity_id=str(task_id),
    )
    db.commit()
    task = db.get(AdminTask, task_id)
    assert task is not None
    return {"task_id": str(task.task_id), "status": task.status, "version": task.version}


@router.post("/tasks/{task_id}/status")
def update_task_status(
    task_id: uuid.UUID,
    payload: TaskStatusUpdateRequest,
    auth: AuthContext = Depends(require_any_permission("admin.tasks.manage", "admin.tasks.update_assigned")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    next_status = payload.status.strip().upper()
    if next_status not in VALID_TASK_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_TASK_STATUS", "message": f"Invalid status: {next_status}"},
        )

    task = db.get(AdminTask, task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found.")

    now = utcnow()
    history = list(task.activity_history or [])
    history.append(
        {
            "at": now.isoformat(),
            "action": f"STATUS_{next_status}",
            "actor_account_id": str(auth.account.account_id),
            "reason": payload.reason,
        }
    )
    values: dict[str, Any] = {
        "status": next_status,
        "version": AdminTask.version + 1,
        "activity_history": history,
        "updated_at": now,
    }
    if next_status in {"COMPLETED", "REJECTED", "CANCELLED"}:
        values["completed_at"] = now

    res = db.execute(
        update(AdminTask)
        .where(AdminTask.task_id == task_id, AdminTask.version == payload.expected_version)
        .values(**values)
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "TASK_CONFLICT", "message": "Concurrent modification or stale version"},
        )

    db.add(
        TaskAssignmentHistory(
            task_id=task_id,
            from_admin_id=task.assigned_admin_id,
            to_admin_id=task.assigned_admin_id,
            actor_account_id=auth.account.account_id,
            action=f"STATUS_{next_status}",
            reason=payload.reason,
        )
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TASK_STATUS_UPDATED",
        entity_type="ADMIN_TASK",
        entity_id=str(task_id),
        details={"status": next_status, "reason": payload.reason},
    )
    db.commit()
    db.refresh(task)
    return {"task_id": str(task.task_id), "status": task.status, "version": task.version}


@router.post("/tasks/{task_id}/decision")
def decide_task(
    task_id: uuid.UUID,
    payload: TaskDecisionRequest,
    auth: AuthContext = Depends(require_permission("registration.review")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    now = utcnow()
    res = db.execute(
        update(AdminTask)
        .where(
            AdminTask.task_id == task_id,
            AdminTask.version == payload.expected_version,
            AdminTask.status.in_(
                ["OPEN", "CLAIMED", "PENDING", "ASSIGNED", "IN_PROGRESS", "AWAITING_APPROVAL"]
            ),
        )
        .values(
            decided_by=auth.account.account_id,
            decision_reason=payload.reason,
            status=payload.decision,
            completed_at=now if payload.decision in {"APPROVED", "REJECTED"} else None,
            version=AdminTask.version + 1,
            updated_at=now,
        )
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "TASK_DECISION_CONFLICT",
                "message": "Concurrent decision or stale task version",
            },
        )

    task = db.get(AdminTask, task_id)
    assert task is not None

    db.add(
        TaskAssignmentHistory(
            task_id=task.task_id,
            from_admin_id=task.assigned_admin_id,
            to_admin_id=task.assigned_admin_id,
            actor_account_id=auth.account.account_id,
            action="DECIDED",
            reason=f"{payload.decision}: {payload.reason}",
        )
    )

    setup_token: str | None = None
    if task.task_type == "REGISTRATION_REVIEW":
        target_account = db.get(Account, uuid.UUID(task.object_id))
        if target_account is not None:
            if payload.decision == "APPROVED":
                target_account.status = "APPROVED_PENDING_PASSWORD"
                raw = generate_opaque_token()
                db.add(
                    OnboardingToken(
                        account_id=target_account.account_id,
                        token_hash=hash_token(raw),
                        purpose="PASSWORD_SETUP",
                        expires_at=utcnow() + timedelta(hours=24),
                    )
                )
                setup_token = raw
            elif payload.decision == "REJECTED":
                target_account.status = "REJECTED"
            else:
                target_account.status = "CORRECTION_REQUIRED"

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action=f"TASK_{payload.decision}",
        entity_type="ADMIN_TASK",
        entity_id=str(task_id),
        details={"reason": payload.reason},
    )
    db.commit()

    out: dict[str, Any] = {
        "task_id": str(task.task_id),
        "status": task.status,
        "version": task.version,
    }
    if setup_token is not None:
        out["password_setup_token"] = setup_token
    return out


@router.post("/tasks/{task_id}/escalate")
def escalate_task_to_super_admin(
    task_id: uuid.UUID,
    payload: TaskEscalateRequest,
    auth: AuthContext = Depends(require_any_permission("admin.tasks.manage", "admin.tasks.escalate")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    task_existing = db.get(AdminTask, task_id)
    if task_existing is None:
        raise HTTPException(status_code=404, detail="Task not found.")
    now = utcnow()
    esc_hist = list(task_existing.escalation_history or [])
    esc_hist.append(
        {
            "at": now.isoformat(),
            "actor_account_id": str(auth.account.account_id),
            "reason": payload.reason.strip(),
        }
    )
    res = db.execute(
        update(AdminTask)
        .where(
            AdminTask.task_id == task_id,
            AdminTask.version == payload.expected_version,
            AdminTask.status.in_(
                ["OPEN", "CLAIMED", "PENDING", "ASSIGNED", "IN_PROGRESS", "AWAITING_INFORMATION"]
            ),
        )
        .values(
            decided_by=auth.account.account_id,
            decision_reason=payload.reason.strip(),
            status="ESCALATED_SUPER_ADMIN",
            escalation_history=esc_hist,
            version=AdminTask.version + 1,
            updated_at=now,
        )
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "TASK_ESCALATE_CONFLICT",
                "message": "Concurrent task modification or stale task version",
            },
        )
    task = db.get(AdminTask, task_id)
    assert task is not None
    db.add(
        TaskAssignmentHistory(
            task_id=task.task_id,
            from_admin_id=task.assigned_admin_id,
            to_admin_id=None,
            actor_account_id=auth.account.account_id,
            action="ESCALATED",
            reason=payload.reason.strip(),
        )
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TASK_ESCALATED",
        entity_type="ADMIN_TASK",
        entity_id=str(task_id),
        details={"reason": payload.reason.strip()},
    )
    db.commit()
    return {"task_id": str(task.task_id), "status": task.status, "version": task.version}


@router.post("/tasks/{task_id}/reassign")
def reassign_task(
    task_id: uuid.UUID,
    payload: TaskReassignRequest,
    auth: AuthContext = Depends(require_any_permission("admin.tasks.manage", "admin.tasks.reassign")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    target = db.scalar(
        select(Account).where(Account.user_code == payload.target_admin_user_code.strip())
    )
    if target is None or target.role.role_code not in {"ADMIN", "SUPER_ADMIN"}:
        raise HTTPException(status_code=404, detail="Target Admin account not found.")

    existing = db.get(AdminTask, task_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="Task not found.")
    prev_admin_id = existing.assigned_admin_id

    res = db.execute(
        update(AdminTask)
        .where(
            AdminTask.task_id == task_id,
            AdminTask.version == payload.expected_version,
            AdminTask.status.in_(["OPEN", "CLAIMED", "PENDING", "ASSIGNED", "IN_PROGRESS"]),
        )
        .values(
            assigned_admin_id=target.account_id,
            assigned_by=auth.account.account_id,
            status="CLAIMED",
            version=AdminTask.version + 1,
            updated_at=utcnow(),
        )
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "TASK_REASSIGN_CONFLICT",
                "message": "Concurrent task modification or stale task version",
            },
        )
    task = db.get(AdminTask, task_id)
    assert task is not None
    db.add(
        TaskAssignmentHistory(
            task_id=task.task_id,
            from_admin_id=prev_admin_id,
            to_admin_id=target.account_id,
            actor_account_id=auth.account.account_id,
            action="REASSIGNED",
            reason=payload.reason.strip() if payload.reason else None,
        )
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TASK_REASSIGNED",
        entity_type="ADMIN_TASK",
        entity_id=str(task_id),
        details={
            "target_admin_user_code": target.user_code,
            "reason": payload.reason.strip() if payload.reason else None,
        },
    )
    db.commit()
    return {
        "task_id": str(task.task_id),
        "status": task.status,
        "version": task.version,
        "assigned_admin_user_code": target.user_code,
    }


@router.get("/task-routing-rules")
def list_task_routing_rules(
    _auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, dict[str, Any]]:
    return get_task_routing_rules(db)


@router.put("/task-routing-rules")
def update_task_routing_rules(
    payload: TaskRoutingOverridesRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, dict[str, Any]]:
    existing = db.get(MasterSetting, TASK_ALLOCATION_SETTING_KEY)
    if existing is None:
        db.add(
            MasterSetting(
                setting_key=TASK_ALLOCATION_SETTING_KEY,
                setting_value=payload.overrides,
                description="Super Admin task allocation routing overrides",
                updated_by_account_id=auth.account.account_id,
            )
        )
    else:
        existing.setting_value = payload.overrides
        existing.updated_by_account_id = auth.account.account_id
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="TASK_ROUTING_OVERRIDES_UPDATED",
        entity_type="MASTER_SETTING",
        entity_id=TASK_ALLOCATION_SETTING_KEY,
        details={"overrides": payload.overrides},
    )
    db.commit()
    return get_task_routing_rules(db)
