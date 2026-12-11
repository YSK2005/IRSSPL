from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pyotp
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.admin_ops import Batch, Competition, Invoice
from app.models.bil_fin_spn import LedgerEntry, PaymentTransaction, RefundRequest
from app.models.evt_res import (
    CategoryTemplate,
    EventCategory,
    EventCheckin,
    OfficialAssignment,
    Race,
    RaceTiming,
)
from app.models.iam import (
    Account,
    AccountPermission,
    AccountSession,
    Permission,
    Person,
    Role,
)
from app.models.org_mem import BatchEnrollment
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


def test_milestone_a_security_and_functional_hardening(monkeypatch) -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}
            perms = {p.permission_code: p for p in db.scalars(select(Permission)).all()}

            p_sa = Person(full_name="SA Sec", email="sa.sec@irsspl.test", mobile="9111110001")
            p_ad_reg = Person(full_name="Reg Admin", email="adreg.sec@irsspl.test", mobile="9111110002")
            p_ad_fin = Person(full_name="Fin Admin", email="adfin.sec@irsspl.test", mobile="9111110003")
            p_st1 = Person(full_name="Skater One", email="st1.sec@irsspl.test", mobile="9111110004")
            p_st2 = Person(full_name="Skater Two", email="st2.sec@irsspl.test", mobile="9111110005")
            p_co1 = Person(full_name="Coach Alpha", email="co1.sec@irsspl.test", mobile="9111110006")
            db.add_all([p_sa, p_ad_reg, p_ad_fin, p_st1, p_st2, p_co1])
            db.flush()

            sa_acc = Account(
                person_id=p_sa.person_id,
                role_id=roles["SUPER_ADMIN"].role_id,
                user_code="IRSSPL-SA-710001",
                password_hash=hash_password("SuperPass!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            ad_reg = Account(
                person_id=p_ad_reg.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-710001",
                password_hash=hash_password("AdminPass!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            ad_fin = Account(
                person_id=p_ad_fin.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-710002",
                password_hash=hash_password("AdminPass!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            st1_secret = pyotp.random_base32()
            st1_acc = Account(
                person_id=p_st1.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-710001",
                google_subject="verified-sub-st1",
                password_hash=hash_password("SkaterPass!2026"),
                mfa_enabled=True,
                mfa_secret=st1_secret,
                status="ACTIVE",
            )
            st2_acc = Account(
                person_id=p_st2.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-710002",
                google_subject="verified-sub-st2",
                password_hash=hash_password("SkaterPass!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            co1_acc = Account(
                person_id=p_co1.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-710001",
                password_hash=hash_password("CoachPass!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            db.add_all([sa_acc, ad_reg, ad_fin, st1_acc, st2_acc, co1_acc])
            db.flush()

            db.add_all(
                [
                    AccountPermission(
                        account_id=ad_reg.account_id,
                        permission_id=perms["registration.review"].permission_id,
                    ),
                    AccountPermission(
                        account_id=ad_fin.account_id,
                        permission_id=perms["finance.routine"].permission_id,
                    ),
                    AccountPermission(
                        account_id=ad_fin.account_id,
                        permission_id=perms["events.manage"].permission_id,
                    ),
                ]
            )

            acad = Academy(
                code="ACAD-SEC-01",
                name="IRSSPL Security Academy",
                address="Sec Road",
                city="Pune",
                district="Pune",
                state="Maharashtra",
                pin_code="411001",
                capacity=50,
                status="ACTIVE",
                created_by_account_id=sa_acc.account_id,
            )
            db.add(acad)
            db.flush()

            batch_a = Batch(
                academy_id=acad.academy_id,
                name="Alpha Batch",
                category="Sprint",
                schedule_summary="Mon/Wed 06:00",
                capacity=20,
                coach_user_code="IRSSPL-CO-710001",
                status="ACTIVE",
                created_by_account_id=sa_acc.account_id,
            )
            db.add(batch_a)
            db.flush()

            db.add(
                BatchEnrollment(
                    athlete_user_code="IRSSPL-ST-710001",
                    academy_id=acad.academy_id,
                    batch_id=batch_a.batch_id,
                    enrollment_type="PRIMARY",
                    starts_on=datetime.now(timezone.utc).date(),
                    status="ACTIVE",
                    approved_by_account_id=sa_acc.account_id,
                )
            )

            inv_st1 = Invoice(
                invoice_number="INV-SEC-001",
                person_email="st1.sec@irsspl.test",
                user_code="IRSSPL-ST-710001",
                description="Membership Fee",
                amount_minor=250000,
                status="PENDING",
                created_by_account_id=ad_fin.account_id,
            )
            inv_st1_paid = Invoice(
                invoice_number="INV-SEC-002",
                person_email="st1.sec@irsspl.test",
                user_code="IRSSPL-ST-710001",
                description="Settled Fee",
                amount_minor=200000,
                status="PAID",
                payment_ref="PAY-SEC-002",
                paid_at=datetime.now(timezone.utc),
                created_by_account_id=ad_fin.account_id,
            )
            db.add_all([inv_st1, inv_st1_paid])
            db.flush()

            pay_st1 = PaymentTransaction(
                invoice_id=inv_st1_paid.invoice_id,
                transaction_ref="PAY-SEC-002",
                method="UPI",
                amount_minor=200000,
                currency="INR",
                status="SUCCEEDED",
                settled_at=datetime.now(timezone.utc),
            )
            db.add(pay_st1)

            comp = Competition(
                event_code="SEC-OPEN-26",
                title="Security Open",
                venue="Pune Track",
                event_tier="ORDINARY",
                starts_at=datetime.now(timezone.utc) + timedelta(days=2),
                ends_at=datetime.now(timezone.utc) + timedelta(days=3),
                status="PUBLISHED",
                created_by_account_id=sa_acc.account_id,
            )
            db.add(comp)
            db.flush()
            tpl = CategoryTemplate(
                template_code="SEC-300",
                name="Sec 300m",
                age_group="OPEN",
                gender="OPEN",
                skate_type="INLINE",
                created_by_account_id=sa_acc.account_id,
            )
            db.add(tpl)
            db.flush()
            ec = EventCategory(
                event_id=comp.event_id,
                template_id=tpl.template_id,
                category_name="Open 300m",
                distance_m=300,
            )
            db.add(ec)
            db.flush()
            race = Race(
                event_id=comp.event_id,
                event_category_id=ec.event_category_id,
                stage="FINAL",
                heat_number=1,
                track_name="Track-A",
                scheduled_at=datetime.now(timezone.utc) + timedelta(days=2),
            )
            db.add(race)
            db.flush()
            db.add(
                RaceTiming(
                    race_id=race.race_id,
                    event_id=comp.event_id,
                    athlete_code="IRSSPL-ST-710001",
                    official_user_code="IRSSPL-AD-710002",
                    elapsed_ms=29500,
                )
            )
            db.add(
                OfficialAssignment(
                    event_id=comp.event_id,
                    user_code="IRSSPL-CO-710001",
                    duty="REFEREE",
                    status="ACTIVE",
                    assigned_by_account_id=ad_fin.account_id,
                )
            )

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            s_sa = AccountSession(account_id=sa_acc.account_id, mfa_verified=True, expires_at=exp)
            s_ad_reg = AccountSession(account_id=ad_reg.account_id, mfa_verified=True, expires_at=exp)
            s_ad_fin = AccountSession(account_id=ad_fin.account_id, mfa_verified=True, expires_at=exp)
            s_st1_pending = AccountSession(account_id=st1_acc.account_id, mfa_verified=False, expires_at=exp)
            s_st1 = AccountSession(account_id=st1_acc.account_id, mfa_verified=True, expires_at=exp)
            s_st2 = AccountSession(account_id=st2_acc.account_id, mfa_verified=False, expires_at=exp)
            s_co1 = AccountSession(account_id=co1_acc.account_id, mfa_verified=False, expires_at=exp)
            db.add_all([s_sa, s_ad_reg, s_ad_fin, s_st1_pending, s_st1, s_st2, s_co1])
            db.commit()

            ad_reg_hdr = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(ad_reg.account_id), user_code=ad_reg.user_code, role_code='ADMIN', session_id=str(s_ad_reg.session_id), mfa_verified=True)}"
            }
            ad_fin_hdr = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(ad_fin.account_id), user_code=ad_fin.user_code, role_code='ADMIN', session_id=str(s_ad_fin.session_id), mfa_verified=True)}"
            }
            st1_pending_hdr = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(st1_acc.account_id), user_code=st1_acc.user_code, role_code='STUDENT', session_id=str(s_st1_pending.session_id), mfa_verified=False)}"
            }
            st1_hdr = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(st1_acc.account_id), user_code=st1_acc.user_code, role_code='STUDENT', session_id=str(s_st1.session_id), mfa_verified=True)}"
            }
            st2_hdr = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(st2_acc.account_id), user_code=st2_acc.user_code, role_code='STUDENT', session_id=str(s_st2.session_id), mfa_verified=False)}"
            }
            co1_hdr = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(co1_acc.account_id), user_code=co1_acc.user_code, role_code='COACH', session_id=str(s_co1.session_id), mfa_verified=False)}"
            }
            inv_st1_id = str(inv_st1.invoice_id)
            pay_st1_id = str(pay_st1.payment_id)
            comp_id = str(comp.event_id)
            race_id = str(race.race_id)

        # P1-03: Admin & Super Admin log in directly without TOTP MFA
        r_ad_login = client.post(
            "/api/v1/auth/login",
            json={"email": "adreg.sec@irsspl.test", "role_code": "ADMIN", "password": "AdminPass!2026"},
        )
        assert r_ad_login.status_code == 200
        assert r_ad_login.json()["mfa_required"] is False

        # P1-01: /auth/recover requires verified Google assertion in production / when google_client_id set
        r_rec_bad = client.post(
            "/api/v1/auth/recover",
            json={"user_code": "IRSSPL-ST-710001", "google_subject": "spoofed-sub"},
        )
        assert r_rec_bad.status_code == 403

        monkeypatch.setenv("GOOGLE_CLIENT_ID", "prod-client-id.apps.googleusercontent.com")
        get_settings.cache_clear()
        try:
            r_rec_no_token = client.post(
                "/api/v1/auth/recover",
                json={"user_code": "IRSSPL-ST-710001", "google_subject": "verified-sub-st1"},
            )
            assert r_rec_no_token.status_code == 400
            assert r_rec_no_token.json()["detail"]["code"] == "MISSING_GOOGLE_TOKEN"
        finally:
            monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
            get_settings.cache_clear()

        # P1-02: /auth/mfa/enroll blocks silent overwrite of an already MFA-enabled account
        r_mfa_overwrite = client.post("/api/v1/auth/mfa/enroll", headers=st1_pending_hdr)
        assert r_mfa_overwrite.status_code == 403
        assert r_mfa_overwrite.json()["detail"]["code"] == "MFA_REPLACEMENT_FORBIDDEN"

        r_mfa_ok = client.post(
            "/api/v1/auth/mfa/enroll",
            headers=st1_pending_hdr,
            json={"current_code": pyotp.TOTP(st1_secret).now()},
        )
        assert r_mfa_ok.status_code == 200

        # P1-04: Unapproved instant-registered Coach cannot access operational Coach endpoints
        r_coach_reg = client.post(
            "/api/v1/registrations/coach",
            json={
                "google_email": "pending.coach@gmail.com",
                "google_subject": "dev-google-pending.coach@gmail.com",
                "full_name": "Pending Coach",
                "dob": "1990-01-15",
                "gender": "Female",
                "blood_group": "O+",
                "mobile": "9111110099",
                "address": "Coach Lane",
                "pin_code": "411001",
                "academy_preference": "IRSSPL Security Academy",
                "coach_experience_years": 4,
                "coach_specialty": "Sprint",
                "coach_background_consent": True,
                "aadhaar_number": "445566778899",
                "issue_instant_credentials": True,
            },
        )
        assert r_coach_reg.status_code == 201
        pending_co_hdr = {"Authorization": f"Bearer {r_coach_reg.json()['access_token']}"}
        r_pending_batches = client.get("/api/v1/coach/batches", headers=pending_co_hdr)
        assert r_pending_batches.status_code == 403
        assert r_pending_batches.json()["detail"]["code"] == "COACH_APPROVAL_REQUIRED"

        # P1-05: Coach cannot read or write attendance/timing/assessments for unassigned Student Two
        r_unassigned_att = client.post(
            "/api/v1/coach/attendance",
            headers=co1_hdr,
            json={
                "user_code": "IRSSPL-ST-710002",
                "batch_name": "Alpha Batch",
                "session_date": "2026-12-10",
                "status": "PRESENT",
            },
        )
        assert r_unassigned_att.status_code == 403
        assert r_unassigned_att.json()["detail"]["code"] == "COACH_SCOPE_FORBIDDEN"

        r_unassigned_tm = client.post(
            "/api/v1/coach/timings",
            headers=co1_hdr,
            json={
                "athlete_user_code": "IRSSPL-ST-710002",
                "session_label": "Unauthorized Sprint",
                "distance_m": 300,
                "elapsed_ms": 28000,
                "laps": [],
            },
        )
        assert r_unassigned_tm.status_code == 403

        r_unassigned_sync = client.post(
            "/api/v1/sync/operations",
            headers=co1_hdr,
            json={
                "device_id": "tab-1",
                "idempotency_key": "unauth-att-sync-1",
                "entity_type": "ATTENDANCE",
                "payload": {
                    "user_code": "IRSSPL-ST-710002",
                    "batch_name": "Alpha Batch",
                    "session_date": "2026-12-10",
                    "status": "PRESENT",
                },
            },
        )
        assert r_unassigned_sync.status_code == 403

        # P1-06: Granular Admin RBAC permissions enforced on admin_ops.py
        assert client.get("/api/v1/admin/ops/registrations", headers=ad_reg_hdr).status_code == 200
        r_denied_inv = client.get("/api/v1/admin/ops/invoices", headers=ad_reg_hdr)
        assert r_denied_inv.status_code == 403
        assert r_denied_inv.json()["detail"]["code"] == "PERMISSION_DENIED"
        assert client.get("/api/v1/admin/ops/batches", headers=ad_reg_hdr).status_code == 403
        assert client.get("/api/v1/admin/ops/competitions", headers=ad_reg_hdr).status_code == 403

        # P1-07: Student Two cannot pay or request refund on Student One's invoice/payment
        r_idor_intent = client.post(
            "/api/v1/payments/intents",
            headers=st2_hdr,
            json={"invoice_id": inv_st1_id, "method": "UPI"},
        )
        assert r_idor_intent.status_code == 403
        assert r_idor_intent.json()["detail"]["code"] == "INVOICE_ACCESS_DENIED"

        assert (
            client.post(
                "/api/v1/payments/offline",
                headers=st2_hdr,
                json={
                    "invoice_id": inv_st1_id,
                    "method": "BANK_TRANSFER",
                    "transaction_ref": "UTR-IDOR-01",
                    "amount_minor": 250000,
                    "proof_ref": "Fake receipt",
                },
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/v1/refunds",
                headers=st2_hdr,
                json={"payment_id": pay_st1_id, "amount_minor": 50000, "reason": "IDOR refund"},
            ).status_code
            == 403
        )

        # P1-08: Split Refund approval (APPROVED, no ledger settlement) from execution (SUCCEEDED + ledger)
        r_ref = client.post(
            "/api/v1/refunds",
            headers=st1_hdr,
            json={"payment_id": pay_st1_id, "amount_minor": 50000, "reason": "Verified split check"},
        )
        assert r_ref.status_code == 201
        ref_id = r_ref.json()["refund_id"]

        # Cannot execute before APPROVED
        assert (
            client.post(
                f"/api/v1/refunds/{ref_id}/execute",
                headers=ad_fin_hdr,
                json={"expected_version": 1, "settlement_ref": "UTR-EARLY"},
            ).status_code
            == 409
        )

        r_dec = client.post(
            f"/api/v1/refunds/{ref_id}/decision",
            headers=ad_fin_hdr,
            json={"decision": "APPROVED", "expected_version": 1},
        )
        assert r_dec.status_code == 200
        assert r_dec.json()["status"] == "APPROVED"

        with SessionLocal() as db:
            ref_row = db.get(RefundRequest, r_ref.json()["refund_id"] if False else __import__("uuid").UUID(ref_id))
            assert ref_row is not None
            assert ref_row.processed_at is None
            assert (
                db.scalars(
                    select(LedgerEntry).where(LedgerEntry.refund_id == ref_row.refund_id)
                ).all()
                == []
            )

        r_exec = client.post(
            f"/api/v1/refunds/{ref_id}/execute",
            headers=ad_fin_hdr,
            json={"expected_version": r_dec.json()["version"], "settlement_ref": "UTR-SETTLE-71"},
        )
        assert r_exec.status_code == 200
        assert r_exec.json()["status"] == "SUCCEEDED"

        with SessionLocal() as db:
            ref_row2 = db.get(RefundRequest, __import__("uuid").UUID(ref_id))
            assert ref_row2 is not None and ref_row2.processed_at is not None
            ledgers = db.scalars(
                select(LedgerEntry).where(LedgerEntry.refund_id == ref_row2.refund_id)
            ).all()
            assert len(ledgers) == 2

        # P2-11 & P1-10: EVENT_CHECKIN offline sync + resolve_sync_conflict ACCEPT_OFFLINE mutates server row
        r_ck = client.post(
            "/api/v1/sync/operations",
            headers=co1_hdr,
            json={
                "device_id": "gate-1",
                "idempotency_key": "ck-evt-1",
                "entity_type": "EVENT_CHECKIN",
                "payload": {
                    "event_id": comp_id,
                    "participant_ref": "IRSSPL-ST-710001",
                    "participant_type": "ATHLETE",
                    "equipment_ok": True,
                    "status": "PRESENT",
                },
            },
        )
        assert r_ck.status_code == 200
        assert r_ck.json()["status"] == "ACCEPTED"
        with SessionLocal() as db:
            ck_row = db.scalar(
                select(EventCheckin).where(EventCheckin.sync_key == "ck-evt-1")
            )
            assert ck_row is not None and ck_row.participant_ref == "IRSSPL-ST-710001"

        # Trigger RACE_TIMING conflict -> resolve with ACCEPT_OFFLINE -> RaceTiming elapsed_ms updated
        r_rt_conf = client.post(
            "/api/v1/sync/operations",
            headers=co1_hdr,
            json={
                "device_id": "track-timer-1",
                "idempotency_key": "rt-override-1",
                "entity_type": "RACE_TIMING",
                "payload": {
                    "race_id": race_id,
                    "event_id": comp_id,
                    "athlete_code": "IRSSPL-ST-710001",
                    "elapsed_ms": 27420,
                    "outcome_status": "FINISHED",
                },
            },
        )
        assert r_rt_conf.status_code == 200
        assert r_rt_conf.json()["status"] == "CONFLICT"
        op_id = r_rt_conf.json()["operation_id"]

        r_res = client.post(
            f"/api/v1/sync/conflicts/{op_id}/resolve",
            headers=ad_fin_hdr,
            json={"resolution": "ACCEPT_OFFLINE", "note": "Photo finish confirms 27.420s"},
        )
        assert r_res.status_code == 200
        assert r_res.json()["status"] == "ACCEPTED"
        assert r_res.json()["applied_entity"] == "RACE_TIMING"
        with SessionLocal() as db:
            updated_rt = db.scalar(
                select(RaceTiming).where(RaceTiming.athlete_code == "IRSSPL-ST-710001")
            )
            assert updated_rt is not None and updated_rt.elapsed_ms == 27420
    finally:
        app.dependency_overrides.clear()
