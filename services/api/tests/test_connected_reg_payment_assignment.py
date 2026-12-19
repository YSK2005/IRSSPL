from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.deps import get_db
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.main import app
from app.models.admin_ops import Invoice
from app.models.bil_fin_spn import PaymentTransaction
from app.models.iam import Account, AccountSession, AdminGroupAssignment, AccountPermission, Permission, Person, Role
from app.services.iam_service import ensure_roles_and_permissions


def test_connected_student_coach_registration_payment_verification_and_assignment():
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        with TestingSessionLocal() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db

    try:
        with TestingSessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.query(Role).all()}
            perms = {p.permission_code: p for p in db.query(Permission).all()}
            exp = datetime.now(timezone.utc) + timedelta(hours=2)

            def mk(code: str, email: str, role_code: str, perm_list: list[str]):
                p = Person(full_name=code, email=email, mobile_verified=True)
                db.add(p)
                db.flush()
                acc = Account(
                    person_id=p.person_id,
                    role_id=roles[role_code].role_id,
                    user_code=code,
                    password_hash=hash_password("PassWord#2026"),
                    mfa_enabled=False,
                    status="ACTIVE",
                )
                db.add(acc)
                db.flush()
                for pc in perm_list:
                    if pc in perms:
                        db.add(AccountPermission(account_id=acc.account_id, permission_id=perms[pc].permission_id))
                sess = AccountSession(account_id=acc.account_id, mfa_verified=True, expires_at=exp)
                db.add(sess)
                db.flush()
                tok = create_access_token(
                    subject_account_id=str(acc.account_id),
                    user_code=acc.user_code,
                    role_code=role_code,
                    session_id=str(sess.session_id),
                    mfa_verified=True,
                )
                return acc, {"Authorization": f"Bearer {tok}"}

            _, sa_hdr = mk("IRSSPL-SA-770001", "sa77@irsspl.in", "SUPER_ADMIN", [])
            ad1, ad1_hdr = mk(
                "IRSSPL-AD-770001",
                "ad1_77@irsspl.in",
                "ADMIN",
                ["registration.review", "academy.ops", "batch.manage", "coach.assignment.manage", "student.assignment.manage", "admin.tasks.manage", "membership.read", "membership.manage"],
            )
            _, ad4_hdr = mk(
                "IRSSPL-AD-770004",
                "ad4_77@irsspl.in",
                "ADMIN",
                ["payments.verify", "admin.tasks.read_assigned", "admin.tasks.update_assigned"],
            )
            other_invoice = Invoice(invoice_number="DEMO-EVENT-INVOICE", person_email="event@example.invalid", description="Test event fee", amount_minor=1200, created_by_account_id=ad1.account_id)
            db.add(other_invoice)
            db.flush()
            other_payment = PaymentTransaction(invoice_id=other_invoice.invoice_id, transaction_ref="TEST-OTHER-FEE", amount_minor=1200, status="PENDING_VERIFICATION")
            db.add(other_payment)
            db.flush()
            unrelated_payment_id = str(other_payment.payment_id)
            db.commit()

        client = TestClient(app)

        # 0. Super Admin creates Academy, Batch & official Student Membership FeePlan
        r_acad = client.post(
            "/api/v1/superadmin/academies",
            headers=sa_hdr,
            json={
                "code": "ACAD-MUM-01",
                "name": "Mumbai Speed Rink",
                "address": "Andheri Sports Complex",
                "city": "Mumbai",
                "district": "Mumbai",
                "state": "Maharashtra",
                "pin_code": "400053",
                "capacity": 120,
            },
        )
        assert r_acad.status_code == 201
        acad_id = r_acad.json()["academy_id"]

        r_batch = client.post(
            "/api/v1/admin/ops/batches",
            headers=ad1_hdr,
            json={
                "academy_id": acad_id,
                "name": "Morning Inline Beginners",
                "category": "INLINE_BEGINNER",
                "schedule_summary": "Mon/Wed/Fri 06:30 AM",
                "capacity": 25,
            },
        )
        assert r_batch.status_code == 201
        batch_id = r_batch.json()["batch_id"]

        r_fp = client.post(
            "/api/v1/superadmin/fee-plans",
            headers=sa_hdr,
            json={
                "plan_code": "MEM-ST-E2E",
                "title": "Annual Student Membership",
                "applies_to": "STUDENT_MEMBERSHIP",
                "amount_minor": 250000,
                "currency": "INR",
                "billing_cycle": "ANNUAL",
            },
        )
        assert r_fp.status_code == 201

        # 1. Aadhaar status is pending (no fake verification)
        r_aad = client.get("/api/v1/registrations/aadhaar/status")
        assert r_aad.status_code == 200
        assert r_aad.json()["available"] is False

        # 2. Google pre-check -> not registered yet
        r_chk1 = client.post(
            "/api/v1/registrations/google/check",
            json={"email": "newskater@irsspl.in", "google_subject": "g-sub-new-1", "role_code": "STUDENT"},
        )
        assert r_chk1.status_code == 200
        assert r_chk1.json()["exists"] is False

        # 3. Student registers with Aadhaar skipped -> immediate limited dashboard token + invoice + Admin 1 task
        r_reg = client.post(
            "/api/v1/registrations/student",
            json={
                "google_email": "newskater@irsspl.in",
                "google_subject": "g-sub-new-1",
                "full_name": "Riya Kulkarni",
                "dob": "2010-05-14",
                "gender": "Female",
                "blood_group": "O+",
                "mobile": "9876543219",
                "address": "12 Marine Lines",
                "city": "Mumbai",
                "district": "Mumbai",
                "state": "Maharashtra",
                "pin_code": "400020",
                "skate_type": "INLINE",
                "skill_level": "BEGINNER",
                "academy_preference": "Mumbai Speed Rink",
                "emergency_contact_name": "Sanjay Kulkarni",
                "emergency_contact_phone": "9876543200",
                "fitness_declared": True,
                "guardian_name": "Sanjay Kulkarni",
                "guardian_email": "parent.riya@irsspl.in",
                "guardian_relationship": "Father",
                "guardian_consent_verified": True,
                "identity_verification_status": "SKIPPED",
                "issue_instant_credentials": True,
                "password": "SkaterPass#2026",
            },
        )
        assert r_reg.status_code == 201
        st_code = r_reg.json()["user_code"]
        st_hdr = {"Authorization": f"Bearer {r_reg.json()['access_token']}"}
        assert st_code.startswith("IRSSPL-ST-")

        # Duplicate Google check now detects existing account & redirects to login
        r_chk2 = client.post(
            "/api/v1/registrations/google/check",
            json={"email": "newskater@irsspl.in", "google_subject": "g-sub-new-1", "role_code": "STUDENT"},
        )
        assert r_chk2.status_code == 200
        assert r_chk2.json()["exists"] is True
        assert r_chk2.json()["redirect_to"] == "/login"

        # 4. Student sees pending invoice & submits offline payment proof -> queued for Admin 4
        r_st_invs = client.get("/api/v1/student/invoices", headers=st_hdr)
        assert r_st_invs.status_code == 200
        assert len(r_st_invs.json()) >= 1
        inv_id = r_st_invs.json()[0]["invoice_id"]
        inv_amt = r_st_invs.json()[0]["amount_minor"]

        r_pay = client.post(
            "/api/v1/payments/offline",
            headers=st_hdr,
            json={
                "invoice_id": inv_id,
                "method": "BANK_TRANSFER",
                "transaction_ref": "UTR-E2E-998877",
                "amount_minor": inv_amt,
                "proof_ref": "receipt-utr-998877",
            },
        )
        assert r_pay.status_code == 201
        pay_id = r_pay.json()["payment_id"]

        r_membership_admin = client.get("/api/v1/memberships", headers=ad1_hdr)
        assert r_membership_admin.status_code == 200
        pending = next(item for item in r_membership_admin.json() if item["invoice_id"] == inv_id)
        assert pending["status"] == "PENDING_PAYMENT"
        assert pending["activation_ready"] is False

        # Simulate a paid invoice awaiting activation without affecting the normal payment flow.
        with TestingSessionLocal() as db:
            invoice = db.get(Invoice, UUID(inv_id))
            previous_invoice_status = invoice.status
            invoice.status = "PAID"
            db.commit()
        ready = next(item for item in client.get("/api/v1/memberships", headers=ad1_hdr).json() if item["invoice_id"] == inv_id)
        assert ready["activation_ready"] is True
        with TestingSessionLocal() as db:
            invoice = db.get(Invoice, UUID(inv_id))
            invoice.status = previous_invoice_status
            db.commit()
        assert client.get("/api/v1/memberships", headers=ad4_hdr).status_code == 403

        # 5. Admin 4 views queue & verifies payment -> Membership activates automatically!
        r_q = client.get("/api/v1/payments/verification-queue", headers=ad4_hdr)
        assert r_q.status_code == 200
        assert any(item["payment_id"] == pay_id for item in r_q.json())
        assert all(item["payment_id"] != unrelated_payment_id for item in r_q.json())
        assert client.get("/api/v1/safety/incidents", headers=ad1_hdr).status_code == 403
        assert client.post(f"/api/v1/payments/{unrelated_payment_id}/verify", headers=ad4_hdr, json={"decision": "VERIFY"}).status_code == 404
        finance_queue = client.get("/api/v1/payments/verification-queue", headers=sa_hdr)
        assert finance_queue.status_code == 200
        assert any(item["payment_id"] == unrelated_payment_id for item in finance_queue.json())

        r_ver = client.post(
            f"/api/v1/payments/{pay_id}/verify",
            headers=ad4_hdr,
            json={"decision": "VERIFY", "remarks": "Bank UTR confirmed"},
        )
        assert r_ver.status_code == 200
        assert r_ver.json()["invoice_status"] == "PAID"

        r_mem = client.get("/api/v1/memberships", headers=st_hdr)
        assert r_mem.status_code == 200
        assert r_mem.json()[0]["status"] == "ACTIVE"
        assert "activation_ready" not in r_mem.json()[0]
        active = next(item for item in client.get("/api/v1/memberships", headers=ad1_hdr).json() if item["invoice_id"] == inv_id)
        assert active["activation_ready"] is False

        # 6. Coach registers & Admin 1 assigns Coach + Student to Batch
        r_coach = client.post(
            "/api/v1/registrations/coach",
            json={
                "google_email": "coach.e2e@irsspl.in",
                "google_subject": "g-sub-coach-1",
                "full_name": "Coach Meera Nair",
                "dob": "1990-02-10",
                "gender": "Female",
                "blood_group": "A+",
                "mobile": "9811122233",
                "address": "Bandra West",
                "city": "Mumbai",
                "district": "Mumbai",
                "state": "Maharashtra",
                "pin_code": "400050",
                "skate_type": "INLINE",
                "coach_experience_years": 6,
                "coach_specialty": "Inline Speed & Endurance",
                "coach_background_consent": True,
                "identity_verification_status": "SKIPPED",
                "issue_instant_credentials": True,
                "password": "CoachPass#2026",
            },
        )
        assert r_coach.status_code == 201
        co_code = r_coach.json()["user_code"]

        r_ov = client.get("/api/v1/org/assignment-overview", headers=ad1_hdr)
        assert r_ov.status_code == 200
        assert any(s["user_code"] == st_code for s in r_ov.json()["students"])
        assert any(c["user_code"] == co_code for c in r_ov.json()["coaches"])

        r_ca = client.post(
            "/api/v1/org/coach-assignments",
            headers=ad1_hdr,
            json={"coach_user_code": co_code, "batch_id": batch_id},
        )
        assert r_ca.status_code == 201

        r_enr = client.post(
            "/api/v1/org/enrollments",
            headers=ad1_hdr,
            json={"target_user_code": st_code, "batch_id": batch_id, "enrollment_type": "PRIMARY"},
        )
        assert r_enr.status_code == 201

        # 7. Independent Parent Registration + Add Under-18 Child (and block 18+ ward)
        r_parent = client.post(
            "/api/v1/registrations/parent",
            json={
                "google_email": "parent.indep@irsspl.in",
                "google_subject": "g-sub-parent-1",
                "full_name": "Priya Deshpande",
                "dob": "1986-07-20",
                "gender": "Female",
                "mobile": "9822001122",
                "address": "Kothrud, Pune",
                "city": "Pune",
                "district": "Pune",
                "state": "Maharashtra",
                "pin_code": "411038",
                "password": "ParentPass#2026",
            },
        )
        assert r_parent.status_code == 201
        p_hdr = {"Authorization": f"Bearer {r_parent.json()['access_token']}"}

        # Adding 18+ student as ward is blocked (422)
        r_adult_ward = client.post(
            "/api/v1/student/children",
            headers=p_hdr,
            json={
                "full_name": "Adult Student",
                "dob": "2002-01-01",
                "gender": "Male",
                "blood_group": "O+",
                "relationship": "Mother",
            },
        )
        assert r_adult_ward.status_code == 422

        # Adding under-18 child succeeds (201) & appears in switcher
        r_child = client.post(
            "/api/v1/student/children",
            headers=p_hdr,
            json={
                "full_name": "Kabir Deshpande",
                "dob": "2014-09-10",
                "gender": "Male",
                "blood_group": "O+",
                "relationship": "Mother",
                "skate_type": "INLINE",
                "skill_level": "BEGINNER",
            },
        )
        assert r_child.status_code == 201
        child_code = r_child.json()["user_code"]

        r_profiles = client.get("/api/v1/student/children", headers=p_hdr)
        assert r_profiles.status_code == 200
        assert any(pr["user_code"] == child_code and pr["relationship"] == "WARD" for pr in r_profiles.json())
    finally:
        app.dependency_overrides.clear()
