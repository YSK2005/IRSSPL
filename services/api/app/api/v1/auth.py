from datetime import timedelta
from typing import Any
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel, Field
import pyotp
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import AuthContext, get_current_auth, get_pending_mfa_auth
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    generate_totp_secret,
    hash_password,
    hash_token,
    utcnow,
    verify_password,
    verify_totp_code,
)
from app.db.session import get_db
from app.models.iam import (
    Account,
    AccountSession,
    AdminTask,
    OnboardingToken,
    Person,
    Role,
)
from app.services.iam_service import (
    ensure_roles_and_permissions,
    generate_user_code,
    record_audit,
)
from app.models.evt_res import EventCoach
from app.models.registration import ExternalRegistration

router = APIRouter(prefix="/auth", tags=["auth"])


class GoogleOnboardRequest(BaseModel):
    id_token: str | None = None
    google_subject: str | None = None
    email: str
    full_name: str = Field(min_length=2, max_length=160)
    mobile: str | None = Field(default=None, max_length=20)
    role_code: str = Field(default="STUDENT")


class GoogleOnboardResponse(BaseModel):
    account_id: str
    user_code: str
    status: str
    mobile_verified: bool
    task_id: str


class PasswordSetupRequest(BaseModel):
    token: str = Field(min_length=16)
    password: str = Field(min_length=10, max_length=128)


class GoogleLoginRequest(BaseModel):
    id_token: str | None = None
    google_subject: str | None = None
    email: str | None = None
    role_code: str | None = None


class LoginRequest(BaseModel):
    user_code: str | None = None
    email: str | None = None
    role_code: str | None = None
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_code: str
    role: str
    status: str
    mfa_required: bool


class MfaEnrollRequest(BaseModel):
    current_code: str | None = None
    recovery_token: str | None = None


class MfaEnrollResponse(BaseModel):
    secret: str
    provisioning_uri: str


class MfaVerifyRequest(BaseModel):
    code: str = Field(min_length=6, max_length=8)


class RecoverRequest(BaseModel):
    user_code: str
    id_token: str | None = None
    google_subject: str | None = None
    email: str | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=10, max_length=128)


class MfaDisableRequest(BaseModel):
    current_code: str | None = None
    password: str | None = None


class ExternalCoachLoginRequest(BaseModel):
    accreditation_code: str = Field(min_length=4, max_length=32)
    email: str = Field(min_length=5, max_length=255)


def verify_google_assertion(
    *,
    id_token: str | None,
    google_subject: str | None,
    email: str | None,
) -> tuple[str, str]:
    settings = get_settings()
    if settings.google_client_id:
        if not id_token:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "MISSING_GOOGLE_TOKEN", "message": "Google ID token is required"},
            )
        try:
            info = google_id_token.verify_oauth2_token(
                id_token,
                google_requests.Request(),
                settings.google_client_id,
            )
            return str(info["sub"]), str(info["email"]).strip().lower()
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"code": "INVALID_GOOGLE_TOKEN", "message": "Google verification failed"},
            ) from exc

    if settings.environment not in {"development", "test"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "GOOGLE_AUTH_UNAVAILABLE",
                "message": "Google OAuth client ID is not configured",
            },
        )
    normalized_email = email.strip().lower() if email else ""
    if not google_subject and not normalized_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "GOOGLE_AUTH_UNAVAILABLE",
                "message": "Google identity details are required",
            },
        )
    sub = google_subject.strip() if google_subject else f"dev-google-{normalized_email}"
    return sub, normalized_email


def _verify_google_identity(payload: GoogleOnboardRequest) -> tuple[str, str]:
    settings = get_settings()
    if not settings.google_client_id and not payload.google_subject:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "GOOGLE_AUTH_UNAVAILABLE",
                "message": "Google OAuth client ID is not configured",
            },
        )
    return verify_google_assertion(
        id_token=payload.id_token,
        google_subject=payload.google_subject,
        email=payload.email,
    )


