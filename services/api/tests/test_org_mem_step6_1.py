from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.admin_ops import Batch
from app.models.iam import Account, AccountPermission, AccountSession, Permission, Person, Role
from app.models.org_mem import MembershipPeriod
from app.models.registration import RegistrationApplication
from app.models.student_portal import AttendanceRecord, TimingRecord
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


def test_step6_1_org_transfers_and_payment_gated_membership_cards() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            admin_p = Person(full_name="Central Admin", email="ad61@irsspl.test", mobile="9000000601")
            st1_p = Person(full_name="Aarav Deshmukh", email="aarav61@irsspl.test", mobile="9000000602")
            st2_p = Person(full_name="Mira Kulkarni", email="mira61@irsspl.test", mobile="9000000603")
            co1_p = Person(full_name="Coach Vikram", email="vikram61@irsspl.test", mobile="9000000604")
            co2_p = Person(full_name="Coach Sneha", email="sneha61@irsspl.test", mobile="9000000605")
            db.add_all([admin_p, st1_p, st2_p, co1_p, co2_p])
            db.flush()

            admin_acc = Account(
                person_id=admin_p.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-610001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            st1_acc = Account(
                person_id=st1_p.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-610001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            st2_acc = Account(
                person_id=st2_p.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-610002",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            co1_acc = Account(
                person_id=co1_p.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-610001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            co2_acc = Account(
                person_id=co2_p.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-610002",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            db.add_all([admin_acc, st1_acc, st2_acc, co1_acc, co2_acc])
            db.flush()
            for perm in db.scalars(select(Permission)).all():
                db.add(
                    AccountPermission(
                        account_id=admin_acc.account_id,
                        permission_id=perm.permission_id,
                    )
                )
            db.flush()

            # Registration record for st1 (contains DOB + blood_group that must stay hidden on public verify)
            db.add(
                RegistrationApplication(
                    person_id=st1_p.person_id,
                    application_type="STUDENT",
                    status="APPROVED",
                    google_email="aarav61@irsspl.test",
                    full_name="Aarav Deshmukh",
                    dob=date(2012, 4, 18),
                    gender="Male",
                    blood_group="O+",
                    mobile="9000000602",
                    address="Pune Track Road",
                    pin_code="411001",
                    academy_preference="IRSSPL Pune Rink",
                    skate_type="INLINE",
                    skill_level="Competitive",
                    fitness_declared=True,
                    guardian_consent_verified=True,
                )
            )

            acad_a = Academy(
                code="ACAD-PUN-01",
                name="IRSSPL Pune Rink",
                address="Shivajinagar Track",
                city="Pune",
                district="Pune",
                state="Maharashtra",
                pin_code="411001",
                capacity=100,
                status="ACTIVE",
                created_by_account_id=admin_acc.account_id,
            )
            acad_b = Academy(
                code="ACAD-NGP-01",
                name="IRSSPL Nagpur Rink",
                address="Civil Lines Arena",
                city="Nagpur",
                district="Nagpur",
                state="Maharashtra",
                pin_code="440001",
                capacity=80,
                status="ACTIVE",
                created_by_account_id=admin_acc.account_id,
            )
            db.add_all([acad_a, acad_b])
            db.flush()

            batch_a = Batch(
                academy_id=acad_a.academy_id,
                name="Pune Elite Sprint (1 Seat)",
                category="Inline Junior",
                schedule_summary="Mon-Fri 06:00",
                capacity=1,
                coach_user_code=co1_acc.user_code,
                status="ACTIVE",
                created_by_account_id=admin_acc.account_id,
            )
            batch_b = Batch(
                academy_id=acad_b.academy_id,
                name="Nagpur Speed Squad",
                category="Inline Junior",
                schedule_summary="Tue/Thu/Sat 17:00",
                capacity=20,
                coach_user_code=co1_acc.user_code,
                status="ACTIVE",
                created_by_account_id=admin_acc.account_id,
            )
            db.add_all([batch_a, batch_b])

            # Historical training & attendance records that MUST survive transfer
            db.add(
                AttendanceRecord(
                    user_code=st1_acc.user_code,
                    batch_name="Pune Elite Sprint (1 Seat)",
                    session_date=date(2026, 11, 20),
                    status="PRESENT",
                )
            )
            db.add(
                TimingRecord(
                    user_code=st1_acc.user_code,
                    session_label="300m Baseline",
                    distance_m=300,
                    elapsed_ms=29450,
                    is_official=False,
                )
            )

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            s_ad = AccountSession(account_id=admin_acc.account_id, mfa_verified=True, expires_at=exp)
            s_st1 = AccountSession(account_id=st1_acc.account_id, mfa_verified=False, expires_at=exp)
            s_st2 = AccountSession(account_id=st2_acc.account_id, mfa_verified=False, expires_at=exp)
            s_co1 = AccountSession(account_id=co1_acc.account_id, mfa_verified=False, expires_at=exp)
            s_co2 = AccountSession(account_id=co2_acc.account_id, mfa_verified=False, expires_at=exp)
            db.add_all([s_ad, s_st1, s_st2, s_co1, s_co2])
            db.commit()

            acad_a_id = str(acad_a.academy_id)
            acad_b_id = str(acad_b.academy_id)
            batch_a_id = str(batch_a.batch_id)
            batch_b_id = str(batch_b.batch_id)

            ad_tok = create_access_token(
                subject_account_id=str(admin_acc.account_id),
                user_code=admin_acc.user_code,
                role_code="ADMIN",
                session_id=str(s_ad.session_id),
                mfa_verified=True,
            )
            st1_tok = create_access_token(
                subject_account_id=str(st1_acc.account_id),
                user_code=st1_acc.user_code,
                role_code="STUDENT",
                session_id=str(s_st1.session_id),
                mfa_verified=False,
            )
            st2_tok = create_access_token(
                subject_account_id=str(st2_acc.account_id),
                user_code=st2_acc.user_code,
                role_code="STUDENT",
                session_id=str(s_st2.session_id),
                mfa_verified=False,
            )
            co1_tok = create_access_token(
                subject_account_id=str(co1_acc.account_id),
                user_code=co1_acc.user_code,
                role_code="COACH",
                session_id=str(s_co1.session_id),
                mfa_verified=False,
            )
            co2_tok = create_access_token(
                subject_account_id=str(co2_acc.account_id),
                user_code=co2_acc.user_code,
                role_code="COACH",
                session_id=str(s_co2.session_id),
                mfa_verified=False,
            )

        ad_hdr = {"Authorization": f"Bearer {ad_tok}"}
        st1_hdr = {"Authorization": f"Bearer {st1_tok}"}
        st2_hdr = {"Authorization": f"Bearer {st2_tok}"}
        co1_hdr = {"Authorization": f"Bearer {co1_tok}"}
        co2_hdr = {"Authorization": f"Bearer {co2_tok}"}

        # ---- 1. FR-ORG: Batch capacity enforcement & cross-academy training ----
        r_enr1 = client.post(
            "/api/v1/org/enrollments",
            headers=st1_hdr,
            json={"batch_id": batch_a_id, "enrollment_type": "PRIMARY"},
        )
        assert r_enr1.status_code == 201

        # Second student cannot take already-full last seat
        r_enr2 = client.post(
            "/api/v1/org/enrollments",
            headers=st2_hdr,
            json={"batch_id": batch_a_id, "enrollment_type": "PRIMARY"},
        )
        assert r_enr2.status_code == 409
        assert r_enr2.json()["detail"]["code"] == "BATCH_CAPACITY_EXCEEDED"

        # Student 1 cannot join another PRIMARY academy without transfer, but CAN join CROSS_ACADEMY_TRAINING
        r_enr_wrong = client.post(
            "/api/v1/org/enrollments",
            headers=st1_hdr,
            json={"batch_id": batch_b_id, "enrollment_type": "PRIMARY"},
        )
        assert r_enr_wrong.status_code == 409
        assert r_enr_wrong.json()["detail"]["code"] == "USE_ACADEMY_TRANSFER"

        r_enr_cross = client.post(
            "/api/v1/org/enrollments",
            headers=st1_hdr,
            json={"batch_id": batch_b_id, "enrollment_type": "CROSS_ACADEMY_TRAINING"},
        )
        assert r_enr_cross.status_code == 201

        # Unrelated coach (co2) sees zero enrollments; assigned coach (co1) sees st1
        assert client.get("/api/v1/org/enrollments", headers=co2_hdr).json() == []
        assert len(client.get("/api/v1/org/enrollments", headers=co1_hdr).json()) >= 1

        # Multi-coach + substitute assignment & duplicate guard
        r_ca = client.post(
            "/api/v1/org/coach-assignments",
            headers=ad_hdr,
            json={
                "coach_user_code": "IRSSPL-CO-610002",
                "batch_id": batch_a_id,
                "is_substitute": True,
            },
        )
        assert r_ca.status_code == 201
        r_ca_dup = client.post(
            "/api/v1/org/coach-assignments",
            headers=ad_hdr,
            json={
                "coach_user_code": "IRSSPL-CO-610002",
                "batch_id": batch_a_id,
                "is_substitute": False,
            },
        )
        assert r_ca_dup.status_code == 409

        # ---- 2. FR-MEM: Payment-gated activation, PDF/PNG card export, offline verify & revoke ----
        r_init = client.post(
            "/api/v1/memberships",
            headers=st1_hdr,
            json={"academy_id": acad_a_id, "skate_type": "INLINE", "physical_card_requested": True},
        )
        assert r_init.status_code == 201
        init_data = r_init.json()
        assert init_data["status"] == "PENDING_PAYMENT"
        mem_id = init_data["membership_id"]
        inv_id = init_data["invoice_id"]

        # Cannot activate unpaid membership
        r_unpaid_act = client.post(f"/api/v1/memberships/{mem_id}/activate", headers=st1_hdr)
        assert r_unpaid_act.status_code == 409
        assert r_unpaid_act.json()["detail"]["code"] == "PAYMENT_REQUIRED"

        # Cannot export card before activation
        r_no_pdf = client.get(
            "/api/v1/credentials/IRSSPL-ST-610001/export?format=pdf", headers=st1_hdr
        )
        assert r_no_pdf.status_code == 409

        # Admin marks invoice PAID -> automatically activates membership & issues signed digital card
        r_pay = client.post(
            f"/api/v1/admin/ops/invoices/{inv_id}/mark-paid",
            headers=ad_hdr,
            json={"payment_ref": "UPI-MEM-610001"},
        )
        assert r_pay.status_code == 200
        assert r_pay.json()["membership_status"] == "ACTIVE"

        # Duplicate mark-paid webhook/call is idempotent
        r_pay_dup = client.post(
            f"/api/v1/admin/ops/invoices/{inv_id}/mark-paid",
            headers=ad_hdr,
            json={"payment_ref": "UPI-MEM-610001"},
        )
        assert r_pay_dup.status_code == 200
        assert r_pay_dup.json()["membership_status"] == "ACTIVE"

        # Authenticated credential includes DOB & blood group + signed QR payload
        r_cred = client.get("/api/v1/credentials/IRSSPL-ST-610001", headers=st1_hdr)
        assert r_cred.status_code == 200
        cred = r_cred.json()
        assert cred["status"] == "ACTIVE"
        assert cred["card_number"].startswith("IRSSPL-CARD-")
        assert cred["dob"] == "2012-04-18"
        assert cred["blood_group"] == "O+"
        assert cred["signed_qr_payload"]
        assert cred["qr_signature"]

        # Unrelated student cannot read st1's credential
        assert (
            client.get("/api/v1/credentials/IRSSPL-ST-610001", headers=st2_hdr).status_code == 403
        )

        # PDF & PNG exports produce valid binary headers
        r_pdf = client.get(
            "/api/v1/credentials/IRSSPL-ST-610001/export?format=pdf", headers=st1_hdr
        )
        assert r_pdf.status_code == 200
        assert r_pdf.headers["content-type"].startswith("application/pdf")
        assert r_pdf.content.startswith(b"%PDF-1.4")

        r_png = client.get(
            "/api/v1/credentials/IRSSPL-ST-610001/export?format=png", headers=st1_hdr
        )
        assert r_png.status_code == 200
        assert r_png.headers["content-type"].startswith("image/png")
        assert r_png.content.startswith(b"\x89PNG\r\n\x1a\n")

        # Public QR verification excludes DOB/blood_group
        r_pub = client.get(f"/api/v1{cred['verify_url']}")
        assert r_pub.status_code == 200
        pub_json = r_pub.json()
        assert pub_json["valid"] is True
        assert pub_json["academy_name"] == "IRSSPL Pune Rink"
        assert "dob" not in pub_json
        assert "blood_group" not in pub_json

        # Offline signed QR verification succeeds and excludes DOB/blood_group
        r_sig = client.post(
            "/api/v1/credentials/verify-signed",
            json={
                "signed_qr_payload": cred["signed_qr_payload"],
                "qr_signature": cred["qr_signature"],
            },
        )
        assert r_sig.status_code == 200
        assert r_sig.json()["signature_valid"] is True
        assert r_sig.json()["valid"] is True
        assert "dob" not in r_sig.json()
        assert "blood_group" not in r_sig.json()

        # Tampered signature rejected
        assert (
            client.post(
                "/api/v1/credentials/verify-signed",
                json={"signed_qr_payload": cred["signed_qr_payload"], "qr_signature": "0" * 64},
            ).status_code
            == 400
        )

        # ---- 3. FR-ORG: Academy Transfer (Releasing + Receiving Checks) ----
        r_tr = client.post(
            "/api/v1/org/transfers",
            headers=st1_hdr,
            json={
                "to_academy_id": acad_b_id,
                "reason": "Family relocated to Nagpur",
                "effective_date": date.today().isoformat(),
            },
        )
        assert r_tr.status_code == 201
        tr_id = r_tr.json()["transfer_id"]
        assert r_tr.json()["version"] == 1

        # Releasing check
        r_rel = client.post(
            f"/api/v1/org/transfers/{tr_id}/decision",
            headers=ad_hdr,
            json={
                "check_side": "RELEASING",
                "decision": "APPROVED",
                "note": "No pending Pune dues",
                "expected_version": 1,
            },
        )
        assert r_rel.status_code == 200
        assert r_rel.json()["status"] == "PENDING"
        assert r_rel.json()["version"] == 2

        # Stale version rejected
        r_stale = client.post(
            f"/api/v1/org/transfers/{tr_id}/decision",
            headers=ad_hdr,
            json={
                "check_side": "RECEIVING",
                "decision": "APPROVED",
                "note": "Stale attempt",
                "expected_version": 1,
            },
        )
        assert r_stale.status_code == 409
        assert r_stale.json()["detail"]["code"] == "STALE_TRANSFER_VERSION"

        # Receiving check completes transfer
        r_rec = client.post(
            f"/api/v1/org/transfers/{tr_id}/decision",
            headers=ad_hdr,
            json={
                "check_side": "RECEIVING",
                "decision": "APPROVED",
                "note": "Nagpur batch slot confirmed",
                "expected_version": 2,
            },
        )
        assert r_rec.status_code == 200
        assert r_rec.json()["status"] == "EFFECTIVE"

        # Verify User ID, attendance, and timings preserved while primary academy updated!
        r_prof = client.get("/api/v1/student/profile", headers=st1_hdr)
        assert r_prof.status_code == 200
        assert r_prof.json()["user_code"] == "IRSSPL-ST-610001"
        assert r_prof.json()["academy_preference"] == "IRSSPL Nagpur Rink"
        assert r_prof.json()["primary_academy_id"] == acad_b_id

        r_trn = client.get("/api/v1/student/training", headers=st1_hdr)
        assert len(r_trn.json()["attendance"]) == 1
        r_ana = client.get("/api/v1/student/analytics", headers=st1_hdr)
        assert len(r_ana.json()["training_timings"]) == 1

        # Public verify reflects transferred academy
        r_pub_after_tr = client.get(f"/api/v1{cred['verify_url']}")
        assert r_pub_after_tr.json()["academy_name"] == "IRSSPL Nagpur Rink"

        # ---- 4. FR-MEM: Renewal preserves history & Revocation invalidates QR ----
        old_valid_until = date.fromisoformat(cred["valid_until"])
        r_ren = client.post(f"/api/v1/memberships/{mem_id}/renew", headers=st1_hdr, json={})
        assert r_ren.status_code == 201
        ren_inv_id = r_ren.json()["invoice_id"]

        # Before renewal invoice is paid, valid_until has NOT extended
        assert (
            date.fromisoformat(client.get("/api/v1/credentials/IRSSPL-ST-610001", headers=st1_hdr).json()["valid_until"])
            == old_valid_until
        )

        # Pay renewal invoice -> validity extends by 365 days & 2 periods preserved
        r_pay_ren = client.post(
            f"/api/v1/admin/ops/invoices/{ren_inv_id}/mark-paid",
            headers=ad_hdr,
            json={"payment_ref": "UPI-REN-610001"},
        )
        assert r_pay_ren.status_code == 200
        renewed_cred = client.get("/api/v1/credentials/IRSSPL-ST-610001", headers=st1_hdr).json()
        assert date.fromisoformat(renewed_cred["valid_until"]) > old_valid_until
        assert len(renewed_cred["periods"]) == 2

        with SessionLocal() as db:
            periods = db.scalars(select(MembershipPeriod)).all()
            assert len(periods) == 2

        # Revoke credential -> live verify & signed offline check show REVOKED
        r_rev = client.post(
            "/api/v1/credentials/IRSSPL-ST-610001/revoke",
            headers=ad_hdr,
            json={"reason": "Disciplinary suspension"},
        )
        assert r_rev.status_code == 200
        assert r_rev.json()["status"] == "REVOKED"

        r_pub_rev = client.get(f"/api/v1{cred['verify_url']}")
        assert r_pub_rev.json()["valid"] is False
        assert r_pub_rev.json()["membership_status"] == "REVOKED"
        assert r_pub_rev.json()["revoked_at"] is not None

        r_sig_rev = client.post(
            "/api/v1/credentials/verify-signed",
            json={
                "signed_qr_payload": renewed_cred["signed_qr_payload"],
                "qr_signature": renewed_cred["qr_signature"],
            },
        )
        assert r_sig_rev.status_code == 200
        assert r_sig_rev.json()["valid"] is False
        assert r_sig_rev.json()["membership_status"] == "REVOKED"
    finally:
        app.dependency_overrides.clear()

