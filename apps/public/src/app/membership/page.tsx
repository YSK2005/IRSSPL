"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function MembershipPage() {
  const router = useRouter();
  const [verifyToken, setVerifyToken] = useState("");

  function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = verifyToken.trim();
    if (!trimmed) return;
    router.push(`/public/verify/${encodeURIComponent(trimmed)}`);
  }

  return (
    <PublicRouteShell
      eyebrow="FR-MEM · Annual Memberships & Verification"
      title="IRSSPL Memberships"
      subtitle="Account onboarding and paid annual memberships are separate stages. Verified full payment activates digital ID cards and academy/competition benefits."
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 20,
        }}
      >
        <div className="irsspl-card-orange" style={{ padding: 24, color: "#FFFFFF" }}>
          <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#FFF0E1", letterSpacing: "0.06em" }}>
            ANNUAL STUDENT PASS
          </div>
          <h2 style={{ margin: "8px 0 10px", fontSize: "1.5rem", color: "#FFFFFF" }}>
            Student Membership
          </h2>
          <p style={{ fontSize: "0.92rem", lineHeight: 1.6, color: "#FFF0E1" }}>
            Includes registration, digital ID card with QR, weekly academy & banked track
            sessions, and eligibility for IRSSPL time trials & league rosters.
          </p>
          <ul style={{ paddingLeft: 18, fontSize: "0.88rem", lineHeight: 1.7, color: "#FFFFFF" }}>
            <li>Permanent IRSSPL-ST-XXXXXX User ID</li>
            <li>Verified guardian linking for minor athletes</li>
            <li>Manual annual renewal — never auto-activated on unpaid invoices</li>
          </ul>
          <Link
            href="/register/student"
            style={{
              display: "inline-block",
              marginTop: 14,
              padding: "11px 20px",
              borderRadius: 999,
              background: "#FFFFFF",
              color: "#101820",
              fontWeight: 700,
              textDecoration: "none",
              fontSize: "0.9rem",
            }}
          >
            Register as Student →
          </Link>
        </div>

        <div style={cardStyle}>
          <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#536060" }}>
            CERTIFIED ACCREDITATION
          </div>
          <h2 style={{ margin: "8px 0 10px", fontSize: "1.5rem" }}>Coach Membership</h2>
          <p style={{ fontSize: "0.92rem", lineHeight: 1.6, color: "#536060" }}>
            For coaches leading squads, recording stopwatch & lap splits, and accompanying
            athletes at IRSSPL competitions.
          </p>
          <ul style={{ paddingLeft: 18, fontSize: "0.88rem", lineHeight: 1.7, color: "#536060" }}>
            <li>Permanent `IRSSPL-CO-XXXXXX` User ID</li>
            <li>Background & safeguarding check required before batch access</li>
            <li>Annual IRSSPL coach credential & digital ID card</li>
          </ul>
          <Link
            href="/register/coach"
            style={{
              ...primaryBtnStyle,
              display: "inline-block",
              marginTop: 14,
              textDecoration: "none",
            }}
          >
            Register as Coach →
          </Link>
        </div>
      </div>

      <div style={{ ...cardStyle, marginTop: 22 }}>
        <h2 style={{ marginTop: 0, fontSize: "1.2rem" }}>Verify a Digital ID Card</h2>
        <p style={{ color: "#536060", fontSize: "0.92rem", lineHeight: 1.55 }}>
          Enter the QR verification token from an IRSSPL digital ID card to inspect limited
          public authenticity and validity (DOB and blood group are never exposed publicly).
        </p>
        <form
          onSubmit={handleLookup}
          style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 14 }}
        >
          <div style={{ flex: "1 1 260px" }}>
            <label style={labelStyle} htmlFor="verify-token-input">
              Verification Token
            </label>
            <input
              id="verify-token-input"
              required
              style={inputStyle}
              placeholder="Paste QR verification token"
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
            />
          </div>
          <div style={{ alignSelf: "flex-end" }}>
            <button type="submit" style={primaryBtnStyle}>
              Verify Membership
            </button>
          </div>
        </form>
      </div>
    </PublicRouteShell>
  );
}

