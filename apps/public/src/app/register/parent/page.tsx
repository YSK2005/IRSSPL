"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  checkGoogleRegistration,
  getAadhaarStatus,
  getPortalUrl,
  submitParentRegistration,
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

export default function ParentRegistrationPage() {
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
    mobile: "",
    address: "",
    city: "",
    district: "",
    state: "",
    pin_code: "",
    terms_accepted: false,
    privacy_accepted: false,
    password: "",
  });

  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedPhotoFile | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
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
    if (age !== null && age < 18) {
      setError("Parent / Guardian must be at least 18 years old.");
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
      const response = await submitParentRegistration({
        ...form,
        password: form.password.trim(),
        google_id_token: googleAuth?.idToken,
        google_subject: googleAuth?.googleSubject,
        identity_verification_status: identityStatus,
        photo_id: uploadedPhoto?.photo_id,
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
      setError(err instanceof Error ? err.message : "Failed to register Parent/Guardian.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="IRSSPL Onboarding · Parent / Guardian (For Under-18 Athletes)"
      title="Parent / Guardian Registration"
      subtitle="Register independently as a Parent/Guardian, then add your under-18 child(ren) from your dashboard."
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
            3. Parent Profile &amp; Add Children (&lt; 18)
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
              Register as a Parent/Guardian for athletes under 18. Are you 18 or older registering
              for yourself?{" "}
              <Link href="/register/student" style={{ color: "var(--link)", fontWeight: 700 }}>
                Use 18+ Student Registration
              </Link>
              .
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
              Google authentication is not legal identity verification. Aadhaar integration is
              pending authorized setup.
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
                style={{ ...primaryBtnStyle, background: "#5F1D00", color: "#FFFFFF" }}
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

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle} htmlFor="parent-parent-guardian-full-name">Parent / Guardian Full Name *</label>
                <input id="parent-parent-guardian-full-name"
                  required
                  style={inputStyle}
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="parent-date-of-birth-18-required-age-null">
                  Date of Birth (18+ required) * {age !== null ? `(Age: ${age} yrs)` : ""}
                </label>
                <input id="parent-date-of-birth-18-required-age-null"
                  required
                  type="date"
                  style={inputStyle}
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="parent-gender">Gender *</label>
                <select id="parent-gender"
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
                <label style={labelStyle} htmlFor="parent-mobile-number">Mobile Number *</label>
                <input id="parent-mobile-number"
                  required
                  style={inputStyle}
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="parent-profile-photograph">Profile Photograph</label>
                <input id="parent-profile-photograph"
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
                <label style={labelStyle} htmlFor="parent-residential-address">Residential Address *</label>
                <input id="parent-residential-address"
                  required
                  style={inputStyle}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="parent-city">City *</label>
                <input id="parent-city"
                  required
                  style={inputStyle}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="parent-district">District *</label>
                <input id="parent-district"
                  required
                  style={inputStyle}
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="parent-state">State *</label>
                <input id="parent-state"
                  required
                  style={inputStyle}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="parent-pin-code">PIN Code *</label>
                <input id="parent-pin-code"
                  required
                  style={inputStyle}
                  value={form.pin_code}
                  onChange={(e) => setForm({ ...form, pin_code: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="parent-create-portal-password-min-8-chars">Create Portal Password (min 8 chars) *</label>
                <input id="parent-create-portal-password-min-8-chars"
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
              {submitting
                ? "Creating Parent Account..."
                : "Complete Parent Registration & Add Children"}
            </button>
          </form>
        )}
      </div>
    </PublicRouteShell>
  );
}
