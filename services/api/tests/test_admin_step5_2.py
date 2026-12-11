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
from app.models.iam import Account, AccountPermission, AccountSession, Permission, Person, Role
from app.models.superadmin import Academy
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


def test_step5_2_admin_portal_operations() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            admin_person = Person(
                full_name="Central Admin Ops",
                email="admin.ops@irsspl.test",
                mobile="9000000201",
            )
            student_person = Person(
                full_name="Student Denial Check",
                email="student.check@irsspl.test",
                mobile="9000000202",
            )
            db.add_all([admin_person, student_person])
            db.flush()

            admin_acc = Account(
                person_id=admin_person.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-910001",
                password_hash=hash_password("AdminPass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            student_acc = Account(
                person_id=student_person.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-910002",
                password_hash=hash_password("StudentPass!1234"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            db.add_all([admin_acc, student_acc])
            db.flush()
            for perm in db.scalars(select(Permission)).all():
                db.add(
                    AccountPermission(
                        account_id=admin_acc.account_id,
                        permission_id=perm.permission_id,
                    )
                )
            db.flush()

            acad = Academy(
                code="ACAD-MUM-01",
                name="IRSSPL Mumbai Rink",
                address="Bandra Rink Complex",
                city="Mumbai",
                district="Mumbai",
                state="Maharashtra",
                pin_code="400050",
                capacity=120,
                status="ACTIVE",
                created_by_account_id=admin_acc.account_id,
            )
            db.add(acad)

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            ad_sess = AccountSession(
                account_id=admin_acc.account_id, mfa_verified=True, expires_at=exp
            )
            st_sess = AccountSession(
                account_id=student_acc.account_id, mfa_verified=False, expires_at=exp
            )
            db.add_all([ad_sess, st_sess])
            db.commit()

            academy_id = str(acad.academy_id)
            admin_token = create_access_token(
                subject_account_id=str(admin_acc.account_id),
                user_code=admin_acc.user_code,
                role_code="ADMIN",
                session_id=str(ad_sess.session_id),
                mfa_verified=True,
            )
            student_token = create_access_token(
                subject_account_id=str(student_acc.account_id),
                user_code=student_acc.user_code,
                role_code="STUDENT",
                session_id=str(st_sess.session_id),
                mfa_verified=False,
            )

        # 1. Student denied
        assert (
            client.get(
                "/api/v1/admin/ops/overview",
                headers={"Authorization": f"Bearer {student_token}"},
            ).status_code
            == 403
        )

        headers = {"Authorization": f"Bearer {admin_token}"}

        # 2. Submit minor student registration & approve -> issues permanent User ID
        r_sub = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "new.skater@gmail.com",
                "full_name": "New Skater",
                "dob": "2013-07-15",
                "gender": "Female",
                "blood_group": "A+",
                "mobile": "9844444444",
                "address": "22 Marine Drive",
                "pin_code": "400020",
                "academy_preference": "IRSSPL Mumbai Rink",
                "skate_type": "INLINE",
                "skill_level": "Competitive",
                "emergency_contact_name": "Parent M",
                "emergency_contact_phone": "9844444440",
                "fitness_declared": True,
                "media_consent": True,
                "guardian_name": "Parent M",
                "guardian_email": "parent.m@gmail.com",
                "guardian_relationship": "Father",
                "guardian_consent_verified": True,
            },
        )
        assert r_sub.status_code == 201
        app_id = r_sub.json()["application_id"]

        r_ver = client.post(
            f"/api/v1/admin/ops/registrations/{app_id}/verify",
            headers=headers,
            json={"decision": "APPROVED", "note": "Verified all documents"},
        )
        assert r_ver.status_code == 200
        assert r_ver.json()["issued_user_code"].startswith("IRSSPL-ST-")
        assert r_ver.json()["setup_token"]

        # 3. Guardian links
        r_links = client.get("/api/v1/admin/ops/guardian-links", headers=headers)
        assert r_links.status_code == 200
        link_id = r_links.json()[0]["link_id"]
        r_rev = client.patch(
            f"/api/v1/admin/ops/guardian-links/{link_id}",
            headers=headers,
            json={"verification_status": "REVOKED"},
        )
        assert r_rev.status_code == 200
        assert r_rev.json()["verification_status"] == "REVOKED"

        # 4. Batches & coach assignment
        r_batch = client.post(
            "/api/v1/admin/ops/batches",
            headers=headers,
            json={
                "academy_id": academy_id,
                "name": "Evening Sprint Squad",
                "category": "Speed Junior",
                "schedule_summary": "Mon/Wed/Fri 17:00-18:30",
                "capacity": 25,
            },
        )
        assert r_batch.status_code == 201
        batch_id = r_batch.json()["batch_id"]
        r_assign = client.patch(
            f"/api/v1/admin/ops/batches/{batch_id}/coach",
            headers=headers,
            json={"coach_user_code": "IRSSPL-CO-000001"},
        )
        assert r_assign.status_code == 200
        assert r_assign.json()["coach_user_code"] == "IRSSPL-CO-000001"

        # 5. Competitions & manual result confirmation
        r_comp = client.post(
            "/api/v1/admin/ops/competitions",
            headers=headers,
            json={
                "event_code": "IRSSPL-MUM-26",
                "title": "Mumbai Open Track",
                "venue": "Mumbai Banked Rink",
                "event_tier": "ORDINARY",
                "starts_at": "2026-12-20T09:00:00Z",
                "ends_at": "2026-12-21T18:00:00Z",
            },
        )
        assert r_comp.status_code == 201
        event_id = r_comp.json()["event_id"]

        r_res = client.post(
            "/api/v1/admin/ops/results",
            headers=headers,
            json={
                "event_id": event_id,
                "athlete_code": "IRSSPL-ST-910002",
                "athlete_name": "Student Denial Check",
                "category": "300m Time Trial",
                "position": 1,
                "official_time_ms": 28450,
                "points": 10,
            },
        )
        assert r_res.status_code == 201
        result_id = r_res.json()["result_id"]

        r_conf = client.post(f"/api/v1/admin/ops/results/{result_id}/confirm", headers=headers)
        assert r_conf.status_code == 200
        assert r_conf.json()["result_status"] == "FINAL"
        assert r_conf.json()["qualification_confirmed"] is True

        # 6. Routine finance invoices
        r_inv = client.post(
            "/api/v1/admin/ops/invoices",
            headers=headers,
            json={
                "person_email": "new.skater@gmail.com",
                "user_code": r_ver.json()["issued_user_code"],
                "description": "Annual Student Membership",
                "amount_minor": 250000,
            },
        )
        assert r_inv.status_code == 201
        inv_id = r_inv.json()["invoice_id"]

        r_paid = client.post(
            f"/api/v1/admin/ops/invoices/{inv_id}/mark-paid",
            headers=headers,
            json={"payment_ref": "UPI-2026-9911"},
        )
        assert r_paid.status_code == 200
        assert r_paid.json()["status"] == "PAID"

        r_ov = client.get("/api/v1/admin/ops/overview", headers=headers)
        assert r_ov.status_code == 200
        assert r_ov.json()["active_batches"] == 1
        assert r_ov.json()["competitions"] == 1
        assert r_ov.json()["pending_invoices"] == 0
    finally:
        app.dependency_overrides.clear()
