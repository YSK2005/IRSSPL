from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.admin_ops import Batch, Competition, CompetitionResult
from app.models.com_prv_off import LegalHold, Notification
from app.models.evt_res import Certificate
from app.models.iam import (
    Account,
    AccountPermission,
    AccountSession,
    AdminTask,
    OnboardingToken,
    Permission,
    Person,
    Role,
)
from app.models.org_mem import BatchEnrollment
from app.models.registration import RegistrationApplication
from app.models.safe_lea import ActivityRestriction, MedicalProfile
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


def test_milestone_d_certificates_sse_public_coaches_admin_retention_and_coach_ops(
    tmp_path: Path, monkeypatch
) -> None:
    monkeypatch.setenv("IRSSPL_OBJECT_STORE_DIR", str(tmp_path / "obj_store_d"))
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}
            perms = {p.permission_code: p for p in db.scalars(select(Permission)).all()}

            p_sa = Person(full_name="SA Milestone D", email="sa.d@irsspl.in", mobile="9000000001")
            p_ad1 = Person(full_name="Admin D1", email="ad1.d@irsspl.in", mobile="9000000002")
            p_ad2 = Person(full_name="Admin D2", email="ad2.d@irsspl.in", mobile="9000000003")
            p_co1 = Person(full_name="Coach D Assigned", email="co1.d@irsspl.in", mobile="9000000004")
            p_co2 = Person(full_name="Coach D Unassigned", email="co2.d@irsspl.in", mobile="9000000005")
            p_ext = Person(full_name="Coach D External", email="ext.d@irsspl.in", mobile="9000000006")
            p_st1 = Person(full_name="Athlete D One", email="st1.d@irsspl.in", mobile="9000000007")
            p_st2 = Person(full_name="Athlete D Two", email="st2.d@irsspl.in", mobile="9000000008")
            db.add_all([p_sa, p_ad1, p_ad2, p_co1, p_co2, p_ext, p_st1, p_st2])
            db.flush()

            sa = Account(
                person_id=p_sa.person_id,
                role_id=roles["SUPER_ADMIN"].role_id,
                user_code="IRSSPL-SA-710001",
                password_hash=hash_password("SuperPass!2026"),
                status="ACTIVE",
            )
            ad1 = Account(
                person_id=p_ad1.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-710002",
                password_hash=hash_password("AdminPass!2026"),
                status="ACTIVE",
            )
            ad2 = Account(
                person_id=p_ad2.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-710003",
                password_hash=hash_password("AdminPass!2026"),
                status="ACTIVE",
            )
            co1 = Account(
                person_id=p_co1.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-710004",
                password_hash=hash_password("CoachPass!2026"),
                status="ACTIVE",
            )
            co2 = Account(
                person_id=p_co2.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-710005",
                password_hash=hash_password("CoachPass!2026"),
                status="ACTIVE",
            )
            ext_co = Account(
                person_id=p_ext.person_id,
                role_id=roles["COACH"].role_id,
                user_code="EXT-CO-710006",
                password_hash=hash_password("ExtPass!2026"),
                status="ACTIVE",
            )
            st1 = Account(
                person_id=p_st1.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-710007",
                password_hash=hash_password("StudPass!2026"),
                status="ACTIVE",
            )
            st2 = Account(
                person_id=p_st2.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-710008",
                password_hash=hash_password("StudPass!2026"),
                status="ACTIVE",
            )
            db.add_all([sa, ad1, ad2, co1, co2, ext_co, st1, st2])
            db.flush()

            db.add_all(
                [
                    AccountPermission(
                        account_id=ad1.account_id,
                        permission_id=perms["admin.tasks.manage"].permission_id,
                        granted_by=sa.account_id,
                        scope={"all": True},
                    ),
                    AccountPermission(
                        account_id=ad1.account_id,
                        permission_id=perms["registration.review"].permission_id,
                        granted_by=sa.account_id,
                        scope={"all": True},
                    ),
                ]
            )

            db.add(
                RegistrationApplication(
                    person_id=p_co1.person_id,
                    application_type="COACH",
                    status="APPROVED",
                    google_email="co1.d@irsspl.in",
                    full_name="Coach D Assigned",
                    dob=date(1992, 5, 1),
                    gender="Male",
                    aadhaar_last4="9876",
                    mobile="9000000004",
                    address="Pune",
                    pin_code="411045",
                    academy_preference="Pune Rink",
                    coach_experience_years=8,
                    coach_specialty="Inline Speed Sprints",
                    coach_certifications="RSFI Level 2",
                    fitness_declared=True,
                )
            )

            acad = Academy(
                code="ACAD-D-01",
                name="Pune Track",
                address="Balewadi",
                city="Pune",
                district="Pune",
                state="Maharashtra",
                pin_code="411045",
                capacity=100,
                status="ACTIVE",
                created_by_account_id=sa.account_id,
            )
            db.add(acad)
            db.flush()

            batch = Batch(
                academy_id=acad.academy_id,
                name="Morning Inline Elite",
                category="Inline Senior",
                schedule_summary="Mon/Wed/Fri 06:30",
                capacity=25,
                coach_user_code=co1.user_code,
                status="ACTIVE",
                created_by_account_id=sa.account_id,
            )
            db.add(batch)
            db.flush()

            db.add(
                BatchEnrollment(
                    athlete_user_code=st1.user_code,
                    academy_id=acad.academy_id,
                    batch_id=batch.batch_id,
                    enrollment_type="PRIMARY",
                    starts_on=date(2026, 10, 1),
                    status="ACTIVE",
                )
            )
            db.add(
                MedicalProfile(
                    athlete_user_code=st1.user_code,
                    blood_group="B+",
                    encrypted_medical_details="CONFIDENTIAL_CLINICAL_HISTORY_DO_NOT_LEAK",
                    allergies="Peanuts",
                    emergency_contact_name="Guardian D",
                    emergency_contact_phone="9888877777",
                    fitness_declared=True,
                    clearance_status="RESTRICTED",
                )
            )
            db.add(
                ActivityRestriction(
                    athlete_user_code=st1.user_code,
                    reason="Mild ankle sprain — no high-speed turns",
                    status="ACTIVE",
                    imposed_by_user_code=ad1.user_code,
                )
            )

            now = datetime.now(timezone.utc)
            comp = Competition(
                event_code="EVT-D-2026",
                title="IRSSPL Pune Open 2026",
                venue="Balewadi Rink",
                event_tier="ORDINARY",
                starts_at=now,
                ends_at=now + timedelta(days=1),
                status="SCHEDULED",
                created_by_account_id=sa.account_id,
            )
            db.add(comp)
            db.flush()

            res = CompetitionResult(
                event_id=comp.event_id,
                athlete_code=st1.user_code,
                athlete_name="Athlete D One",
                category="500m Inline",
                position=1,
                official_time_ms=42150,
                points=25,
                result_status="FINAL",
                qualification_confirmed=True,
            )
            db.add(res)
            db.flush()

            db.add(
                Certificate(
                    certificate_code="CERT-D-2026-001",
                    event_id=comp.event_id,
                    result_id=res.result_id,
                    athlete_code=st1.user_code,
                    athlete_name="Athlete D One",
                    category="500m Inline",
                    medal="GOLD",
                    signed_qr_payload="CERT-D-2026-001|IRSSPL-ST-710007|GOLD",
                    qr_signature="abcdef1234567890abcdef1234567890",
                    status="ACTIVE",
                )
            )

            task = AdminTask(
                task_type="REGISTRATION_REVIEW",
                object_id="OBJ-D-1",
                status="OPEN",
                version=1,
            )
            db.add(task)
            db.add(
                Notification(
                    account_id=st1.account_id,
                    user_code=st1.user_code,
                    channel="IN_APP",
                    event_key="cert-ready-d-1",
                    title="Certificate Ready",
                    message="Your 500m Inline Gold Certificate is published.",
                    status="DELIVERED",
                )
            )

            # Seed expired & held session/tokens for retention test
            exp_past = now - timedelta(days=5)
            exp_future = now + timedelta(hours=4)
            s_sa = AccountSession(account_id=sa.account_id, mfa_verified=True, expires_at=exp_future)
            s_ad1 = AccountSession(account_id=ad1.account_id, mfa_verified=True, expires_at=exp_future)
            s_co1 = AccountSession(account_id=co1.account_id, mfa_verified=False, expires_at=exp_future)
            s_co2 = AccountSession(account_id=co2.account_id, mfa_verified=False, expires_at=exp_future)
            s_ext = AccountSession(account_id=ext_co.account_id, mfa_verified=False, expires_at=exp_future)
            s_st1 = AccountSession(account_id=st1.account_id, mfa_verified=False, expires_at=exp_future)
            s_st2 = AccountSession(account_id=st2.account_id, mfa_verified=False, expires_at=exp_future)
            s_st2_expired = AccountSession(
                account_id=st2.account_id, mfa_verified=False, expires_at=exp_past
            )
            s_st1_expired_held = AccountSession(
                account_id=st1.account_id, mfa_verified=False, expires_at=exp_past
            )
            db.add_all(
                [
                    s_sa,
                    s_ad1,
                    s_co1,
                    s_co2,
                    s_ext,
                    s_st1,
                    s_st2,
                    s_st2_expired,
                    s_st1_expired_held,
                ]
            )
            db.add(
                OnboardingToken(
                    account_id=st2.account_id,
                    token_hash="expired-tok-hash-d",
                    purpose="PASSWORD_RECOVERY",
                    expires_at=exp_past,
                )
            )
            db.add(
                LegalHold(
                    user_code=st1.user_code,
                    reason="Ongoing appeal hold",
                    status="ACTIVE",
                    placed_by_account_id=sa.account_id,
                )
            )
            db.commit()

            t_sa = create_access_token(
                subject_account_id=str(sa.account_id),
                user_code=sa.user_code,
                role_code="SUPER_ADMIN",
                session_id=str(s_sa.session_id),
                mfa_verified=True,
            )
            t_ad1 = create_access_token(
                subject_account_id=str(ad1.account_id),
                user_code=ad1.user_code,
                role_code="ADMIN",
                session_id=str(s_ad1.session_id),
                mfa_verified=True,
            )
            t_co1 = create_access_token(
                subject_account_id=str(co1.account_id),
                user_code=co1.user_code,
                role_code="COACH",
                session_id=str(s_co1.session_id),
                mfa_verified=False,
            )
            t_co2 = create_access_token(
                subject_account_id=str(co2.account_id),
                user_code=co2.user_code,
                role_code="COACH",
                session_id=str(s_co2.session_id),
                mfa_verified=False,
            )
            t_ext = create_access_token(
                subject_account_id=str(ext_co.account_id),
                user_code=ext_co.user_code,
                role_code="COACH",
                session_id=str(s_ext.session_id),
                mfa_verified=False,
            )
            t_st1 = create_access_token(
                subject_account_id=str(st1.account_id),
                user_code=st1.user_code,
                role_code="STUDENT",
                session_id=str(s_st1.session_id),
                mfa_verified=False,
            )
            t_st2 = create_access_token(
                subject_account_id=str(st2.account_id),
                user_code=st2.user_code,
                role_code="STUDENT",
                session_id=str(s_st2.session_id),
                mfa_verified=False,
            )
            batch_id = str(batch.batch_id)
            task_id = str(task.task_id)

        # 1. Branded Certificate list & PDF download (with cross-student 403)
        r_certs = client.get("/api/v1/certificates/me", headers={"Authorization": f"Bearer {t_st1}"})
        assert r_certs.status_code == 200
        assert len(r_certs.json()) == 1
        assert r_certs.json()[0]["certificate_code"] == "CERT-D-2026-001"

        r_pdf = client.get(
            "/api/v1/certificates/CERT-D-2026-001/export?format=pdf",
            headers={"Authorization": f"Bearer {t_st1}"},
        )
        assert r_pdf.status_code == 200
        assert r_pdf.headers["content-type"] == "application/pdf"
        assert r_pdf.content.startswith(b"%PDF-1.4")

        r_pdf_other = client.get(
            "/api/v1/certificates/CERT-D-2026-001/export?format=pdf",
            headers={"Authorization": f"Bearer {t_st2}"},
        )
        assert r_pdf_other.status_code == 403

        # 2. Real-time SSE stream snapshot
        r_sse = client.get(
            "/api/v1/stream/events?once=true",
            headers={"Authorization": f"Bearer {t_st1}"},
        )
        assert r_sse.status_code == 200
        assert "text/event-stream" in r_sse.headers["content-type"]
        assert "event: snapshot" in r_sse.text
        assert '"unread_count": 1' in r_sse.text

        # 3. Public Coach Directory (no PII / Aadhaar / mobile / email)
        r_coaches = client.get("/api/v1/public/coaches")
        assert r_coaches.status_code == 200
        co_list = r_coaches.json()
        matched = [c for c in co_list if c["user_code"] == "IRSSPL-CO-710004"]
        assert len(matched) == 1
        assert matched[0]["specialty"] == "Inline Speed Sprints"
        assert matched[0]["active_batches_count"] == 1
        assert "mobile" not in matched[0]
        assert "email" not in matched[0]
        assert "aadhaar_last4" not in matched[0]

        # 4. Admin Task Reassign & Escalation + Staff Files Listing
        r_reassign = client.post(
            f"/api/v1/admin/tasks/{task_id}/reassign",
            headers={"Authorization": f"Bearer {t_ad1}"},
            json={
                "expected_version": 1,
                "target_admin_user_code": "IRSSPL-AD-710003",
                "reason": "Balancing queue",
            },
        )
        assert r_reassign.status_code == 200
        assert r_reassign.json()["version"] == 2
        assert r_reassign.json()["assigned_admin_user_code"] == "IRSSPL-AD-710003"

        r_esc_stale = client.post(
            f"/api/v1/admin/tasks/{task_id}/escalate",
            headers={"Authorization": f"Bearer {t_ad1}"},
            json={"expected_version": 1, "reason": "Stale attempt"},
        )
        assert r_esc_stale.status_code == 409

        r_esc = client.post(
            f"/api/v1/admin/tasks/{task_id}/escalate",
            headers={"Authorization": f"Bearer {t_ad1}"},
            json={"expected_version": 2, "reason": "Needs Super Admin decision"},
        )
        assert r_esc.status_code == 200
        assert r_esc.json()["status"] == "ESCALATED_SUPER_ADMIN"

        r_intent = client.post(
            "/api/v1/files/upload-intent",
            headers={"Authorization": f"Bearer {t_st1}"},
            json={
                "filename": "protest-clip.pdf",
                "content_type": "application/pdf",
                "size_bytes": 64,
                "category": "PROTEST_EVIDENCE",
                "visibility": "STAFF",
            },
        )
        assert r_intent.status_code == 201
        fid = r_intent.json()["file_id"]
        assert (
            client.put(
                f"/api/v1/files/{fid}/content",
                headers={"Authorization": f"Bearer {t_st1}"},
                files={"file": ("protest-clip.pdf", b"%PDF-1.4 evidence", "application/pdf")},
            ).status_code
            == 200
        )
        r_admin_files = client.get("/api/v1/files", headers={"Authorization": f"Bearer {t_ad1}"})
        assert r_admin_files.status_code == 200
        assert any(f["file_id"] == fid for f in r_admin_files.json())

        # 5. Super Admin Data Retention Run honors Legal Hold
        r_ret = client.post(
            "/api/v1/superadmin/retention/run",
            headers={"Authorization": f"Bearer {t_sa}"},
        )
        assert r_ret.status_code == 200
        ret_body = r_ret.json()
        assert ret_body["purged_expired_sessions"] == 1
        assert ret_body["purged_expired_tokens"] == 1
        assert ret_body["active_legal_holds_skipped"] == 1

        # 6. Coach Need-to-Know Emergency Medical & Batch Schedule Notice
        r_med_ok = client.get(
            "/api/v1/coach/students/IRSSPL-ST-710007/emergency-medical",
            headers={"Authorization": f"Bearer {t_co1}"},
        )
        assert r_med_ok.status_code == 200
        med_body = r_med_ok.json()
        assert med_body["blood_group"] == "B+"
        assert med_body["emergency_contact_phone"] == "9888877777"
        assert "ankle sprain" in med_body["active_restriction_reason"]
        assert "encrypted_medical_details" not in med_body

        assert (
            client.get(
                "/api/v1/coach/students/IRSSPL-ST-710007/emergency-medical",
                headers={"Authorization": f"Bearer {t_co2}"},
            ).status_code
            == 403
        )
        assert (
            client.get(
                "/api/v1/coach/students/IRSSPL-ST-710007/emergency-medical",
                headers={"Authorization": f"Bearer {t_ext}"},
            ).status_code
            == 403
        )

        r_sched = client.post(
            f"/api/v1/coach/batches/{batch_id}/schedule-notice",
            headers={"Authorization": f"Bearer {t_co1}"},
            json={
                "notice_type": "RESCHEDULE",
                "session_date": "2026-12-22",
                "details": "Track resurfacing - session moved to 17:30",
            },
        )
        assert r_sched.status_code == 201
        assert r_sched.json()["notified_athletes_count"] == 1

        assert (
            client.post(
                f"/api/v1/coach/batches/{batch_id}/schedule-notice",
                headers={"Authorization": f"Bearer {t_ext}"},
                json={
                    "notice_type": "CANCEL",
                    "session_date": "2026-12-22",
                    "details": "Blocked external coach",
                },
            ).status_code
            == 403
        )
    finally:
        app.dependency_overrides.clear()
