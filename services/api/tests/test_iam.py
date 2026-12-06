from fastapi.testclient import TestClient
import pyotp
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.iam import Account, Person, Role
from app.services.iam_service import ensure_roles_and_permissions


@pytest.fixture()
def test_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    TestingSessionLocal = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False, class_=Session
    )
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        ensure_roles_and_permissions(db)
        sa_role = db.query(Role).filter(Role.role_code == "SUPER_ADMIN").one()
        person = Person(full_name="Super Admin", email="sa@irsspl.in", mobile_verified=True)
        db.add(person)
        db.flush()
        sa_secret = pyotp.random_base32()
        sa = Account(
            person_id=person.person_id,
            role_id=sa_role.role_id,
            user_code="IRSSPL-SA-000001",
            password_hash=hash_password("SuperSecurePass#2026"),
            mfa_enabled=True,
            mfa_secret=sa_secret,
            status="ACTIVE",
        )
        db.add(sa)
        db.commit()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    yield client, sa_secret
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)


def _login_with_mfa(client: TestClient, user_code: str, password: str, secret: str | None = None) -> tuple[str, str]:
    res = client.post("/api/v1/auth/login", json={"user_code": user_code, "password": password})
    assert res.status_code == 200
    body = res.json()
    assert body["mfa_required"] is True
    pending_token = body["access_token"]

    if secret is None:
        enroll = client.post(
            "/api/v1/auth/mfa/enroll",
            headers={"Authorization": f"Bearer {pending_token}"},
        )
        assert enroll.status_code == 200
        secret = enroll.json()["secret"]

    code = pyotp.TOTP(secret).now()
    verify = client.post(
        "/api/v1/auth/mfa/verify",
        json={"code": code},
        headers={"Authorization": f"Bearer {pending_token}"},
    )
    assert verify.status_code == 200
    return verify.json()["access_token"], secret


def test_ac_iam_full_onboarding_mfa_concurrency_and_revocation(test_client):
    client, sa_secret = test_client

    # 1. Self-registration for ADMIN is blocked
    bad_role = client.post(
        "/api/v1/auth/google/onboard",
        json={
            "google_subject": "sub-bad",
            "email": "bad@example.com",
            "full_name": "Bad Actor",
            "role_code": "ADMIN",
        },
    )
    assert bad_role.status_code == 403

    # 2. Student onboard via Google creates PENDING_APPROVAL + AdminTask; unapproved login blocked
    onboard = client.post(
        "/api/v1/auth/google/onboard",
        json={
            "google_subject": "sub-student-1",
            "email": "student1@example.com",
            "full_name": "Aarav Skater",
            "mobile": "9876543210",
            "role_code": "STUDENT",
        },
    )
    assert onboard.status_code == 201
    onboard_data = onboard.json()
    assert onboard_data["status"] == "PENDING_APPROVAL"
    assert onboard_data["mobile_verified"] is False
    student_code = onboard_data["user_code"]
    task_id = onboard_data["task_id"]

    # Unauthenticated cannot access /me
    assert client.get("/api/v1/me").status_code == 401
    # Unapproved account blocked from login
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"user_code": student_code, "password": "SomePassword123"},
        ).status_code
        == 403
    )

    # 3. Super Admin login requires MFA before accessing protected endpoints
    sa_pending = client.post(
        "/api/v1/auth/login",
        json={"user_code": "IRSSPL-SA-000001", "password": "SuperSecurePass#2026"},
    ).json()["access_token"]
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {sa_pending}"}).status_code == 403

    sa_token, _ = _login_with_mfa(client, "IRSSPL-SA-000001", "SuperSecurePass#2026", sa_secret)

    # Provision Admin A and Admin B
    admin_tokens = {}
    admin_ids = {}
    for label in ("A", "B"):
        adm = client.post(
            "/api/v1/admin/accounts",
            json={
                "full_name": f"Central Admin {label}",
                "email": f"admin{label.lower()}@irsspl.in",
                "permissions": ["registration.review", "admin.tasks.manage"],
            },
            headers={"Authorization": f"Bearer {sa_token}"},
        )
        assert adm.status_code == 201
        adm_data = adm.json()
        admin_ids[label] = adm_data["account_id"]
        setup = client.post(
            "/api/v1/auth/password/setup",
            json={"token": adm_data["password_setup_token"], "password": f"AdminPass#{label}2026"},
        )
        assert setup.status_code == 200
        tok, _ = _login_with_mfa(client, adm_data["user_code"], f"AdminPass#{label}2026")
        admin_tokens[label] = tok

    # 4. Concurrent approval by Admin A and Admin B: exactly one commits, second gets 409
    res_a = client.post(
        f"/api/v1/admin/tasks/{task_id}/decision",
        json={"expected_version": 1, "decision": "APPROVED", "reason": "Verified student docs"},
        headers={"Authorization": f"Bearer {admin_tokens['A']}"},
    )
    assert res_a.status_code == 200
    setup_token = res_a.json()["password_setup_token"]

    res_b = client.post(
        f"/api/v1/admin/tasks/{task_id}/decision",
        json={"expected_version": 1, "decision": "APPROVED", "reason": "Duplicate approval"},
        headers={"Authorization": f"Bearer {admin_tokens['B']}"},
    )
    assert res_b.status_code == 409

    # 5. Student sets password and logs in with permanent user_code
    pw_set = client.post(
        "/api/v1/auth/password/setup",
        json={"token": setup_token, "password": "StudentSkater#2026"},
    )
    assert pw_set.status_code == 200
    assert pw_set.json()["status"] == "ACTIVE_LIMITED"

    st_login = client.post(
        "/api/v1/auth/login",
        json={"user_code": student_code, "password": "StudentSkater#2026"},
    )
    assert st_login.status_code == 200
    st_token = st_login.json()["access_token"]

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {st_token}"})
    assert me.status_code == 200
    assert me.json()["user_code"] == student_code
    assert me.json()["role"] == "STUDENT"

    # 6. Revoking permission from Admin B immediately invalidates protected access
    revoke = client.put(
        f"/api/v1/admin/accounts/{admin_ids['B']}/permissions",
        json={"permissions": []},
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert revoke.status_code == 200
    assert (
        client.get(
            "/api/v1/admin/tasks",
            headers={"Authorization": f"Bearer {admin_tokens['B']}"},
        ).status_code
        == 403
    )

    # 7. Logout-all immediately revokes session
    assert (
        client.post(
            "/api/v1/auth/logout-all",
            headers={"Authorization": f"Bearer {st_token}"},
        ).status_code
        == 200
    )
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {st_token}"}).status_code == 401
