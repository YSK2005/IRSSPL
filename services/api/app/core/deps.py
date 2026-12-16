from dataclasses import dataclass
from datetime import datetime, timezone
import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.iam import Account, AccountPermission, AccountSession, Permission

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class AuthContext:
    account: Account
    session: AccountSession
    role_code: str
    permissions: dict[str, dict]


def _ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _load_auth_context(
    credentials: HTTPAuthorizationCredentials | None,
    db: Session,
    *,
    allow_unverified_mfa: bool = False,
) -> AuthContext:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHENTICATED", "message": "Missing bearer token"},
        )

    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_TOKEN", "message": "Invalid or expired token"},
        ) from exc

    try:
        account_id = uuid.UUID(str(payload["sub"]))
        session_id = uuid.UUID(str(payload["sid"]))
    except (KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_TOKEN", "message": "Malformed token claims"},
        ) from exc

    session = db.get(AccountSession, session_id)
    now = datetime.now(timezone.utc)
    if (
        session is None
        or session.account_id != account_id
        or session.revoked_at is not None
        or _ensure_aware(session.expires_at) <= now
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "SESSION_REVOKED", "message": "Session expired or revoked"},
        )

    account = db.get(Account, account_id)
    if account is None or account.status not in {"ACTIVE", "ACTIVE_LIMITED", "EXTERNAL_EVENT"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ACCOUNT_INACTIVE", "message": "Account is not active"},
        )

    role_code = account.role.role_code
    if not allow_unverified_mfa and account.mfa_enabled and not session.mfa_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "MFA_REQUIRED", "message": "Account requires MFA verification"},
        )

    rows = db.execute(
        select(Permission.permission_code, AccountPermission)
        .join(Permission, AccountPermission.permission_id == Permission.permission_id)
        .where(
            AccountPermission.account_id == account.account_id,
            AccountPermission.revoked_at.is_(None),
        )
    ).all()

    perms: dict[str, dict] = {}
    for perm_code, grant in rows:
        if grant.expires_at is None or _ensure_aware(grant.expires_at) > now:
            perms[perm_code] = grant.scope or {}

    return AuthContext(
        account=account,
        session=session,
        role_code=role_code,
        permissions=perms,
    )


def get_current_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthContext:
    return _load_auth_context(credentials, db, allow_unverified_mfa=False)


def get_pending_mfa_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthContext:
    return _load_auth_context(credentials, db, allow_unverified_mfa=True)


def require_roles(*allowed_roles: str):
    def _checker(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if auth.role_code not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"code": "FORBIDDEN", "message": "Insufficient role privileges"},
            )
        return auth

    return _checker


def require_permission(permission_code: str):
    def _checker(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if auth.role_code == "SUPER_ADMIN":
            return auth
        if permission_code not in auth.permissions:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "PERMISSION_DENIED",
                    "message": f"Missing required permission: {permission_code}",
                },
            )
        return auth

    return _checker


def require_any_permission(*permission_codes: str):
    def _checker(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if auth.role_code == "SUPER_ADMIN":
            return auth
        if not any(code in auth.permissions for code in permission_codes):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "PERMISSION_DENIED",
                    "message": f"Missing one of required permissions: {', '.join(permission_codes)}",
                },
            )
        return auth

    return _checker
