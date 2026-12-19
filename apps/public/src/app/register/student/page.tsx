"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  MAHARASHTRA_CITIES,
  checkGoogleRegistration,
  getAadhaarStatus,
  getPortalUrl,
  submitStudentRegistration,
  uploadProfilePhoto,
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

export default function StudentRegistrationPage() {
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
    gender: "Female",
    blood_group: "O+",
    mobile: "",
    address: "",
    city: "",
    district: "",
    state: "",
    pin_code: "",
    skate_type: "INLINE" as "QUAD" | "INLINE",
    skill_level: "BEGINNER",
    previous_experience: "",
    academy_preference: "",
    previous_achievements: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    medical_notes: "",
    allergies: "",
    fitness_declared: false,
    media_consent: false,
    terms_accepted: false,
    privacy_accepted: false,
    guardian_name: "",
    guardian_email: "",
    guardian_relationship: "Parent",
    guardian_consent_verified: false,
    password: "",
  });

  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedPhotoFile | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const age = useMemo(() => computeAge(form.dob), [form.dob]);
  const isMinor = age !== null && age < 18;

  async function handleGoogleVerified(identity: GoogleVerifiedIdentity) {
    setError(null);
    setExistingRedirect(null);
    try {
      const check = await checkGoogleRegistration({
        id_token: identity.idToken,
        google_subject: identity.googleSubject,
        email: identity.email,
        role_code: "STUDENT",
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
    if (isMinor) {
      setError(
        "Athletes under 18 cannot register independently. Please use Parent / Guardian Registration first, then add your child."
      );
      return;
    }
    if (!form.terms_accepted || !form.privacy_accepted) {
      setError("Please accept the Terms & Conditions and Privacy Policy.");
      return;
    }
    if (form.password.trim().length < 8) {
      setError("Please create a secure password (at least 8 characters).");
      return;
    }
    setSubmitting(true);
    try {
      const response = await submitStudentRegistration({
        ...form,
        password: form.password.trim(),
        google_id_token: googleAuth?.idToken,
        google_subject: googleAuth?.googleSubject,
        issue_instant_credentials: true,
        identity_verification_status: identityStatus,
        photo_id: uploadedPhoto?.photo_id,
        medical_notes: form.medical_notes.trim() || undefined,
        allergies: form.allergies.trim() || undefined,
        previous_experience: form.previous_experience.trim() || undefined,
        previous_achievements: form.previous_achievements.trim() || undefined,
        academy_preference: form.academy_preference.trim() || undefined,
        guardian_name: isMinor ? form.guardian_name : undefined,
        guardian_email: isMinor ? form.guardian_email : undefined,
        guardian_relationship: isMinor ? form.guardian_relationship : undefined,
      });
      if (response.access_token && typeof window !== "undefined") {
        window.localStorage.setItem("irsspl_token_student", response.access_token);
        window.location.href = `${getPortalUrl("student")}#auth_token=${encodeURIComponent(
          response.access_token
        )}`;
        return;
      }
      router.push("/student");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit student registration.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="IRSSPL Onboarding · Student Athlete"
      title="Student Registration"
      subtitle="Step 1: Google OAuth · Step 2: Aadhaar Verification · Step 3: Athlete Profile"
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
            3. Student Profile &amp; Dashboard
          </span>
        </div>

        {error && (
          <div style={{ padding: 12, borderRadius: 12, background: "#FDE8E8", color: "#9B1C1C" }}>
            {error}
          </div>
        )}

        {step === 1 && (
          <div style={{ ...cardStyle, display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, color: "#5F1D00" }}>Step 1 — Continue with Google (18+ Students)</h2>
            <p style={{ margin: 0, color: "#785747" }}>
              Independent Student registration is for athletes aged 18+. For athletes under 18, a{" "}
              <Link href="/register/parent" style={{ color: "var(--link)", fontWeight: 700 }}>
                Parent / Guardian must register independently
              </Link>{" "}
              first and then add their child(ren).
            </p>
            <GoogleSignInControl
              mode="verify"
              roleCode="STUDENT"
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
              Google authentication verifies your email only and is not treated as Aadhaar or legal
              identity verification. Aadhaar eKYC integration is pending authorized setup.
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

            <h3 style={{ margin: "4px 0 0" }}>Personal Information</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle} htmlFor="student-full-name">Full Name *</label>
                <input id="student-full-name"
                  required
                  style={inputStyle}
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-date-of-birth-age-null-age-age-yrs">
                  Date of Birth * {age !== null ? `(Age: ${age} yrs)` : ""}
                </label>
                <input id="student-date-of-birth-age-null-age-age-yrs"
                  required
                  type="date"
                  style={inputStyle}
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-gender">Gender *</label>
                <select id="student-gender"
                  style={inputStyle}
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-blood-group">Blood Group *</label>
                <select id="student-blood-group"
                  style={inputStyle}
                  value={form.blood_group}
                  onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                >
                  {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-profile-photograph">Profile Photograph</label>
                <input id="student-profile-photograph"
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
            </div>

            <h3 style={{ margin: "4px 0 0" }}>Contact Information</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle} htmlFor="student-mobile-number">Mobile Number *</label>
                <input id="student-mobile-number"
                  required
                  style={inputStyle}
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-residential-address">Residential Address *</label>
                <input id="student-residential-address"
                  required
                  style={inputStyle}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-city-maharashtra">City (Maharashtra) *</label>
                <select id="student-city-maharashtra"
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
                <label style={labelStyle} htmlFor="student-district">District *</label>
                <input id="student-district"
                  required
                  style={inputStyle}
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-state">State *</label>
                <input id="student-state"
                  required
                  style={inputStyle}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-pin-code">PIN Code *</label>
                <input id="student-pin-code"
                  required
                  style={inputStyle}
                  value={form.pin_code}
                  onChange={(e) => setForm({ ...form, pin_code: e.target.value })}
                />
              </div>
            </div>

            <h3 style={{ margin: "4px 0 0" }}>Skating Information</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle} htmlFor="student-skate-type">Skate Type *</label>
                <select id="student-skate-type"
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
                <label style={labelStyle} htmlFor="student-skill-level">Skill Level *</label>
                <select id="student-skill-level"
                  style={inputStyle}
                  value={form.skill_level}
                  onChange={(e) => setForm({ ...form, skill_level: e.target.value })}
                >
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                </select>
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-previous-skating-experience">Previous Skating Experience</label>
                <input id="student-previous-skating-experience"
                  style={inputStyle}
                  value={form.previous_experience}
                  onChange={(e) => setForm({ ...form, previous_experience: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-preferred-academy">Preferred Academy</label>
                <input id="student-preferred-academy"
                  placeholder="e.g. Pune Balewadi Rink"
                  style={inputStyle}
                  value={form.academy_preference}
                  onChange={(e) => setForm({ ...form, academy_preference: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-previous-achievements-optional">Previous Achievements (Optional)</label>
                <input id="student-previous-achievements-optional"
                  style={inputStyle}
                  value={form.previous_achievements}
                  onChange={(e) => setForm({ ...form, previous_achievements: e.target.value })}
                />
              </div>
            </div>

            <h3 style={{ margin: "4px 0 0" }}>Guardian &amp; Safety Information</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle} htmlFor="student-emergency-contact-name">Emergency Contact Name *</label>
                <input id="student-emergency-contact-name"
                  required
                  style={inputStyle}
                  value={form.emergency_contact_name}
                  onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-emergency-contact-number">Emergency Contact Number *</label>
                <input id="student-emergency-contact-number"
                  required
                  style={inputStyle}
                  value={form.emergency_contact_phone}
                  onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-medical-conditions">Medical Conditions</label>
                <input id="student-medical-conditions"
                  style={inputStyle}
                  value={form.medical_notes}
                  onChange={(e) => setForm({ ...form, medical_notes: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="student-allergies">Allergies</label>
                <input id="student-allergies"
                  style={inputStyle}
                  value={form.allergies}
                  onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                />
              </div>
              {isMinor && (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: 14,
                    borderRadius: 12,
                    background: "#FCE8DD",
                    border: "1px solid #E66B35",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <span style={{ fontSize: "0.88rem", color: "#5F1D00", fontWeight: 600 }}>
                    Applicant is under 18. A Parent / Guardian must register independently first and
                    then add their child.
                  </span>
                  <Link
                    href="/register/parent"
                    style={{
                      ...primaryBtnStyle,
                      textDecoration: "none",
                      display: "inline-block",
                    }}
                  >
                    Go to Parent Registration →
                  </Link>
                </div>
              )}
              <div>
                <label style={labelStyle} htmlFor="student-create-portal-password-min-8-chars">Create Portal Password (min 8 chars) *</label>
                <input id="student-create-portal-password-min-8-chars"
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
                <span>I confirm the athlete is medically fit for roller speed skating *</span>
              </label>
              {isMinor && (
                <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input
                    type="checkbox"
                    checked={form.guardian_consent_verified}
                    onChange={(e) =>
                      setForm({ ...form, guardian_consent_verified: e.target.checked })
                    }
                  />
                  <span>Parent / Guardian consents to minor registration *</span>
                </label>
              )}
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
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={form.media_consent}
                  onChange={(e) => setForm({ ...form, media_consent: e.target.checked })}
                />
                <span>Optional photography &amp; event media consent</span>
              </label>
            </div>

            <button type="submit" disabled={submitting || isMinor} style={primaryBtnStyle}>
              {submitting ? "Creating Student Account..." : "Complete Registration & Open Dashboard"}
            </button>
          </form>
        )}
      </div>
    </PublicRouteShell>
  );
}