@router.post("/google/onboard", response_model=GoogleOnboardResponse, status_code=201)
def google_onboard(
    payload: GoogleOnboardRequest,
    db: Session = Depends(get_db),
) -> GoogleOnboardResponse:
    if payload.role_code not in {"STUDENT", "COACH"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "ROLE_NOT_SELF_SERVICE",
                "message": "Only STUDENT or COACH may self-register",
            },
        )

    ensure_roles_and_permissions(db)
    google_sub, verified_email = _verify_google_identity(payload)

    existing_sub = db.scalar(select(Account).where(Account.google_subject == google_sub))
    if existing_sub is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "DUPLICATE_GOOGLE_ACCOUNT", "message": "Google identity already registered"},
        )

    existing_email = db.scalar(select(Person).where(Person.email == verified_email))
    if existing_email is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "DUPLICATE_IDENTITY", "message": "Email already registered; human review required"},
        )

    role = db.scalar(select(Role).where(Role.role_code == payload.role_code))
    assert role is not None

    person = Person(
        full_name=payload.full_name,
        email=verified_email,
        mobile=payload.mobile,
        mobile_verified=False,
    )
    db.add(person)
    db.flush()

    user_code = generate_user_code(db, payload.role_code)
    account = Account(
        person_id=person.person_id,
        role_id=role.role_id,
        user_code=user_code,
        google_subject=google_sub,
        status="PENDING_APPROVAL",
    )
    db.add(account)
    db.flush()

    task = AdminTask(
        task_type="REGISTRATION_REVIEW",
        object_id=str(account.account_id),
        status="OPEN",
    )
    db.add(task)
    db.flush()

    record_audit(
        db,
        actor_account_id=None,
        action="ONBOARD_SUBMITTED",
        entity_type="ACCOUNT",
        entity_id=str(account.account_id),
        details={"role": payload.role_code, "user_code": user_code},
    )
    db.commit()

    return GoogleOnboardResponse(
        account_id=str(account.account_id),
        user_code=user_code,
        status=account.status,
        mobile_verified=person.mobile_verified,
        task_id=str(task.task_id),
    )


@router.post("/password/setup")
def setup_password(
    payload: PasswordSetupRequest,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    token_row = db.scalar(
        select(OnboardingToken).where(OnboardingToken.token_hash == hash_token(payload.token))
    )
    now = utcnow()
    if token_row is None or token_row.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_SETUP_TOKEN", "message": "Token invalid or already used"},
        )
    exp = token_row.expires_at
    if exp.tzinfo is None:
        from datetime import timezone

        exp = exp.replace(tzinfo=timezone.utc)
    if exp <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "EXPIRED_SETUP_TOKEN", "message": "Setup token has expired"},
        )

    account = db.get(Account, token_row.account_id)
    if account is None or account.status in {"SUSPENDED", "REVOKED", "PENDING_APPROVAL"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ACCOUNT_NOT_APPROVED", "message": "Account is not eligible for password setup"},
        )

    account.password_hash = hash_password(payload.password)
    account.failed_attempts = 0
    if account.status == "APPROVED_PENDING_PASSWORD":
        role_code = account.role.role_code
        account.status = "ACTIVE" if role_code in {"ADMIN", "SUPER_ADMIN"} else "ACTIVE_LIMITED"
    token_row.used_at = now

    record_audit(
        db,
        actor_account_id=account.account_id,
        action="PASSWORD_SET",
        entity_type="ACCOUNT",
        entity_id=str(account.account_id),
        details={"purpose": token_row.purpose},
    )
    db.commit()
    return {"status": account.status, "user_code": account.user_code}


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


