from __future__ import annotations

import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pyotp
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.iam import Account, AccountPermission, AccountSession, Permission, Person, Role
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


def test_alembic_upgrade_head_creates_all_tables(tmp_path: Path, monkeypatch) -> None:
    db_file = tmp_path / "alembic_e2e.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    get_settings.cache_clear()
    try:
        api_root = Path(__file__).resolve().parent.parent
        cfg = Config(str(api_root / "alembic.ini"))
        cfg.set_main_option("script_location", str(api_root / "alembic"))
        cfg.set_main_option("sqlalchemy.url", db_url)
        command.upgrade(cfg, "head")

        eng = create_engine(db_url)
        tables = set(inspect(eng).get_table_names())
        eng.dispose()
        for expected in (
            "person",
            "account",
            "academies",
            "memberships",
            "digital_cards",
            "academy_transfers",
            "medical_profiles",
            "league_teams",
            "event_coaches",
            "entry_coach_associations",
            "certificates",
            "ledger_entries",
            "sync_operations",
        ):
            assert expected in tables
    finally:
        get_settings.cache_clear()


def test_e2e_cross_portal_t01_to_t12_journey() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            sa_p = Person(full_name="Super Admin E2E", email="sa.e2e@irsspl.test")
            ad_p = Person(full_name="Admin E2E", email="ad.e2e@irsspl.test")
            db.add_all([sa_p, ad_p])
            db.flush()

            sa_secret = pyotp.random_base32()
            ad_secret = pyotp.random_base32()
            sa_acc = Account(
                person_id=sa_p.person_id,
                role_id=roles["SUPER_ADMIN"].role_id,
                user_code="IRSSPL-SA-880001",
                password_hash=hash_password("SuperPass!2026"),
                mfa_enabled=True,
                mfa_secret=sa_secret,
                status="ACTIVE",
            )
            ad_acc = Account(
                person_id=ad_p.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-880001",
                password_hash=hash_password("AdminPass!2026"),
                mfa_enabled=True,
                mfa_secret=ad_secret,
                status="ACTIVE",
            )
            db.add_all([sa_acc, ad_acc])
            db.flush()
            for perm in db.scalars(select(Permission)).all():
                db.add(
                    AccountPermission(
                        account_id=ad_acc.account_id,
                        permission_id=perm.permission_id,
                    )
                )
            db.flush()
            db.commit()

        # T12: Admin and Super Admin sign in with email + password without TOTP MFA
        ad_login = client.post(
            "/api/v1/auth/login",
            json={"email": "ad.e2e@irsspl.test", "role_code": "ADMIN", "password": "AdminPass!2026"},
        ).json()
        assert ad_login["mfa_required"] is False
        ad_tok = ad_login["access_token"]

        sa_login = client.post(
            "/api/v1/auth/login",
            json={"email": "sa.e2e@irsspl.test", "role_code": "SUPER_ADMIN", "password": "SuperPass!2026"},
        ).json()
        assert sa_login["mfa_required"] is False
        sa_tok = sa_login["access_token"]

        sa_hdr = {"Authorization": f"Bearer {sa_tok}"}
        ad_hdr = {"Authorization": f"Bearer {ad_tok}"}

        # Super Admin creates Academy
        acad_id = client.post(
            "/api/v1/superadmin/academies",
            headers=sa_hdr,
            json={
                "code": "ACAD-E2E-01",
                "name": "IRSSPL E2E Arena",
                "address": "Sports Road",
                "city": "Pune",
                "district": "Pune",
                "state": "Maharashtra",
                "pin_code": "411001",
                "capacity": 50,
            },
        ).json()["academy_id"]

        # T01: Student onboarding -> Admin approval -> Password setup -> Login
        app_id = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "e2e.skater@gmail.com",
                "full_name": "E2E Skater",
                "dob": "2010-05-10",
                "gender": "Male",
                "blood_group": "A+",
                "mobile": "9777777771",
                "address": "Pune 1",
                "pin_code": "411001",
                "academy_preference": "IRSSPL E2E Arena",
                "skate_type": "INLINE",
                "skill_level": "Competitive",
                "emergency_contact_name": "Guardian E2E",
                "emergency_contact_phone": "9777777770",
                "fitness_declared": True,
                "media_consent": True,
                "guardian_name": "Guardian E2E",
                "guardian_email": "guard.e2e@gmail.com",
                "guardian_relationship": "Parent",
                "guardian_consent_verified": True,
            },
        ).json()["application_id"]

        ver = client.post(
            f"/api/v1/admin/ops/registrations/{app_id}/verify",
            headers=ad_hdr,
            json={"decision": "APPROVED", "note": "Verified"},
        ).json()
        st_code = ver["issued_user_code"]
        client.post(
            "/api/v1/auth/password/setup",
            json={"token": ver["setup_token"], "password": "SkaterPass!2026"},
        )
        st_tok = client.post(
            "/api/v1/auth/login",
            json={"user_code": st_code, "password": "SkaterPass!2026"},
        ).json()["access_token"]
        st_hdr = {"Authorization": f"Bearer {st_tok}"}

        # T08: Purchase membership -> Signed webhook settles invoice & activates digital card
        mem_init = client.post(
            "/api/v1/memberships",
            headers=st_hdr,
            json={"academy_id": acad_id, "skate_type": "INLINE"},
        ).json()
        intent = client.post(
            "/api/v1/payments/intents",
            headers={**st_hdr, "Idempotency-Key": "e2e-pay-1"},
            json={"invoice_id": mem_init["invoice_id"], "method": "UPI"},
        ).json()
        wh_body = json.dumps({"transaction_ref": intent["transaction_ref"], "status": "SUCCEEDED"}).encode("utf-8")
        wh_sig = hmac.new(get_settings().secret_key.encode("utf-8"), wh_body, hashlib.sha256).hexdigest()
        client.post(
            "/api/v1/webhooks/payment-provider",
            content=wh_body,
            headers={"Content-Type": "application/json", "X-IRSSPL-Signature": wh_sig},
        )
        assert client.get("/api/v1/student/membership", headers=st_hdr).json()["status"] == "ACTIVE"

        # T03/T04: External QR redirects existing member, admits non-member + external coach
        qr_ath = client.post(
            "/api/v1/public/venue-qr",
            headers=ad_hdr,
            json={
                "event_code": "E2E-OPEN-26",
                "event_title": "E2E Open Championship",
                "participant_type": "EXTERNAL_ATHLETE",
                "ttl_hours": 12,
            },
        ).json()["qr_token"]
        assert (
            client.post(
                f"/api/v1/public/spot-register/{qr_ath}",
                json={
                    "full_name": "E2E Skater",
                    "dob": "2010-05-10",
                    "gender": "Male",
                    "mobile": "9777777771",
                    "email": "e2e.skater@gmail.com",
                    "skate_type": "INLINE",
                    "guardian_consent_verified": True,
                },
            ).status_code
            == 409
        )
        ext_ath = client.post(
            f"/api/v1/public/spot-register/{qr_ath}",
            json={
                "full_name": "Guest Skater",
                "dob": "2006-03-01",
                "gender": "Female",
                "mobile": "9666666661",
                "email": "guest.skater@example.com",
                "skate_type": "QUAD",
                "guardian_consent_verified": True,
            },
        ).json()
        assert ext_ath["grants_annual_membership"] is False

        # T11: Legal hold blocks deletion
        hold_id = client.post(
            "/api/v1/legal-holds",
            headers=ad_hdr,
            json={"user_code": st_code, "reason": "Audit check"},
        ).json()["hold_id"]
        preq_id = client.post(
            "/api/v1/privacy/requests",
            headers=st_hdr,
            json={"request_type": "DELETION", "details": "Delete profile"},
        ).json()["request_id"]
        assert (
            client.post(
                f"/api/v1/privacy/requests/{preq_id}/decision",
                headers=ad_hdr,
                json={"decision": "COMPLETED", "decision_note": "Try delete"},
            ).status_code
            == 409
        )
        client.post(f"/api/v1/legal-holds/{hold_id}/release", headers=sa_hdr)
        assert (
            client.post(
                f"/api/v1/privacy/requests/{preq_id}/decision",
                headers=ad_hdr,
                json={"decision": "COMPLETED", "decision_note": "Cleared"},
            ).status_code
            == 200
        )
    finally:
        app.dependency_overrides.clear()
