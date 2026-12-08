from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.registration import RegistrationApplication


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


def test_google_login_aadhaar_instant_credentials_and_card_download() -> None:
    client, SessionLocal = _build_test_client()
    try:
        # 1. Invalid Aadhaar rejected (422)
        r_bad_aadhaar = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "bad.aadhaar@gmail.com",
                "full_name": "Bad Aadhaar Skater",
                "dob": "2004-06-15",
                "gender": "Female",
                "blood_group": "O+",
                "mobile": "9812345001",
                "address": "10 Track Way",
                "pin_code": "110001",
                "academy_preference": "IRSSPL Central Banked Track",
                "skate_type": "INLINE",
                "skill_level": "Intermediate",
                "emergency_contact_name": "Parent",
                "emergency_contact_phone": "9812345000",
                "fitness_declared": True,
                "aadhaar_number": "12345",
                "issue_instant_credentials": True,
            },
        )
        assert r_bad_aadhaar.status_code == 422

        # 2. Unknown Google account rejected on /auth/google/login
        r_unknown_google = client.post(
            "/api/v1/auth/google/login",
            json={
                "email": "nobody@gmail.com",
                "google_subject": "dev-google-nobody@gmail.com",
            },
        )
        assert r_unknown_google.status_code == 404

        # 3. Student registration with Google identity + 12-digit Aadhaar + auto-generated password
        raw_student_aadhaar = "2345 6789 9012"
        r_student = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "arjun.skater@gmail.com",
                "google_subject": "dev-google-arjun.skater@gmail.com",
                "full_name": "Arjun Verma",
                "dob": "2003-08-20",
                "gender": "Male",
                "blood_group": "B+",
                "mobile": "9812345002",
                "address": "22 Speed Avenue",
                "pin_code": "400001",
                "academy_preference": "IRSSPL Central Banked Track",
                "skate_type": "INLINE",
                "skill_level": "Competitive",
                "emergency_contact_name": "Sunil Verma",
                "emergency_contact_phone": "9812345003",
                "fitness_declared": True,
                "media_consent": True,
                "aadhaar_number": raw_student_aadhaar,
                "issue_instant_credentials": True,
            },
        )
        assert r_student.status_code == 201
        st = r_student.json()
        assert st["user_code"].startswith("IRSSPL-ST-")
        assert st["issued_password"]
        assert len(st["issued_password"]) >= 8
        assert st["aadhaar_masked"] == "XXXX-XXXX-9012"
        assert st["access_token"]
        card = st["digital_card"]
        assert card is not None
        assert card["user_code"] == st["user_code"]
        assert card["card_number"].startswith("IRSSPL-CARD-")
        assert card["status"] == "PENDING_PAYMENT"
        assert "234567899012" not in str(card)

        # Verify database stores only masked last4 + hash + encrypted ref (never raw plaintext)
        with SessionLocal() as db:
            app_row = db.scalar(
                select(RegistrationApplication).where(
                    RegistrationApplication.google_email == "arjun.skater@gmail.com"
                )
            )
            assert app_row is not None
            assert app_row.aadhaar_last4 == "9012"
            assert app_row.aadhaar_hash and len(app_row.aadhaar_hash) == 64
            assert app_row.aadhaar_encrypted_ref and "234567899012" not in app_row.aadhaar_encrypted_ref

        # 4. Log in with returned User ID + issued clear password
        r_login_pw = client.post(
            "/api/v1/auth/login",
            json={"user_code": st["user_code"], "password": st["issued_password"]},
        )
        assert r_login_pw.status_code == 200
        assert r_login_pw.json()["user_code"] == st["user_code"]
        assert r_login_pw.json()["role"] == "STUDENT"

        # 5. Log in with Google Authentication
        r_login_google = client.post(
            "/api/v1/auth/google/login",
            json={
                "email": "arjun.skater@gmail.com",
                "google_subject": "dev-google-arjun.skater@gmail.com",
            },
        )
        assert r_login_google.status_code == 200
        google_token = r_login_google.json()["access_token"]
        assert r_login_google.json()["user_code"] == st["user_code"]

        # 6. Download generated Digital ID card as PDF and PNG
        r_pdf = client.get(
            f"/api/v1/credentials/{st['user_code']}/export?format=pdf",
            headers={"Authorization": f"Bearer {google_token}"},
        )
        assert r_pdf.status_code == 200
        assert r_pdf.content.startswith(b"%PDF-")

        r_png = client.get(
            f"/api/v1/credentials/{st['user_code']}/export?format=png",
            headers={"Authorization": f"Bearer {google_token}"},
        )
        assert r_png.status_code == 200
        assert r_png.content.startswith(b"\x89PNG")

        # 7. Public verify endpoint reflects PENDING_PAYMENT (never falsely ACTIVE before payment)
        verify_token = card["verify_url"].split("/")[-1]
        r_pub = client.get(f"/api/v1/public/verify/{verify_token}")
        assert r_pub.status_code == 200
        assert r_pub.json()["membership_status"] == "PENDING_PAYMENT"
        assert "234567899012" not in str(r_pub.json())

        # 8. Coach registration with custom password + Aadhaar + card download
        r_coach = client.post(
            "/api/v1/registrations/coach",
            json={
                "google_email": "meera.coach@gmail.com",
                "google_subject": "dev-google-meera.coach@gmail.com",
                "full_name": "Meera Nair",
                "dob": "1989-02-14",
                "gender": "Female",
                "blood_group": "A+",
                "mobile": "9812345099",
                "address": "90 Velodrome Road",
                "pin_code": "560001",
                "academy_preference": "IRSSPL Bengaluru",
                "coach_experience_years": 6,
                "coach_specialty": "Endurance & Marathon",
                "coach_education": "World Skate Level 2",
                "coach_background_consent": True,
                "aadhaar_number": "9988-7766-5544",
                "password": "CoachSecure!2026",
                "issue_instant_credentials": True,
            },
        )
        assert r_coach.status_code == 201
        co = r_coach.json()
        assert co["user_code"].startswith("IRSSPL-CO-")
        assert co["issued_password"] == "CoachSecure!2026"
        assert co["aadhaar_masked"] == "XXXX-XXXX-5544"
        assert co["digital_card"]["card_number"].startswith("IRSSPL-CARD-")

        r_coach_pdf = client.get(
            f"/api/v1/credentials/{co['user_code']}/export?format=pdf",
            headers={"Authorization": f"Bearer {co['access_token']}"},
        )
        assert r_coach_pdf.status_code == 200
        assert r_coach_pdf.content.startswith(b"%PDF-")

        # 9. Duplicate Aadhaar on a different email/mobile sets duplicate_flag without instant hijack
        r_dup_aadhaar = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "arjun.alt@gmail.com",
                "full_name": "Arjun Alt",
                "dob": "2003-08-20",
                "gender": "Male",
                "blood_group": "B+",
                "mobile": "9812345777",
                "address": "22 Speed Avenue",
                "pin_code": "400001",
                "academy_preference": "IRSSPL Central Banked Track",
                "skate_type": "INLINE",
                "skill_level": "Competitive",
                "emergency_contact_name": "Sunil Verma",
                "emergency_contact_phone": "9812345003",
                "fitness_declared": True,
                "aadhaar_number": "234567899012",
            },
        )
        assert r_dup_aadhaar.status_code == 201
        assert r_dup_aadhaar.json()["duplicate_flag"] is True
    finally:
        app.dependency_overrides.clear()