@router.post("/password/change")
def change_password(
    payload: PasswordChangeRequest,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if not auth.account.password_hash or not verify_password(
        payload.current_password, auth.account.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_PASSWORD", "message": "Current password is incorrect"},
        )
    auth.account.password_hash = hash_password(payload.new_password)
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PASSWORD_CHANGED",
        entity_type="ACCOUNT",
        entity_id=str(auth.account.account_id),
    )
    db.commit()
    return {"status": "password_updated"}


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    account: Account | None = None
    raw_identifier = (payload.email or payload.user_code or "").strip()
    if "@" in raw_identifier:
        normalized_email = raw_identifier.lower()
        candidates = db.scalars(
            select(Account)
            .join(Person, Person.person_id == Account.person_id)
            .where(Person.email == normalized_email)
        ).all()
        if payload.role_code:
            account = next(
                (a for a in candidates if a.role.role_code == payload.role_code),
                None,
            )
        elif candidates:
            account = next(
                (a for a in candidates if a.status in {"ACTIVE", "ACTIVE_LIMITED"}),
                candidates[0],
            )
    elif raw_identifier:
        account = db.scalar(select(Account).where(Account.user_code == raw_identifier))

    if account is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "Invalid credentials"},
        )

    if account.status not in {"ACTIVE", "ACTIVE_LIMITED", "EXTERNAL_EVENT"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ACCOUNT_NOT_ACTIVE", "message": f"Account status is {account.status}"},
        )

    if account.failed_attempts >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"code": "ACCOUNT_LOCKED", "message": "Too many failed login attempts"},
        )

    if not account.password_hash or not verify_password(payload.password, account.password_hash):
        account.failed_attempts += 1
        record_audit(
            db,
            actor_account_id=account.account_id,
            action="LOGIN_FAILED",
            entity_type="ACCOUNT",
            entity_id=str(account.account_id),
            details={"failed_attempts": account.failed_attempts},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "Invalid credentials"},
        )

    account.failed_attempts = 0
    role_code = account.role.role_code
    mfa_required = False if role_code in {"ADMIN", "SUPER_ADMIN"} else bool(account.mfa_enabled)

    session = AccountSession(
        account_id=account.account_id,
        mfa_verified=True if role_code in {"ADMIN", "SUPER_ADMIN"} else not mfa_required,
        expires_at=utcnow() + timedelta(hours=8),
    )
    db.add(session)
    db.flush()

    token = create_access_token(
        subject_account_id=str(account.account_id),
        user_code=account.user_code,
        role_code=role_code,
        session_id=str(session.session_id),
        mfa_verified=session.mfa_verified,
    )

    record_audit(
        db,
        actor_account_id=account.account_id,
        action="LOGIN_SUCCEEDED",
        entity_type="ACCOUNT_SESSION",
        entity_id=str(session.session_id),
        details={"mfa_required": mfa_required},
    )
    db.commit()

    return LoginResponse(
        access_token=token,
        user_code=account.user_code,
        role=role_code,
        status=account.status,
        mfa_required=mfa_required,
    )


@router.post("/google/login", response_model=LoginResponse)
def google_login(payload: GoogleLoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    google_sub, verified_email = verify_google_assertion(
        id_token=payload.id_token,
        google_subject=payload.google_subject,
        email=payload.email,
    )
    account = db.scalar(select(Account).where(Account.google_subject == google_sub))
    if account is None and verified_email:
        candidates = db.scalars(
            select(Account)
            .join(Person, Person.person_id == Account.person_id)
            .where(Person.email == verified_email)
        ).all()
        if payload.role_code:
            account = next(
                (a for a in candidates if a.role.role_code == payload.role_code),
                candidates[0] if candidates else None,
            )
        elif candidates:
            account = next(
                (a for a in candidates if a.status in {"ACTIVE", "ACTIVE_LIMITED"}),
                candidates[0],
            )
        if account is not None and not account.google_subject:
            account.google_subject = google_sub

    if account is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "GOOGLE_ACCOUNT_NOT_FOUND",
                "message": "No registered IRSSPL account matches this Google account. Please register first.",
            },
        )

    if account.role.role_code in {"ADMIN", "SUPER_ADMIN"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "GOOGLE_LOGIN_DISABLED_FOR_PRIVILEGED",
                "message": "Admins and Super Admins must sign in with User ID and password.",
            },
        )

    if account.status not in {"ACTIVE", "ACTIVE_LIMITED"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ACCOUNT_NOT_ACTIVE", "message": f"Account status is {account.status}"},
        )

    if account.failed_attempts >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"code": "ACCOUNT_LOCKED", "message": "Too many failed login attempts"},
        )

    role_code = account.role.role_code
    mfa_required = False if role_code in {"ADMIN", "SUPER_ADMIN"} else bool(account.mfa_enabled)
    session = AccountSession(
        account_id=account.account_id,
        mfa_verified=True if role_code in {"ADMIN", "SUPER_ADMIN"} else not mfa_required,
        expires_at=utcnow() + timedelta(hours=8),
    )
    db.add(session)
    db.flush()

    token = create_access_token(
        subject_account_id=str(account.account_id),
        user_code=account.user_code,
        role_code=role_code,
        session_id=str(session.session_id),
        mfa_verified=session.mfa_verified,
    )

    record_audit(
        db,
        actor_account_id=account.account_id,
        action="LOGIN_GOOGLE_SUCCEEDED",
        entity_type="ACCOUNT_SESSION",
        entity_id=str(session.session_id),
        details={"mfa_required": mfa_required, "role": role_code},
    )
    db.commit()

    return LoginResponse(
        access_token=token,
        user_code=account.user_code,
        role=role_code,
        status=account.status,
        mfa_required=mfa_required,
    )


