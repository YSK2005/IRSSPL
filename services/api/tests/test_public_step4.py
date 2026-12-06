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
from app.models.iam import Account, AccountSession, Person, Role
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


def test_step4_registration_external_qr_and_public_verify() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}
            admin_person = Person(
                full_name="Central Admin",
                email="admin.step4@irsspl.test",
                mobile="9000000001",
            )
            member_person = Person(
                full_name="Existing Member",
                email="member.existing@irsspl.test",
                mobile="9000000002",
            )
            db.add_all([admin_person, member_person])
            db.flush()

            admin_acc = Account(
                person_id=admin_person.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-880001",
                password_hash=hash_password("AdminPass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            member_acc = Account(
                person_id=member_person.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-880002",
                password_hash=hash_password("MemberPass!1234"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            db.add_all([admin_acc, member_acc])
            db.flush()

            admin_session = AccountSession(
                account_id=admin_acc.account_id,
                mfa_verified=True,
                expires_at=datetime.now(timezone.utc) + timedelta(hours=2),
            )
            db.add(admin_session)
            db.commit()

            admin_token = create_access_token(
                subject_account_id=str(admin_acc.account_id),
                user_code=admin_acc.user_code,
                role_code="ADMIN",
                session_id=str(admin_session.session_id),
                mfa_verified=True,
            )

        # 1. Minor student without verified guardian consent -> 422
        r_minor_blocked = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "kid.skater@gmail.com",
                "full_name": "Minor Skater",
                "dob": "2014-05-10",
                "gender": "Female",
                "blood_group": "O+",
                "mobile": "9811111111",
                "address": "12 Rink Road",
                "pin_code": "110001",
                "academy_preference": "IRSSPL Central",
                "skate_type": "INLINE",
                "skill_level": "Intermediate",
                "emergency_contact_name": "Parent One",
                "emergency_contact_phone": "9811111110",
                "fitness_declared": True,
                "media_consent": False,
                "guardian_consent_verified": False,
            },
        )
        assert r_minor_blocked.status_code == 422

        # 2. Minor student WITH verified guardian consent -> 201
        r_minor_ok = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "kid.skater@gmail.com",
                "full_name": "Minor Skater",
                "dob": "2014-05-10",
                "gender": "Female",
                "blood_group": "O+",
                "mobile": "9811111111",
                "address": "12 Rink Road",
                "pin_code": "110001",
                "academy_preference": "IRSSPL Central",
                "skate_type": "INLINE",
                "skill_level": "Intermediate",
                "emergency_contact_name": "Parent One",
                "emergency_contact_phone": "9811111110",
                "fitness_declared": True,
                "media_consent": False,
                "guardian_name": "Parent One",
                "guardian_email": "parent.one@gmail.com",
                "guardian_relationship": "Mother",
                "guardian_consent_verified": True,
            },
        )
        assert r_minor_ok.status_code == 201
        body_ok = r_minor_ok.json()
        assert body_ok["is_minor"] is True
        assert body_ok["duplicate_flag"] is False
        assert body_ok["status"] == "SUBMITTED"

        r_status = client.get(f"/api/v1/registrations/{body_ok['application_id']}/status")
        assert r_status.status_code == 200
        assert len(r_status.json()["history"]) == 1

        # 3. Duplicate email/mobile flags without merging
        r_dup = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "kid.skater@gmail.com",
                "full_name": "Minor Skater Duplicate",
                "dob": "2014-05-10",
                "gender": "Female",
                "blood_group": "O+",
                "mobile": "9811111111",
                "address": "12 Rink Road",
                "pin_code": "110001",
                "academy_preference": "IRSSPL Central",
                "skate_type": "INLINE",
                "skill_level": "Intermediate",
                "emergency_contact_name": "Parent One",
                "emergency_contact_phone": "9811111110",
                "fitness_declared": True,
                "media_consent": False,
                "guardian_name": "Parent One",
                "guardian_email": "parent.one@gmail.com",
                "guardian_relationship": "Mother",
                "guardian_consent_verified": True,
            },
        )
        assert r_dup.status_code == 201
        assert r_dup.json()["duplicate_flag"] is True

        # 4. Coach registration requires background consent
        r_coach_blocked = client.post(
            "/api/v1/registrations/coach",
            json={
                "google_email": "coach.new@gmail.com",
                "full_name": "Coach New",
                "dob": "1990-01-15",
                "gender": "Male",
                "mobile": "9822222222",
                "address": "44 Track Lane",
                "pin_code": "110002",
                "academy_preference": "IRSSPL Central",
                "coach_experience_years": 5,
                "coach_specialty": "Sprint",
                "coach_education": "Level 2",
                "coach_background_consent": False,
            },
        )
        assert r_coach_blocked.status_code == 422

        r_coach_ok = client.post(
            "/api/v1/registrations/coach",
            json={
                "google_email": "coach.new@gmail.com",
                "full_name": "Coach New",
                "dob": "1990-01-15",
                "gender": "Male",
                "mobile": "9822222222",
                "address": "44 Track Lane",
                "pin_code": "110002",
                "academy_preference": "IRSSPL Central",
                "coach_experience_years": 5,
                "coach_specialty": "Sprint",
                "coach_education": "Level 2",
                "coach_background_consent": True,
            },
        )
        assert r_coach_ok.status_code == 201

        # 5. External-only venue QR + existing member redirect (CR-02 / FR-EXT)
        r_qr = client.post(
            "/api/v1/public/venue-qr",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "event_code": "IRSSPL-OPEN-2026",
                "event_title": "IRSSPL National Open 2026",
                "participant_type": "EXTERNAL_ATHLETE",
                "ttl_hours": 24,
            },
        )
        assert r_qr.status_code == 201
        qr_token = r_qr.json()["qr_token"]

        r_meta = client.get(f"/api/v1/public/spot-register/{qr_token}")
        assert r_meta.status_code == 200
        assert r_meta.json()["external_only"] is True

        r_member_redirect = client.post(
            f"/api/v1/public/spot-register/{qr_token}",
            json={
                "full_name": "Existing Member",
                "dob": "2004-02-01",
                "gender": "Male",
                "mobile": "9000000002",
                "email": "member.existing@irsspl.test",
                "skate_type": "INLINE",
                "guardian_consent_verified": False,
            },
        )
        assert r_member_redirect.status_code == 409
        assert r_member_redirect.json()["detail"]["code"] == "EXISTING_MEMBER_REDIRECT"
        assert r_member_redirect.json()["detail"]["redirect_url"] == "/login"

        r_ext_ok = client.post(
            f"/api/v1/public/spot-register/{qr_token}",
            json={
                "full_name": "Guest Skater",
                "dob": "2003-08-12",
                "gender": "Female",
                "mobile": "9833333333",
                "email": "guest.skater@example.com",
                "skate_type": "QUAD",
                "club_or_academy": "Guest Club",
                "guardian_consent_verified": False,
            },
        )
        assert r_ext_ok.status_code == 201
        ext_body = r_ext_ok.json()
        assert ext_body["accreditation_code"].startswith("EXT-AT-")
        assert ext_body["grants_annual_membership"] is False

        # 6. Public verification excludes DOB & blood group (FR-MEM-03)
        r_vtok = client.post(
            "/api/v1/public/verify-token",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "user_code": "IRSSPL-ST-880002",
                "member_type": "STUDENT",
                "academy_name": "IRSSPL Central",
                "skate_type": "INLINE",
                "membership_status": "ACTIVE",
            },
        )
        assert r_vtok.status_code == 201
        v_token = r_vtok.json()["verify_token"]

        r_verify = client.get(f"/api/v1/public/verify/{v_token}")
        assert r_verify.status_code == 200
        v_body = r_verify.json()
        assert v_body["valid"] is True
        assert v_body["user_code"] == "IRSSPL-ST-880002"
        assert "dob" not in v_body
        assert "blood_group" not in v_body
    finally:
        app.dependency_overrides.clear()
