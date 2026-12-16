"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  MAHARASHTRA_CITIES,
  checkGoogleRegistration,
  getAadhaarStatus,
  getPortalUrl,
  submitCoachRegistration,
  uploadCoachCertificate,
  uploadProfilePhoto,
  type UploadedCertificateFile,
  type UploadedPhotoFile,
} from "@irsspl/shared";
import { GoogleSignInControl, type GoogleVerifiedIdentity } from "@irsspl/ui";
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

export default function CoachRegistrationPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [googleAuth, setGoogleAuth] = useState<GoogleVerifiedIdentity | null>(null);
  const [existingRedirect, setExistingRedirect] = useState<string | null>(null);
  const [aadhaarNotice, setAadhaarNotice] = useState<string | null>(null);
  const [identityStatus, setIdentityStatus] = useState<"SKIPPED" | "NOT_VERIFIED">("SKIPPED");

  const [form, setForm] = useState({
    google_email: "",
    full_name: "",
    dob: "",
    gender: "Male",
    blood_group: "B+",
    mobile: "",
    address: "",
    city: "",
    district: "",
    state: "",
    pin_code: "",
    skate_type: "INLINE" as "QUAD" | "INLINE",
    coach_experience_years: 3,
    coach_specialty: "Banked Track & Sprint Mechanics",
    coach_education: "RSFI / World Skate Level 1",
    coach_certifications: "",
    coach_prior_academy: "",
    previous_achievements: "",
    academy_preference: "",
    coach_references: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    fitness_declared: false,
    coach_background_consent: false,
    code_of_conduct_accepted: false,
    terms_accepted: false,
    privacy_accepted: false,
    password: "",
  });

  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedPhotoFile | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadedCerts, setUploadedCerts] = useState<UploadedCertificateFile[]>([]);
  const [uploadingCert, setUploadingCert] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const age = useMemo(() => computeAge(form.dob), [form.dob]);

  async function handleGoogleVerified(identity: GoogleVerifiedIdentity) {
    setError(null);
    setExistingRedirect(null);
    try {
      const check = await checkGoogleRegistration({
        id_token: identity.idToken,
        google_subject: identity.googleSubject,
        email: identity.email,
        role_code: "COACH",
      });
      if (check.exists) {
        setExistingRedirect(check.message || "Existing account found. Redirecting to sign in...");
        setTimeout(() => router.push("/login"), 1200);
        return;
      }
      setGoogleAuth(identity);
      setForm((prev) => ({
        ...prev,
        google_email: check.email || identity.email,
        full_name: prev.full_name || identity.fullName || "",
      }));
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google verification failed.");
    }
  }

  async function handleVerifyAadhaarClick() {
    setError(null);
    try {
      const st = await getAadhaarStatus();
      setAadhaarNotice(st.message);
      setIdentityStatus("NOT_VERIFIED");
    } catch {
      setAadhaarNotice(
        "Aadhaar verification integration is not currently available. Please choose 'Skip for Now'."
      );
      setIdentityStatus("NOT_VERIFIED");
    }
  }

  function handleSkipAadhaar() {
    setIdentityStatus("SKIPPED");
    setAadhaarNotice(null);
    setStep(3);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.terms_accepted || !form.privacy_accepted || !form.code_of_conduct_accepted) {
      setError("Please accept the Code of Conduct, Terms & Conditions, and Privacy Policy.");
      return;
    }
    if (form.password.trim().length < 8) {
      setError("Please create a secure password (at least 8 characters).");
      return;
    }
    setSubmitting(true);
    try {
      const certParts: string[] = [];
      if (form.coach_certifications.trim()) certParts.push(form.coach_certifications.trim());
      if (uploadedCerts.length > 0) {
        certParts.push(
          `Uploaded files: ${uploadedCerts.map((c) => `${c.file_name} (${c.file_id})`).join(", ")}`
        );
      }

      const response = await submitCoachRegistration({
        ...form,
        coach_education: form.coach_education.trim() || undefined,
        coach_certifications: certParts.join(" | ") || undefined,
        coach_prior_academy: form.coach_prior_academy.trim() || undefined,
        previous_achievements: form.previous_achievements.trim() || undefined,
        academy_preference: form.academy_preference.trim() || undefined,
        coach_references: form.coach_references.trim() || undefined,
        password: form.password.trim(),
        google_id_token: googleAuth?.idToken,
        google_subject: googleAuth?.googleSubject,
        issue_instant_credentials: true,
        identity_verification_status: identityStatus,
        photo_id: uploadedPhoto?.photo_id,
      });
      if (response.access_token && typeof window !== "undefined") {
        window.localStorage.setItem("irsspl_token_coach", response.access_token);
        window.location.href = `${getPortalUrl("coach")}#auth_token=${encodeURIComponent(
          response.access_token
        )}`;
        return;
      }
      router.push("/coach");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit coach registration.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="IRSSPL Onboarding · Coach"
      title="Coach Registration"
      subtitle="Step 1: Google OAuth · Step 2: Aadhaar Verification · Step 3: Coach Credentials"
      hideNav
    >
      <div style={{ display: "grid", gap: 16 }}>
        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            padding: "10px 14px",
            borderRadius: 12,
            background: "#F3F0E8",
            fontSize: "0.84rem",
            fontWeight: 700,
          }}
        >
          <span style={{ color: step === 1 ? "#F4510B" : "#303B3B" }}>1. Google OAuth</span>
          <span>→</span>
          <span style={{ color: step === 2 ? "#F4510B" : "#303B3B" }}>
            2. Aadhaar Verification
          </span>
          <span>→</span>
          <span style={{ color: step === 3 ? "#F4510B" : "#303B3B" }}>
            3. Coach Profile &amp; Dashboard
          </span>
        </div>

        {error && (
          <div style={{ padding: 12, borderRadius: 12, background: "#FDE8E8", color: "#9B1C1C" }}>
            {error}
          </div>
        )}

        {step === 1 && (
          <div style={{ ...cardStyle, display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, color: "#101820" }}>Step 1 — Continue with Google</h2>
            <p style={{ margin: 0, color: "#526060" }}>
              Authenticate with Google to verify your email, prevent duplicate Coach accounts, and
              continue your onboarding.
            </p>
            <GoogleSignInControl
              mode="verify"
              roleCode="COACH"
              buttonLabel="Continue with Google"
              onVerifiedIdentity={handleGoogleVerified}
              onError={(msg) => setError(msg)}
            />
            {existingRedirect && (
              <div style={{ padding: 12, borderRadius: 12, background: "#FFF0E1", color: "#101820" }}>
                {existingRedirect}{" "}
                <Link href="/login" style={{ color: "#F4510B", fontWeight: 700 }}>
                  Go to Login
                </Link>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div style={{ ...cardStyle, display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, color: "#101820" }}>Step 2 — Aadhaar Verification</h2>
            <p style={{ margin: 0, color: "#526060" }}>
              Google authentication is not legal identity verification. Aadhaar verification
              integration is pending authorized setup.
            </p>
            {aadhaarNotice && (
              <div style={{ padding: 12, borderRadius: 12, background: "#FFF0E1", color: "#101820" }}>
                {aadhaarNotice}
              </div>
            )}
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button type="button" style={primaryBtnStyle} onClick={handleVerifyAadhaarClick}>
                Verify Aadhaar
              </button>
              <button
                type="button"
                style={{
                  ...primaryBtnStyle,
                  background: "#303B3B",
                  color: "#FFFFFF",
                }}
                onClick={handleSkipAadhaar}
              >
                Skip for Now
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handleSubmit} style={{ ...cardStyle, display: "grid", gap: 16 }}>
            <div style={{ fontSize: "0.85rem", color: "#526060" }}>
              Google Email: <strong>{form.google_email}</strong> · Identity Status:{" "}
              <strong>{identityStatus}</strong>
            </div>

            <h3 style={{ margin: "4px 0 0" }}>Personal &amp; Contact Information</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle}>Full Name *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>
                  Date of Birth * {age !== null ? `(Age: ${age} yrs)` : ""}
                </label>
                <input
                  required
                  type="date"
                  style={inputStyle}
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Gender *</label>
                <select
                  style={inputStyle}
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Blood Group *</label>
                <select
                  style={inputStyle}
                  value={form.blood_group}
                  onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                >
                  {["B+", "B-", "O+", "O-", "A+", "A-", "AB+", "AB-"].map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Mobile Number *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Profile Photograph</label>
                <input
                  type="file"
                  accept="image/*"
                  style={inputStyle}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploadingPhoto(true);
                    try {
                      const up = await uploadProfilePhoto(f);
                      setUploadedPhoto(up);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Photo upload failed.");
                    } finally {
                      setUploadingPhoto(false);
                    }
                  }}
                />
                {uploadingPhoto && <small>Uploading photo...</small>}
                {uploadedPhoto && <small>Uploaded: {uploadedPhoto.file_name}</small>}
              </div>
              <div>
                <label style={labelStyle}>Residential Address *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>City (Maharashtra) *</label>
                <select
                  required
                  style={inputStyle}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                >
                  <option value="">Select Maharashtra City</option>
                  {MAHARASHTRA_CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>District *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>State *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>PIN Code *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.pin_code}
                  onChange={(e) => setForm({ ...form, pin_code: e.target.value })}
                />
              </div>
            </div>

            <h3 style={{ margin: "4px 0 0" }}>Professional Information</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle}>Coaching Experience (Years) *</label>
                <input
                  required
                  type="number"
                  min={0}
                  max={70}
                  style={inputStyle}
                  value={form.coach_experience_years}
                  onChange={(e) =>
                    setForm({ ...form, coach_experience_years: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Educational Qualifications</label>
                <input
                  style={inputStyle}
                  value={form.coach_education}
                  onChange={(e) => setForm({ ...form, coach_education: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Specialization *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.coach_specialty}
                  onChange={(e) => setForm({ ...form, coach_specialty: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Skate Type *</label>
                <select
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
              <div>
                <label style={labelStyle}>Previous Academy</label>
                <input
                  style={inputStyle}
                  value={form.coach_prior_academy}
                  onChange={(e) => setForm({ ...form, coach_prior_academy: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Preferred Academy</label>
                <input
                  style={inputStyle}
                  value={form.academy_preference}
                  onChange={(e) => setForm({ ...form, academy_preference: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Sporting Achievements</label>
                <input
                  style={inputStyle}
                  value={form.previous_achievements}
                  onChange={(e) => setForm({ ...form, previous_achievements: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Professional References</label>
                <input
                  style={inputStyle}
                  value={form.coach_references}
                  onChange={(e) => setForm({ ...form, coach_references: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Coaching Certifications (Text)</label>
                <input
                  style={inputStyle}
                  value={form.coach_certifications}
                  onChange={(e) => setForm({ ...form, coach_certifications: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Upload Supporting Documents / Certificates</label>
                <input
                  type="file"
                  style={inputStyle}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploadingCert(true);
                    try {
                      const up = await uploadCoachCertificate(f);
                      setUploadedCerts((prev) => [...prev, up]);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Upload failed.");
                    } finally {
                      setUploadingCert(false);
                    }
                  }}
                />
                {uploadingCert && <small>Uploading...</small>}
                {uploadedCerts.length > 0 && (
                  <small>{uploadedCerts.length} file(s) uploaded</small>
                )}
              </div>
            </div>

            <h3 style={{ margin: "4px 0 0" }}>Safety &amp; Credentials</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle}>Emergency Contact Name *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.emergency_contact_name}
                  onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Emergency Contact Number *</label>
                <input
                  required
                  style={inputStyle}
                  value={form.emergency_contact_phone}
                  onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Create Portal Password (min 8 chars) *</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  style={inputStyle}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: "grid", gap: 8, fontSize: "0.9rem" }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={form.fitness_declared}
                  onChange={(e) => setForm({ ...form, fitness_declared: e.target.checked })}
                />
                <span>I confirm physical fitness for on-track coaching *</span>
              </label>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={form.coach_background_consent}
                  onChange={(e) =>
                    setForm({ ...form, coach_background_consent: e.target.checked })
                  }
                />
                <span>I consent to background and safeguarding verification *</span>
              </label>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={form.code_of_conduct_accepted}
                  onChange={(e) =>
                    setForm({ ...form, code_of_conduct_accepted: e.target.checked })
                  }
                />
                <span>I accept the IRSSPL Coach Code of Conduct *</span>
              </label>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={form.terms_accepted}
                  onChange={(e) => setForm({ ...form, terms_accepted: e.target.checked })}
                />
                <span>I accept the IRSSPL Terms &amp; Conditions *</span>
              </label>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={form.privacy_accepted}
                  onChange={(e) => setForm({ ...form, privacy_accepted: e.target.checked })}
                />
                <span>I accept the IRSSPL Privacy Policy *</span>
              </label>
            </div>

            <button type="submit" disabled={submitting} style={primaryBtnStyle}>
              {submitting ? "Creating Coach Account..." : "Complete Registration & Open Dashboard"}
            </button>
          </form>
        )}
      </div>
    </PublicRouteShell>
  );
}