@router.post("/mfa/enroll", response_model=MfaEnrollResponse)
def enroll_mfa(
    payload: MfaEnrollRequest | None = None,
    auth: AuthContext = Depends(get_pending_mfa_auth),
    db: Session = Depends(get_db),
) -> MfaEnrollResponse:
    if auth.account.mfa_enabled:
        authorized = False
        if payload and payload.current_code and auth.account.mfa_secret:
            authorized = verify_totp_code(auth.account.mfa_secret, payload.current_code)
        elif payload and payload.recovery_token:
            tok = db.scalar(
                select(OnboardingToken).where(
                    OnboardingToken.account_id == auth.account.account_id,
                    OnboardingToken.purpose == "RECOVERY",
                    OnboardingToken.token_hash == hash_token(payload.recovery_token),
                    OnboardingToken.used_at.is_(None),
                )
            )
            if tok is not None and tok.expires_at.replace(tzinfo=tok.expires_at.tzinfo or utcnow().tzinfo) > utcnow():
                tok.used_at = utcnow()
                authorized = True
        if not authorized:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "MFA_REPLACEMENT_FORBIDDEN",
                    "message": "Active MFA cannot be overwritten without verifying current TOTP or a recovery token",
                },
            )

    secret = generate_totp_secret()
    auth.account.mfa_secret = secret
    uri = pyotp.TOTP(secret).provisioning_uri(
        name=auth.account.user_code,
        issuer_name="IRSSPL",
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="MFA_ENROLLMENT_STARTED",
        entity_type="ACCOUNT",
        entity_id=str(auth.account.account_id),
    )
    db.commit()
    return MfaEnrollResponse(secret=secret, provisioning_uri=uri)


@router.post("/mfa/verify", response_model=LoginResponse)
def verify_mfa(
    payload: MfaVerifyRequest,
    auth: AuthContext = Depends(get_pending_mfa_auth),
    db: Session = Depends(get_db),
) -> LoginResponse:
    if not auth.account.mfa_secret or not verify_totp_code(auth.account.mfa_secret, payload.code):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_MFA_CODE", "message": "Invalid authenticator code"},
        )

    auth.account.mfa_enabled = True
    auth.session.mfa_verified = True
    db.flush()

    token = create_access_token(
        subject_account_id=str(auth.account.account_id),
        user_code=auth.account.user_code,
        role_code=auth.role_code,
        session_id=str(auth.session.session_id),
        mfa_verified=True,
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="MFA_VERIFIED",
        entity_type="ACCOUNT_SESSION",
        entity_id=str(auth.session.session_id),
    )
    db.commit()

    return LoginResponse(
        access_token=token,
        user_code=auth.account.user_code,
        role=auth.role_code,
        status=auth.account.status,
        mfa_required=False,
    )


