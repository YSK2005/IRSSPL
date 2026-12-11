from __future__ import annotations

import hashlib
import hmac
import json
from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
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


def test_step6_4_billing_webhooks_refunds_ledger_period_close_and_sponsors() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            sa_p = Person(full_name="Super Admin", email="sa64@irsspl.test")
            ad_p = Person(full_name="Finance Admin", email="ad64@irsspl.test")
            st_p = Person(full_name="Payer Student", email="st64@irsspl.test")
            db.add_all([sa_p, ad_p, st_p])
            db.flush()

            sa_acc = Account(
                person_id=sa_p.person_id,
                role_id=roles["SUPER_ADMIN"].role_id,
                user_code="IRSSPL-SA-640001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            ad_acc = Account(
                person_id=ad_p.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-640001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            st_acc = Account(
                person_id=st_p.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-640001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            db.add_all([sa_acc, ad_acc, st_acc])
            db.flush()
            for perm in db.scalars(select(Permission)).all():
                db.add(
                    AccountPermission(
                        account_id=ad_acc.account_id,
                        permission_id=perm.permission_id,
                    )
                )
            db.flush()

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            s_sa = AccountSession(account_id=sa_acc.account_id, mfa_verified=True, expires_at=exp)
            s_ad = AccountSession(account_id=ad_acc.account_id, mfa_verified=True, expires_at=exp)
            s_st = AccountSession(account_id=st_acc.account_id, mfa_verified=False, expires_at=exp)
            db.add_all([s_sa, s_ad, s_st])
            db.commit()

            toks = {
                "SA": create_access_token(
                    subject_account_id=str(sa_acc.account_id),
                    user_code=sa_acc.user_code,
                    role_code="SUPER_ADMIN",
                    session_id=str(s_sa.session_id),
                    mfa_verified=True,
                ),
                "AD": create_access_token(
                    subject_account_id=str(ad_acc.account_id),
                    user_code=ad_acc.user_code,
                    role_code="ADMIN",
                    session_id=str(s_ad.session_id),
                    mfa_verified=True,
                ),
                "ST": create_access_token(
                    subject_account_id=str(st_acc.account_id),
                    user_code=st_acc.user_code,
                    role_code="STUDENT",
                    session_id=str(s_st.session_id),
                    mfa_verified=False,
                ),
            }

        sa_hdr = {"Authorization": f"Bearer {toks['SA']}"}
        ad_hdr = {"Authorization": f"Bearer {toks['AD']}"}
        st_hdr = {"Authorization": f"Bearer {toks['ST']}"}

        # 1. Initiate membership + payment intent with Idempotency-Key
        r_mem = client.post("/api/v1/memberships", headers=st_hdr, json={})
        assert r_mem.status_code == 201
        inv_id = r_mem.json()["invoice_id"]

        r_int1 = client.post(
            "/api/v1/payments/intents",
            headers={**st_hdr, "Idempotency-Key": "pay-idem-64"},
            json={"invoice_id": inv_id, "method": "UPI"},
        )
        assert r_int1.status_code == 201
        r_int2 = client.post(
            "/api/v1/payments/intents",
            headers={**st_hdr, "Idempotency-Key": "pay-idem-64"},
            json={"invoice_id": inv_id, "method": "UPI"},
        )
        assert r_int2.json()["transaction_ref"] == r_int1.json()["transaction_ref"]

        # Mismatched payload on same Idempotency-Key -> 409
        assert (
            client.post(
                "/api/v1/payments/intents",
                headers={**st_hdr, "Idempotency-Key": "pay-idem-64"},
                json={"invoice_id": inv_id, "method": "CARD"},
            ).status_code
            == 409
        )

        # 2. Signed webhook verifies raw HMAC, settles invoice, posts balanced ledger & activates membership
        txn_ref = r_int1.json()["transaction_ref"]
        pay_id = r_int1.json()["payment_id"]
        wh_body = json.dumps({"transaction_ref": txn_ref, "status": "SUCCEEDED"}).encode("utf-8")
        sig = hmac.new(
            get_settings().secret_key.encode("utf-8"), wh_body, hashlib.sha256
        ).hexdigest()

        # Bad signature rejected
        assert (
            client.post(
                "/api/v1/webhooks/payment-provider",
                content=wh_body,
                headers={"Content-Type": "application/json", "X-IRSSPL-Signature": "bad"},
            ).status_code
            == 401
        )

        r_wh = client.post(
            "/api/v1/webhooks/payment-provider",
            content=wh_body,
            headers={"Content-Type": "application/json", "X-IRSSPL-Signature": sig},
        )
        assert r_wh.status_code == 200
        assert r_wh.json()["status"] == "SUCCEEDED"

        # Duplicate webhook deduplicated
        r_wh_dup = client.post(
            "/api/v1/webhooks/payment-provider",
            content=wh_body,
            headers={"Content-Type": "application/json", "X-IRSSPL-Signature": sig},
        )
        assert r_wh_dup.json()["deduplicated"] is True
        assert client.get("/api/v1/student/membership", headers=st_hdr).json()["status"] == "ACTIVE"

        # 3. Refunds: cap invariant + optimistic concurrency
        r_ref1 = client.post(
            "/api/v1/refunds",
            headers=st_hdr,
            json={"payment_id": pay_id, "amount_minor": 150000, "reason": "Partial concession"},
        )
        assert r_ref1.status_code == 201
        ref1_id = r_ref1.json()["refund_id"]

        r_ref2 = client.post(
            "/api/v1/refunds",
            headers=st_hdr,
            json={"payment_id": pay_id, "amount_minor": 150000, "reason": "Second request"},
        )
        assert r_ref2.status_code == 201
        ref2_id = r_ref2.json()["refund_id"]

        # Approve first 1500.00 INR (approved, not yet settled)
        r_dec1 = client.post(
            f"/api/v1/refunds/{ref1_id}/decision",
            headers=ad_hdr,
            json={"decision": "APPROVED", "expected_version": 1},
        )
        assert r_dec1.status_code == 200
        assert r_dec1.json()["status"] == "APPROVED"

        # Approving second 1500.00 INR would total 3000.00 > 2500.00 captured -> 409
        r_dec2 = client.post(
            f"/api/v1/refunds/{ref2_id}/decision",
            headers=ad_hdr,
            json={"decision": "APPROVED", "expected_version": 1},
        )
        assert r_dec2.status_code == 409
        assert r_dec2.json()["detail"]["code"] == "REFUND_EXCEEDS_PAYMENT"

        # Execute settlement on approved refund 1 -> transitions to SUCCEEDED & posts ledger
        r_exec1 = client.post(
            f"/api/v1/refunds/{ref1_id}/execute",
            headers=ad_hdr,
            json={"expected_version": r_dec1.json()["version"], "settlement_ref": "UTR-REF-64001"},
        )
        assert r_exec1.status_code == 200
        assert r_exec1.json()["status"] == "SUCCEEDED"

        # 4. Financial period close blocks unauthorized postings until Super Admin reopens
        r_close = client.post("/api/v1/finance/periods/2026-11/close", headers=ad_hdr)
        assert r_close.status_code == 200
        assert (
            client.post(
                "/api/v1/expenses",
                headers=ad_hdr,
                json={
                    "period_code": "2026-11",
                    "category": "EQUIPMENT",
                    "amount_minor": 20000,
                    "description": "Cones",
                },
            ).status_code
            == 409
        )
        assert client.post("/api/v1/finance/periods/2026-11/reopen", headers=sa_hdr).status_code == 200
        assert (
            client.post(
                "/api/v1/expenses",
                headers=ad_hdr,
                json={
                    "period_code": "2026-11",
                    "category": "EQUIPMENT",
                    "amount_minor": 20000,
                    "description": "Cones",
                },
            ).status_code
            == 201
        )

        # Ledger balanced invariant
        rec = client.get("/api/v1/finance/reconciliation", headers=ad_hdr).json()
        assert rec["ledger_balanced"] is True
        assert rec["payments_succeeded_minor"] == 250000
        assert rec["refunds_succeeded_minor"] == 150000
        assert rec["expenses_total_minor"] == 20000

        # 5. Sponsorship CRM, exclusivity conflict guard, Super Admin approval & child-safe public view
        sp1_id = client.post(
            "/api/v1/public/sponsor-enquiries",
            json={
                "organization_name": "Apex Wheels India",
                "industry": "SKATE_GEAR",
                "contact_name": "Rohan Shah",
                "contact_email": "rohan@apexwheels.in",
            },
        ).json()["sponsor_id"]
        sp2_id = client.post(
            "/api/v1/public/sponsor-enquiries",
            json={
                "organization_name": "Turbo Bearings",
                "industry": "SKATE_GEAR",
                "contact_name": "Neha Rao",
                "contact_email": "neha@turbobearings.in",
            },
        ).json()["sponsor_id"]
        pkg_id = client.post(
            "/api/v1/sponsor-packages",
            headers=ad_hdr,
            json={
                "package_code": "TITLE-2026",
                "name": "League Title Partner",
                "tier": "TITLE",
                "contribution_type": "MONETARY",
                "amount_minor": 5000000,
            },
        ).json()["package_id"]

        r_ctr1 = client.post(
            "/api/v1/sponsor-contracts",
            headers=ad_hdr,
            json={
                "sponsor_id": sp1_id,
                "package_id": pkg_id,
                "scope_type": "LEAGUE",
                "scope_ref": "MH-2026",
                "exclusive": True,
                "amount_minor": 5000000,
                "starts_on": (date.today() - timedelta(days=1)).isoformat(),
                "ends_on": (date.today() + timedelta(days=90)).isoformat(),
            },
        )
        assert r_ctr1.status_code == 201
        ctr1_id = r_ctr1.json()["contract_id"]

        # Overlapping exclusive SKATE_GEAR contract blocked
        r_ctr2 = client.post(
            "/api/v1/sponsor-contracts",
            headers=ad_hdr,
            json={
                "sponsor_id": sp2_id,
                "package_id": pkg_id,
                "scope_type": "LEAGUE",
                "scope_ref": "MH-2026",
                "exclusive": True,
                "amount_minor": 4000000,
                "starts_on": date.today().isoformat(),
                "ends_on": (date.today() + timedelta(days=30)).isoformat(),
            },
        )
        assert r_ctr2.status_code == 409
        assert r_ctr2.json()["detail"]["code"] == "EXCLUSIVE_CONFLICT"

        # Admin cannot approve contract; Super Admin approves & public sees active child-safe sponsor
        assert client.post(f"/api/v1/sponsor-contracts/{ctr1_id}/approve", headers=ad_hdr).status_code == 403
        assert client.post(f"/api/v1/sponsor-contracts/{ctr1_id}/approve", headers=sa_hdr).status_code == 200
        client.post(
            f"/api/v1/sponsor-contracts/{ctr1_id}/deliverables",
            headers=ad_hdr,
            json={"placement": "WEBSITE_BANNER", "title": "Homepage Partner Crest"},
        )
        pub_sp = client.get("/api/v1/public/sponsors").json()
        assert len(pub_sp) == 1
        assert pub_sp[0]["targeted_ads_to_minors"] is False
    finally:
        app.dependency_overrides.clear()
