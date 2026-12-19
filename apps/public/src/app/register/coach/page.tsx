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
            background: "#FCF8F5",
            fontSize: "0.84rem",
            fontWeight: 700,
          }}
        >
          <span style={{ color: step === 1 ? "var(--link)" : "#5F1D00" }}>1. Google OAuth</span>
          <span>→</span>
          <span style={{ color: step === 2 ? "var(--link)" : "#5F1D00" }}>
            2. Aadhaar Verification
          </span>
          <span>→</span>
          <span style={{ color: step === 3 ? "var(--link)" : "#5F1D00" }}>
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
            <h2 style={{ margin: 0, color: "#5F1D00" }}>Step 1 — Continue with Google</h2>
            <p style={{ margin: 0, color: "#785747" }}>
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
              <div style={{ padding: 12, borderRadius: 12, background: "#FCE8DD", color: "#5F1D00" }}>
                {existingRedirect}{" "}
                <Link href="/login" style={{ color: "var(--link)", fontWeight: 700 }}>
                  Go to Login
                </Link>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div style={{ ...cardStyle, display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, color: "#5F1D00" }}>Step 2 — Aadhaar Verification</h2>
            <p style={{ margin: 0, color: "#785747" }}>
              Google authentication is not legal identity verification. Aadhaar verification
              integration is pending authorized setup.
            </p>
            {aadhaarNotice && (
              <div style={{ padding: 12, borderRadius: 12, background: "#FCE8DD", color: "#5F1D00" }}>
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
                  background: "#5F1D00",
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
            <div style={{ fontSize: "0.85rem", color: "#785747" }}>
              Google Email: <strong>{form.google_email}</strong> · Identity Status:{" "}
              <strong>{identityStatus}</strong>
            </div>

            <h3 style={{ margin: "4px 0 0" }}>Personal &amp; Contact Information</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle} htmlFor="coach-full-name">Full Name *</label>
                <input id="coach-full-name"
                  required
                  style={inputStyle}
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-date-of-birth-age-null-age-age-yrs">
                  Date of Birth * {age !== null ? `(Age: ${age} yrs)` : ""}
                </label>
                <input id="coach-date-of-birth-age-null-age-age-yrs"
                  required
                  type="date"
                  style={inputStyle}
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-gender">Gender *</label>
                <select id="coach-gender"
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
                <label style={labelStyle} htmlFor="coach-blood-group">Blood Group *</label>
                <select id="coach-blood-group"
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
                <label style={labelStyle} htmlFor="coach-mobile-number">Mobile Number *</label>
                <input id="coach-mobile-number"
                  required
                  style={inputStyle}
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-profile-photograph">Profile Photograph</label>
                <input id="coach-profile-photograph"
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
                <label style={labelStyle} htmlFor="coach-residential-address">Residential Address *</label>
                <input id="coach-residential-address"
                  required
                  style={inputStyle}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-city-maharashtra">City (Maharashtra) *</label>
                <select id="coach-city-maharashtra"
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
                <label style={labelStyle} htmlFor="coach-district">District *</label>
                <input id="coach-district"
                  required
                  style={inputStyle}
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-state">State *</label>
                <input id="coach-state"
                  required
                  style={inputStyle}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-pin-code">PIN Code *</label>
                <input id="coach-pin-code"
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
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle} htmlFor="coach-coaching-experience-years">Coaching Experience (Years) *</label>
                <input id="coach-coaching-experience-years"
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
                <label style={labelStyle} htmlFor="coach-educational-qualifications">Educational Qualifications</label>
                <input id="coach-educational-qualifications"
                  style={inputStyle}
                  value={form.coach_education}
                  onChange={(e) => setForm({ ...form, coach_education: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-specialization">Specialization *</label>
                <input id="coach-specialization"
                  required
                  style={inputStyle}
                  value={form.coach_specialty}
                  onChange={(e) => setForm({ ...form, coach_specialty: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-skate-type">Skate Type *</label>
                <select id="coach-skate-type"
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
                <label style={labelStyle} htmlFor="coach-previous-academy">Previous Academy</label>
                <input id="coach-previous-academy"
                  style={inputStyle}
                  value={form.coach_prior_academy}
                  onChange={(e) => setForm({ ...form, coach_prior_academy: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-preferred-academy">Preferred Academy</label>
                <input id="coach-preferred-academy"
                  style={inputStyle}
                  value={form.academy_preference}
                  onChange={(e) => setForm({ ...form, academy_preference: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-sporting-achievements">Sporting Achievements</label>
                <input id="coach-sporting-achievements"
                  style={inputStyle}
                  value={form.previous_achievements}
                  onChange={(e) => setForm({ ...form, previous_achievements: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-professional-references">Professional References</label>
                <input id="coach-professional-references"
                  style={inputStyle}
                  value={form.coach_references}
                  onChange={(e) => setForm({ ...form, coach_references: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-coaching-certifications-text">Coaching Certifications (Text)</label>
                <input id="coach-coaching-certifications-text"
                  style={inputStyle}
                  value={form.coach_certifications}
                  onChange={(e) => setForm({ ...form, coach_certifications: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-upload-supporting-documents-certif">Upload Supporting Documents / Certificates</label>
                <input id="coach-upload-supporting-documents-certif"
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
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle} htmlFor="coach-emergency-contact-name">Emergency Contact Name *</label>
                <input id="coach-emergency-contact-name"
                  required
                  style={inputStyle}
                  value={form.emergency_contact_name}
                  onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-emergency-contact-number">Emergency Contact Number *</label>
                <input id="coach-emergency-contact-number"
                  required
                  style={inputStyle}
                  value={form.emergency_contact_phone}
                  onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="coach-create-portal-password-min-8-chars">Create Portal Password (min 8 chars) *</label>
                <input id="coach-create-portal-password-min-8-chars"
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
