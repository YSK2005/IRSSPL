from datetime import timedelta
from typing import Any
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, require_permission, require_roles
from app.core.security import generate_opaque_token, hash_token, utcnow
from app.db.session import get_db
from app.models.iam import (
    Account,
    AccountPermission,
    AdminTask,
    OnboardingToken,
    Permission,
    Person,
    Role,
)
from app.services.iam_service import (
    ensure_roles_and_permissions,
    generate_user_code,
    record_audit,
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

    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PERMISSIONS_UPDATED",
        entity_type="ACCOUNT",
        entity_id=str(account_id),
        details={"permissions": payload.permissions},
    )
    db.commit()
    return {"account_id": str(account_id), "permissions": payload.permissions}


@router.get("/tasks")
def list_tasks(
    _: AuthContext = Depends(require_permission("admin.tasks.manage")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    tasks = db.scalars(select(AdminTask).order_by(AdminTask.created_at.desc())).all()
    return [
        {
            "task_id": str(t.task_id),
            "task_type": t.task_type,
            "object_id": t.object_id,
            "status": t.status,
            "version": t.version,
            "assigned_admin_id": str(t.assigned_admin_id) if t.assigned_admin_id else None,
        }
        for t in tasks
    ]


@router.post("/tasks/{task_id}/claim")
def claim_task(
    task_id: uuid.UUID,
    payload: TaskClaimRequest,
    auth: AuthContext = Depends(require_permission("admin.tasks.manage")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = db.execute(
        update(AdminTask)
        .where(
            AdminTask.task_id == task_id,
            AdminTask.version == payload.expected_version,
            AdminTask.status == "OPEN",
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


@router.post("/tasks/{task_id}/decision")
def decide_task(
    task_id: uuid.UUID,
    payload: TaskDecisionRequest,
    auth: AuthContext = Depends(require_permission("registration.review")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = db.execute(
        update(AdminTask)
        .where(
            AdminTask.task_id == task_id,
            AdminTask.version == payload.expected_version,
            AdminTask.status.in_(["OPEN", "CLAIMED"]),
        )
        .values(
            decided_by=auth.account.account_id,
            decision_reason=payload.reason,
            status=payload.decision,
            version=AdminTask.version + 1,
            updated_at=utcnow(),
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
    auth: AuthContext = Depends(require_permission("admin.tasks.manage")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = db.execute(
        update(AdminTask)
        .where(
            AdminTask.task_id == task_id,
            AdminTask.version == payload.expected_version,
            AdminTask.status.in_(["OPEN", "CLAIMED"]),
        )
        .values(
            decided_by=auth.account.account_id,
            decision_reason=payload.reason.strip(),
            status="ESCALATED_SUPER_ADMIN",
            version=AdminTask.version + 1,
            updated_at=utcnow(),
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
    auth: AuthContext = Depends(require_permission("admin.tasks.manage")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    target = db.scalar(
        select(Account).where(Account.user_code == payload.target_admin_user_code.strip())
    )
    if target is None or target.role.role_code not in {"ADMIN", "SUPER_ADMIN"}:
        raise HTTPException(status_code=404, detail="Target Admin account not found.")

    res = db.execute(
        update(AdminTask)
        .where(
            AdminTask.task_id == task_id,
            AdminTask.version == payload.expected_version,
            AdminTask.status.in_(["OPEN", "CLAIMED"]),
        )
        .values(
            assigned_admin_id=target.account_id,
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