@router.post("/recover")
def recover_account(payload: RecoverRequest, db: Session = Depends(get_db)) -> dict[str, str]:
    verified_sub, verified_email = verify_google_assertion(
        id_token=payload.id_token,
        google_subject=payload.google_subject,
        email=payload.email,
    )
    account = db.scalar(select(Account).where(Account.user_code == payload.user_code))
    if (
        account is None
        or account.status == "EXTERNAL_EVENT"
        or not account.google_subject
        or account.google_subject != verified_sub
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "RECOVERY_DENIED", "message": "Verified Google identity mismatch"},
        )
    if verified_email and account.person and account.person.email.strip().lower() != verified_email:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "RECOVERY_DENIED", "message": "Verified Google identity mismatch"},
        )

    raw_token = generate_opaque_token()
    db.add(
        OnboardingToken(
            account_id=account.account_id,
            token_hash=hash_token(raw_token),
            purpose="RECOVERY",
            expires_at=utcnow() + timedelta(minutes=30),
        )
    )
    record_audit(
        db,
        actor_account_id=account.account_id,
        action="RECOVERY_ISSUED",
        entity_type="ACCOUNT",
        entity_id=str(account.account_id),
    )
    db.commit()
    return {"recovery_token": raw_token}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if auth.account.status == "EXTERNAL_EVENT":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "EXTERNAL_COACH_RESTRICTED", "message": "External event accounts do not manage persistent passwords."},
        )
    if not auth.account.password_hash or not verify_password(
        payload.current_password, auth.account.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CURRENT_PASSWORD", "message": "Current password is incorrect"},
        )
    auth.account.password_hash = hash_password(payload.new_password)
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PASSWORD_CHANGED",
        entity_type="ACCOUNT",
        entity_id=str(auth.account.account_id),
    )
    db.commit()
    return {"status": "password_updated"}


@router.get("/sessions")
def list_active_sessions(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    now = utcnow()
    rows = db.scalars(
        select(AccountSession)
        .where(
            AccountSession.account_id == auth.account.account_id,
            AccountSession.revoked_at.is_(None),
        )
        .order_by(AccountSession.created_at.desc())
    ).all()
    items: list[dict[str, Any]] = []
    for s in rows:
        exp = s.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=now.tzinfo)
        if exp <= now:
            continue
        items.append(
            {
                "session_id": str(s.session_id),
                "created_at": s.created_at.isoformat(),
                "expires_at": exp.isoformat(),
                "mfa_verified": s.mfa_verified,
                "is_current": s.session_id == auth.session.session_id,
            }
        )
    return items


@router.post("/sessions/{session_id}/revoke")
def revoke_session(
    session_id: str,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    try:
        sid = uuid.UUID(session_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    sess = db.get(AccountSession, sid)
    if sess is None or sess.account_id != auth.account.account_id:
        raise HTTPException(status_code=404, detail="Session not found")
    if sess.revoked_at is None:
        sess.revoked_at = utcnow()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SESSION_REVOKED",
        entity_type="ACCOUNT_SESSION",
        entity_id=str(sess.session_id),
    )
    db.commit()
    return {"status": "session_revoked"}


@router.post("/mfa/disable")
def disable_optional_mfa(
    payload: MfaDisableRequest,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if auth.role_code in {"ADMIN", "SUPER_ADMIN"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "MFA_POLICY_MANAGED", "message": "Admin MFA settings are governed separately"},
        )
    if auth.account.mfa_enabled:
        ok = False
        if payload.current_code and auth.account.mfa_secret:
            ok = verify_totp_code(auth.account.mfa_secret, payload.current_code)
        elif payload.password and auth.account.password_hash:
            ok = verify_password(payload.password, auth.account.password_hash)
        if not ok:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"code": "VERIFICATION_REQUIRED", "message": "Provide a valid MFA code or password"},
            )
    auth.account.mfa_enabled = False
    auth.account.mfa_secret = None
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="MFA_DISABLED",
        entity_type="ACCOUNT",
        entity_id=str(auth.account.account_id),
    )
    db.commit()
    return {"status": "mfa_disabled"}


