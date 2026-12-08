"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  ExistingMemberRedirectError,
  fetchVenueQrMetadata,
  submitSpotRegistration,
  type SpotRegisterResponse,
  type VenueQrMetadata,
} from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

function computeAge(dobValue: string): number | null {
  if (!dobValue) return null;
  const parsed = new Date(`${dobValue}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const m = now.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age;
}

function SpotRegisterContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [meta, setMeta] = useState<VenueQrMetadata | null>(null);
  const [metaLoading, setMetaLoading] = useState(Boolean(token));
  const [metaError, setMetaError] = useState<string | null>(null);

  const [form, setForm] = useState({
    full_name: "",
    dob: "",
    gender: "Female",
    mobile: "",
    email: "",
    skate_type: "INLINE" as "QUAD" | "INLINE",
    category: "Open",
    club_or_academy: "",
    accompanying_athlete_ref: "",
    guardian_consent_verified: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [memberRedirectUrl, setMemberRedirectUrl] = useState<string | null>(null);
  const [result, setResult] = useState<SpotRegisterResponse | null>(null);

  useEffect(() => {
    if (!token) {
      setMetaLoading(false);
      return;
    }
    let active = true;
    fetchVenueQrMetadata(token)
      .then((res) => {
        if (active) setMeta(res);
      })
      .catch((err) => {
        if (active) {
          setMetaError(err instanceof Error ? err.message : "Invalid or expired venue QR.");
        }
      })
      .finally(() => {
        if (active) setMetaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const age = useMemo(() => computeAge(form.dob), [form.dob]);
  const isMinorAthlete =
    meta?.participant_type === "EXTERNAL_ATHLETE" && age !== null && age < 18;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !meta) return;
    setSubmitError(null);
    setMemberRedirectUrl(null);
    setSubmitting(true);
    try {
      const res = await submitSpotRegistration(token, {
        full_name: form.full_name,
        dob: form.dob,
        gender: form.gender,
        mobile: form.mobile,
        email: form.email,
        skate_type:
          meta.participant_type === "EXTERNAL_ATHLETE" ? form.skate_type : undefined,
        category: form.category.trim() || undefined,
        club_or_academy: form.club_or_academy.trim() || undefined,
        accompanying_athlete_ref: form.accompanying_athlete_ref.trim() || undefined,
        guardian_consent_verified: form.guardian_consent_verified,
      });
      setResult(res);
    } catch (err) {
      if (err instanceof ExistingMemberRedirectError) {
        setSubmitError(err.message);
        setMemberRedirectUrl(err.redirectUrl);
      } else {
        setSubmitError(err instanceof Error ? err.message : "Spot registration failed.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <div style={cardStyle}>
        <h2 style={{ marginTop: 0 }}>Venue QR Token Required</h2>
        <p style={{ color: "#6B2D3D", lineHeight: 1.6 }}>
          On-the-spot competition QR registration is exclusively for non-IRSSPL external
          athletes and accompanying external coaches scanning an Admin-issued event QR at the
          venue (`CR-02`).
        </p>
        <p style={{ color: "#6B2D3D", lineHeight: 1.6 }}>
          Existing IRSSPL members must sign in normally through the Member Login page.
        </p>
        <Link href="/login" style={{ ...primaryBtnStyle, textDecoration: "none" }}>
          Existing Member Login →
        </Link>
      </div>
    );
  }

  if (metaLoading) {
    return (
      <div style={cardStyle}>
        <p style={{ margin: 0, color: "#6B2D3D" }}>Validating event QR token...</p>
      </div>
    );
  }

  if (metaError || !meta) {
    return (
      <div style={cardStyle}>
        <h2 style={{ marginTop: 0, color: "#7A1C24" }}>Venue QR Unavailable</h2>
        <p style={{ color: "#6B2D3D" }}>{metaError || "Unable to load venue QR details."}</p>
        <Link href="/login" style={{ ...primaryBtnStyle, textDecoration: "none" }}>
          Member Login
        </Link>
      </div>
    );
  }

  if (result) {
    return (
      <div style={cardStyle}>
        <h2 style={{ marginTop: 0 }}>External Event Accreditation Issued</h2>
        <p style={{ color: "#6B2D3D", lineHeight: 1.6 }}>{result.message}</p>
        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 14,
            background: "#FAF6F0",
            padding: 16,
            borderRadius: 12,
          }}
        >
          <div>
            <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Accreditation Code</dt>
            <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{result.accreditation_code}</dd>
          </div>
          <div>
            <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Event</dt>
            <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{result.event_code}</dd>
          </div>
          <div>
            <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Participant Type</dt>
            <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{result.participant_type}</dd>
          </div>
          <div>
            <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Annual Membership</dt>
            <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>
              {result.grants_annual_membership ? "Yes" : "Event-Only (None)"}
            </dd>
          </div>
        </dl>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={cardStyle}>
      <div
        style={{
          padding: "12px 14px",
          borderRadius: 12,
          background: "#FAF6F0",
          border: "1px solid rgba(74, 20, 34, 0.16)",
          marginBottom: 18,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
        }}
      >
        <div>
          <div style={{ fontWeight: 700 }}>{meta.event_title}</div>
          <div style={{ fontSize: "0.84rem", color: "#6B2D3D" }}>
            {meta.event_code} ·{" "}
            {meta.participant_type === "EXTERNAL_ATHLETE"
              ? "External Athlete Entry"
              : "Accompanying External Coach"}
          </div>
        </div>
        <Link
          href={meta.member_redirect_url}
          style={{ fontSize: "0.86rem", fontWeight: 700, color: "#5C1E2E" }}
        >
          Already an IRSSPL member? Sign in here →
        </Link>
      </div>

      {submitError && (
        <div
          role="alert"
          style={{
            background: "#FDECEC",
            color: "#7A1C24",
            padding: "12px 14px",
            borderRadius: 10,
            marginBottom: 18,
            fontSize: "0.9rem",
            fontWeight: 600,
          }}
        >
          <div>{submitError}</div>
          {memberRedirectUrl && (
            <div style={{ marginTop: 8 }}>
              <Link href={memberRedirectUrl} style={{ color: "#5C1E2E", fontWeight: 700 }}>
                Go to Member Login →
              </Link>
            </div>
          )}
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 16,
        }}
      >
        <div>
          <label style={labelStyle} htmlFor="ext-name">
            Full Name *
          </label>
          <input
            id="ext-name"
            required
            style={inputStyle}
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
        </div>

        <div>
          <label style={labelStyle} htmlFor="ext-email">
            Email *
          </label>
          <input
            id="ext-email"
            type="email"
            required
            style={inputStyle}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>

        <div>
          <label style={labelStyle} htmlFor="ext-mobile">
            Mobile Number *
          </label>
          <input
            id="ext-mobile"
            required
            style={inputStyle}
            value={form.mobile}
            onChange={(e) => setForm({ ...form, mobile: e.target.value })}
          />
        </div>

        <div>
          <label style={labelStyle} htmlFor="ext-dob">
            Date of Birth *
          </label>
          <input
            id="ext-dob"
            type="date"
            required
            style={inputStyle}
            value={form.dob}
            onChange={(e) => setForm({ ...form, dob: e.target.value })}
          />
        </div>

        <div>
          <label style={labelStyle} htmlFor="ext-gender">
            Gender *
          </label>
          <select
            id="ext-gender"
            style={inputStyle}
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
          >
            <option value="Female">Female</option>
            <option value="Male">Male</option>
            <option value="Non-Binary">Non-Binary</option>
          </select>
        </div>

        {meta.participant_type === "EXTERNAL_ATHLETE" ? (
          <div>
            <label style={labelStyle} htmlFor="ext-skate">
              Skate Type *
            </label>
            <select
              id="ext-skate"
              style={inputStyle}
              value={form.skate_type}
              onChange={(e) =>
                setForm({ ...form, skate_type: e.target.value as "QUAD" | "INLINE" })
              }
            >
              <option value="INLINE">Inline</option>
              <option value="QUAD">Quad</option>
            </select>
          </div>
        ) : (
          <div>
            <label style={labelStyle} htmlFor="ext-athlete-ref">
              Accompanying External Athlete Name / Ref
            </label>
            <input
              id="ext-athlete-ref"
              style={inputStyle}
              value={form.accompanying_athlete_ref}
              onChange={(e) =>
                setForm({ ...form, accompanying_athlete_ref: e.target.value })
              }
            />
          </div>
        )}

        <div>
          <label style={labelStyle} htmlFor="ext-club">
            External Club / School (Optional)
          </label>
          <input
            id="ext-club"
            style={inputStyle}
            value={form.club_or_academy}
            onChange={(e) => setForm({ ...form, club_or_academy: e.target.value })}
          />
        </div>
      </div>

      {isMinorAthlete && (
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 18,
            fontSize: "0.9rem",
            fontWeight: 600,
          }}
        >
          <input
            type="checkbox"
            checked={form.guardian_consent_verified}
            onChange={(e) =>
              setForm({ ...form, guardian_consent_verified: e.target.checked })
            }
          />
          I confirm verified parent/guardian consent for this minor external athlete. *
        </label>
      )}

      <div style={{ marginTop: 22 }}>
        <button type="submit" disabled={submitting} style={primaryBtnStyle}>
          {submitting ? "Registering..." : "Complete Event-Only Registration"}
        </button>
      </div>
    </form>
  );
}

export default function SpotRegisterPage() {
  return (
    <PublicRouteShell
      eyebrow="FR-EXT / CR-02 · External-Only Venue QR"
      title="On-the-Spot Competition Registration"
      subtitle="Exclusively for external non-IRSSPL participants and accompanying external coaches. Creates an event-only accreditation without annual membership."
      hideNav
    >
      <Suspense fallback={<div style={cardStyle}>Loading venue registration...</div>}>
        <SpotRegisterContent />
      </Suspense>
    </PublicRouteShell>
  );
}
