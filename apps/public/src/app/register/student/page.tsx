"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  submitStudentRegistration,
  type RegistrationSubmitResponse,
} from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../../components/PublicRouteShell";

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

export default function StudentRegistrationPage() {
  const [form, setForm] = useState({
    google_email: "",
    full_name: "",
    dob: "",
    gender: "Female",
    blood_group: "O+",
    mobile: "",
    address: "",
    pin_code: "",
    academy_preference: "IRSSPL Central Banked Track",
    skate_type: "INLINE" as "QUAD" | "INLINE",
    skill_level: "Intermediate",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    medical_notes: "",
    fitness_declared: false,
    media_consent: false,
    guardian_name: "",
    guardian_email: "",
    guardian_relationship: "Parent",
    guardian_consent_verified: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RegistrationSubmitResponse | null>(null);

  const age = useMemo(() => computeAge(form.dob), [form.dob]);
  const isMinor = age !== null && age < 18;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await submitStudentRegistration({
        ...form,
        medical_notes: form.medical_notes.trim() || undefined,
        guardian_name: isMinor ? form.guardian_name : undefined,
        guardian_email: isMinor ? form.guardian_email : undefined,
        guardian_relationship: isMinor ? form.guardian_relationship : undefined,
      });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit student registration.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="FR-REG · Student & Guardian Onboarding"
      title="Student Athlete Registration"
      subtitle="Submit your athlete profile for central verification. Applicants under 18 require verified parent/guardian consent."
    >
      {result ? (
        <div style={cardStyle}>
          <h2 style={{ marginTop: 0, color: "#4A1422" }}>Registration Submitted</h2>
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
              <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Application ID</dt>
              <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{result.application_id}</dd>
            </div>
            <div>
              <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Status</dt>
              <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{result.status}</dd>
            </div>
            <div>
              <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Minor / Guardian Link</dt>
              <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>
                {result.is_minor ? "Yes (Guardian Verified)" : "Adult Applicant"}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Duplicate Review Flag</dt>
              <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>
                {result.duplicate_flag ? "Flagged for Admin Review" : "Clear"}
              </dd>
            </div>
          </dl>
          <div style={{ display: "flex", gap: 12, marginTop: 20, flexWrap: "wrap" }}>
            <Link href="/membership" style={{ ...primaryBtnStyle, textDecoration: "none" }}>
              View Membership Info
            </Link>
            <Link
              href="/login"
              style={{
                padding: "12px 20px",
                borderRadius: 999,
                border: "1px solid #5C1E2E",
                color: "#5C1E2E",
                textDecoration: "none",
                fontWeight: 700,
                fontSize: "0.94rem",
              }}
            >
              Go to Member Login
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={cardStyle}>
          {error && (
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
              {error}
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
              <label style={labelStyle} htmlFor="student-name">
                Full Name *
              </label>
              <input
                id="student-name"
                required
                style={inputStyle}
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-email">
                Google Email *
              </label>
              <input
                id="student-email"
                type="email"
                required
                style={inputStyle}
                value={form.google_email}
                onChange={(e) => setForm({ ...form, google_email: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-dob">
                Date of Birth *
              </label>
              <input
                id="student-dob"
                type="date"
                required
                style={inputStyle}
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-gender">
                Gender *
              </label>
              <select
                id="student-gender"
                style={inputStyle}
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Non-Binary">Non-Binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-blood">
                Blood Group *
              </label>
              <input
                id="student-blood"
                required
                style={inputStyle}
                value={form.blood_group}
                onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-mobile">
                Mobile Number *
              </label>
              <input
                id="student-mobile"
                required
                style={inputStyle}
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-skate">
                Skate Discipline *
              </label>
              <select
                id="student-skate"
                style={inputStyle}
                value={form.skate_type}
                onChange={(e) =>
                  setForm({ ...form, skate_type: e.target.value as "QUAD" | "INLINE" })
                }
              >
                <option value="INLINE">Inline Speed / Slalom</option>
                <option value="QUAD">Quad Rink / Track</option>
              </select>
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-skill">
                Skill Level *
              </label>
              <select
                id="student-skill"
                style={inputStyle}
                value={form.skill_level}
                onChange={(e) => setForm({ ...form, skill_level: e.target.value })}
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Competitive">Competitive</option>
                <option value="Elite">Elite</option>
              </select>
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-academy">
                Preferred Academy *
              </label>
              <input
                id="student-academy"
                required
                style={inputStyle}
                value={form.academy_preference}
                onChange={(e) => setForm({ ...form, academy_preference: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="student-pin">
                PIN Code *
              </label>
              <input
                id="student-pin"
                required
                style={inputStyle}
                value={form.pin_code}
                onChange={(e) => setForm({ ...form, pin_code: e.target.value })}
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle} htmlFor="student-address">
              Residential Address *
            </label>
            <input
              id="student-address"
              required
              style={inputStyle}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 16,
              marginTop: 16,
            }}
          >
            <div>
              <label style={labelStyle} htmlFor="emergency-name">
                Emergency Contact Name *
              </label>
              <input
                id="emergency-name"
                required
                style={inputStyle}
                value={form.emergency_contact_name}
                onChange={(e) =>
                  setForm({ ...form, emergency_contact_name: e.target.value })
                }
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="emergency-phone">
                Emergency Contact Phone *
              </label>
              <input
                id="emergency-phone"
                required
                style={inputStyle}
                value={form.emergency_contact_phone}
                onChange={(e) =>
                  setForm({ ...form, emergency_contact_phone: e.target.value })
                }
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle} htmlFor="medical-notes">
              Medical / Allergy Notes (Restricted)
            </label>
            <input
              id="medical-notes"
              style={inputStyle}
              placeholder="Optional — allergies, asthma, or medical clearance notes"
              value={form.medical_notes}
              onChange={(e) => setForm({ ...form, medical_notes: e.target.value })}
            />
          </div>

          {isMinor && (
            <div
              style={{
                marginTop: 22,
                padding: 18,
                borderRadius: 14,
                background: "#FAF6F0",
                border: "1px solid rgba(92, 30, 46, 0.25)",
              }}
            >
              <h3 style={{ margin: "0 0 8px", fontSize: "1rem", color: "#5C1E2E" }}>
                Minor Applicant — Mandatory Guardian Verification (Age {age})
              </h3>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: 14,
                  marginTop: 12,
                }}
              >
                <div>
                  <label style={labelStyle} htmlFor="guardian-name">
                    Guardian Full Name *
                  </label>
                  <input
                    id="guardian-name"
                    required
                    style={inputStyle}
                    value={form.guardian_name}
                    onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
                  />
                </div>
                <div>
                  <label style={labelStyle} htmlFor="guardian-email">
                    Guardian Google Email *
                  </label>
                  <input
                    id="guardian-email"
                    type="email"
                    required
                    style={inputStyle}
                    value={form.guardian_email}
                    onChange={(e) => setForm({ ...form, guardian_email: e.target.value })}
                  />
                </div>
                <div>
                  <label style={labelStyle} htmlFor="guardian-rel">
                    Relationship *
                  </label>
                  <input
                    id="guardian-rel"
                    required
                    style={inputStyle}
                    value={form.guardian_relationship}
                    onChange={(e) =>
                      setForm({ ...form, guardian_relationship: e.target.value })
                    }
                  />
                </div>
              </div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginTop: 12,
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
                I confirm verified parent/guardian consent for this minor athlete.
              </label>
            </div>
          )}

          <div style={{ marginTop: 20, display: "grid", gap: 10 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.9rem" }}>
              <input
                type="checkbox"
                checked={form.fitness_declared}
                onChange={(e) => setForm({ ...form, fitness_declared: e.target.checked })}
              />
              I declare the athlete is medically fit for roller speed skating training. *
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.9rem" }}>
              <input
                type="checkbox"
                checked={form.media_consent}
                onChange={(e) => setForm({ ...form, media_consent: e.target.checked })}
              />
              Optional: Consent for official IRSSPL race photography & highlights.
            </label>
          </div>

          <div style={{ marginTop: 24, display: "flex", gap: 12, alignItems: "center" }}>
            <button type="submit" disabled={submitting} style={primaryBtnStyle}>
              {submitting ? "Submitting..." : "Submit Student Registration"}
            </button>
          </div>
        </form>
      )}
    </PublicRouteShell>
  );
}
