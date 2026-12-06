from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.admin_ops import Competition
from app.models.iam import Account, AccountSession, Person, Role
from app.models.registration import GuardianLink
from app.services.iam_service import ensure_roles_and_permissions


def _build_test_client() -> tuple[TestClient, sessionmaker]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app), TestingSessionLocal


def test_step5_3_student_guardian_scope_and_portal_flows() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            parent_person = Person(
                full_name="Parent Athlete",
                email="parent.guard@irsspl.test",
                mobile="9000000301",
            )
            child_person = Person(
                full_name="Ward Skater",
                email="ward.skater@irsspl.test",
                mobile="9000000302",
            )
            other_person = Person(
                full_name="Unrelated Skater",
                email="other.skater@irsspl.test",
                mobile="9000000303",
            )
            db.add_all([parent_person, child_person, other_person])
            db.flush()

            parent_acc = Account(
                person_id=parent_person.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-920001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            child_acc = Account(
                person_id=child_person.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-920002",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            other_acc = Account(
                person_id=other_person.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-920003",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            db.add_all([parent_acc, child_acc, other_acc])
            db.flush()

            db.add(
                GuardianLink(
                    guardian_account_id=parent_acc.account_id,
                    guardian_email="parent.guard@irsspl.test",
                    guardian_name="Parent Athlete",
                    athlete_person_id=child_person.person_id,
                    relationship="Parent",
                    verification_status="VERIFIED",
                )
            )

            comp = Competition(
                event_code="IRSSPL-CHALLENGE-26",
                title="IRSSPL Challenge 2026",
                venue="Delhi Banked Track",
                event_tier="ORDINARY",
                starts_at=datetime.now(timezone.utc) + timedelta(days=10),
                ends_at=datetime.now(timezone.utc) + timedelta(days=11),
                status="SCHEDULED",
                created_by_account_id=parent_acc.account_id,
            )
            db.add(comp)

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            sess = AccountSession(
                account_id=parent_acc.account_id, mfa_verified=False, expires_at=exp
            )
            db.add(sess)
            db.commit()

            event_id = str(comp.event_id)
            token = create_access_token(
                subject_account_id=str(parent_acc.account_id),
                user_code=parent_acc.user_code,
                role_code="STUDENT",
                session_id=str(sess.session_id),
                mfa_verified=False,
            )

        headers = {"Authorization": f"Bearer {token}"}

        # 1. Child switcher lists SELF + verified WARD
        r_children = client.get("/api/v1/student/children", headers=headers)
        assert r_children.status_code == 200
        codes = {c["user_code"]: c["relationship"] for c in r_children.json()}
        assert codes["IRSSPL-ST-920001"] == "SELF"
        assert codes["IRSSPL-ST-920002"] == "WARD"

        # 2. Record-scope blocks unrelated student
        r_denied = client.get(
            "/api/v1/student/profile?target_user_code=IRSSPL-ST-920003",
            headers=headers,
        )
        assert r_denied.status_code == 403

        # 3. Ward profile & membership (PENDING_PAYMENT by default)
        r_ward_prof = client.get(
            "/api/v1/student/profile?target_user_code=IRSSPL-ST-920002",
            headers=headers,
        )
        assert r_ward_prof.status_code == 200
        assert r_ward_prof.json()["full_name"] == "Ward Skater"

        r_mem = client.get(
            "/api/v1/student/membership?target_user_code=IRSSPL-ST-920002",
            headers=headers,
        )
        assert r_mem.status_code == 200
        assert r_mem.json()["status"] == "PENDING_PAYMENT"

        # 4. Leave request + training
        r_leave = client.post(
            "/api/v1/student/leave-requests?target_user_code=IRSSPL-ST-920002",
            headers=headers,
            json={
                "from_date": "2026-12-15",
                "to_date": "2026-12-16",
                "reason": "School exams",
            },
        )
        assert r_leave.status_code == 201
        r_trn = client.get(
            "/api/v1/student/training?target_user_code=IRSSPL-ST-920002",
            headers=headers,
        )
        assert r_trn.status_code == 200
        assert len(r_trn.json()["leave_requests"]) == 1

        # 5. Competition entry with Bring-Your-Own-Coach (BYOC)
        r_entry = client.post(
            f"/api/v1/student/competitions/{event_id}/enter?target_user_code=IRSSPL-ST-920002",
            headers=headers,
            json={
                "category": "500m Sprint",
                "coach_user_code": "IRSSPL-CO-000001",
            },
        )
        assert r_entry.status_code == 201
        assert r_entry.json()["byoc_status"] == "PENDING_COACH"

        # 6. Consent update
        r_cons = client.put(
            "/api/v1/student/consent?target_user_code=IRSSPL-ST-920002",
            headers=headers,
            json={"media_consent": True, "marketing_consent": False},
        )
        assert r_cons.status_code == 200
        assert r_cons.json()["media_consent"] is True
    finally:
        app.dependency_overrides.clear()