@router.post("/external-coach/login", response_model=LoginResponse)
def login_external_coach(
    payload: ExternalCoachLoginRequest,
    db: Session = Depends(get_db),
) -> LoginResponse:
    code = payload.accreditation_code.strip()
    email = payload.email.strip().lower()
    ext_reg = db.scalar(
        select(ExternalRegistration).where(
            ExternalRegistration.accreditation_code == code,
            ExternalRegistration.participant_type == "EXTERNAL_COACH",
            ExternalRegistration.email == email,
        )
    )
    if ext_reg is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "INVALID_EXTERNAL_CREDENTIALS",
                "message": "External coach accreditation code or email not found.",
            },
        )
    now = utcnow()
    active_ec = db.scalar(
        select(EventCoach).where(
            EventCoach.coach_code == code,
            EventCoach.coach_source == "EXTERNAL",
            EventCoach.credential_status == "ACTIVE",
        )
    )
    if active_ec is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "EXTERNAL_COACH_NOT_VERIFIED",
                "message": "External coach access requires Admin competition verification first.",
            },
        )
    if active_ec.expires_at is not None:
        exp_at = active_ec.expires_at
        if exp_at.tzinfo is None:
            exp_at = exp_at.replace(tzinfo=now.tzinfo)
        if exp_at <= now:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "EXTERNAL_CREDENTIAL_EXPIRED",
                    "message": "Event-scoped external coach access has expired.",
                },
            )

    ensure_roles_and_permissions(db)
    coach_role = db.scalar(select(Role).where(Role.role_code == "COACH"))
    assert coach_role is not None
    account = db.scalar(select(Account).where(Account.user_code == code))
    if account is None:
        account = Account(
            person_id=ext_reg.person_id,
            role_id=coach_role.role_id,
            user_code=code,
            status="EXTERNAL_EVENT",
            mfa_enabled=False,
        )
        db.add(account)
        db.flush()

    session = AccountSession(
        account_id=account.account_id,
        mfa_verified=False,
        expires_at=now + timedelta(hours=8),
    )
    db.add(session)
    db.flush()
    token = create_access_token(
        subject_account_id=str(account.account_id),
        user_code=account.user_code,
        role_code="COACH",
        session_id=str(session.session_id),
        mfa_verified=False,
    )
    record_audit(
        db,
        actor_account_id=account.account_id,
        action="EXTERNAL_COACH_LOGIN_SUCCEEDED",
        entity_type="ACCOUNT_SESSION",
        entity_id=str(session.session_id),
        details={"event_code": ext_reg.event_code},
    )
    db.commit()
    return LoginResponse(
        access_token=token,
        user_code=account.user_code,
        role="COACH",
        status=account.status,
        mfa_required=False,
    )


@router.post("/logout")
def logout(
    auth: AuthContext = Depends(get_pending_mfa_auth),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    auth.session.revoked_at = utcnow()
    db.commit()
    return {"status": "logged_out"}


@router.post("/logout-all")
def logout_all(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    db.execute(
        update(AccountSession)
        .where(
            AccountSession.account_id == auth.account.account_id,
            AccountSession.revoked_at.is_(None),
        )
        .values(revoked_at=utcnow())
    )
    db.commit()
    return {"status": "all_sessions_revoked"}


@router.get("/me")
def get_me(auth: AuthContext = Depends(get_current_auth)) -> dict[str, Any]:
    return {
        "account_id": str(auth.account.account_id),
        "user_code": auth.account.user_code,
        "full_name": auth.account.person.full_name,
        "email": auth.account.person.email,
        "role": auth.role_code,
        "status": auth.account.status,
        "mfa_verified": auth.session.mfa_verified,
        "mfa_enabled": auth.account.mfa_enabled,
        "restricted_mode": auth.account.status == "EXTERNAL_EVENT"
        or auth.account.user_code.startswith("EXT-CO-"),
        "permissions": auth.permissions,
    }
