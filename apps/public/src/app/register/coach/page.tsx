"use client";

import Link from "next/link";
import { useState } from "react";
import {
  getPortalUrl,
  submitCoachRegistration,
  uploadCoachCertificate,
  uploadProfilePhoto,
  type RegistrationSubmitResponse,
  type UploadedCertificateFile,
  type UploadedPhotoFile,
} from "@irsspl/shared";
import {
  DigitalIdCardView,
  GoogleSignInControl,
  type GoogleVerifiedIdentity,
} from "@irsspl/ui";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../../components/PublicRouteShell";

export default function CoachRegistrationPage() {
  const [form, setForm] = useState({
    google_email: "",
    full_name: "",
    dob: "",
    gender: "Male",
    blood_group: "B+",
    mobile: "",
    address: "",
    pin_code: "",
    coach_experience_years: 3,
    coach_specialty: "Banked Track & Sprint Mechanics",
    coach_education: "RSFI / World Skate Level 1",
    coach_certifications: "",
    coach_background_consent: false,
    aadhaar_number: "",
    password: "",
  });

  const [googleAuth, setGoogleAuth] = useState<GoogleVerifiedIdentity | null>(null);
  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedPhotoFile | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadedCerts, setUploadedCerts] = useState<UploadedCertificateFile[]>([]);
  const [uploadingCert, setUploadingCert] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RegistrationSubmitResponse | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const digits = form.aadhaar_number.replace(/[\s-]+/g, "");
    if (!/^\d{12}$/.test(digits)) {
      setError("Please enter a valid 12-digit Aadhaar Card Number (e.g. 1234-5678-9012).");
      return;
    }
    if (form.password.trim() && form.password.trim().length < 8) {
      setError("Custom password must be at least 8 characters (or leave blank to auto-generate).");
      return;
    }
    setSubmitting(true);
    try {
      const certSummaryParts: string[] = [];
      if (form.coach_certifications.trim()) {
        certSummaryParts.push(form.coach_certifications.trim());
      }
      if (uploadedCerts.length > 0) {
        certSummaryParts.push(
          `Uploaded files: ${uploadedCerts.map((c) => `${c.file_name} (${c.file_id})`).join(", ")}`
        );
      }
      const combinedCerts = certSummaryParts.join(" | ") || undefined;

      const response = await submitCoachRegistration({
        ...form,
        coach_education: form.coach_education.trim() || undefined,
        aadhaar_number: digits,
        password: form.password.trim() || undefined,
        google_id_token: googleAuth?.idToken,
        google_subject: googleAuth?.googleSubject,
        issue_instant_credentials: true,
        photo_id: uploadedPhoto?.photo_id,
        coach_certifications: combinedCerts,
      });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit coach registration.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow=""
      title="Coach Registration"
      subtitle=""
      hideNav
    >
      {result ? (
        <div style={{ display: "grid", gap: 20 }}>
          <div style={cardStyle}>
            <h2 style={{ marginTop: 0, color: "#4A1422" }}>Coach Registration Complete</h2>
            <p style={{ color: "#6B2D3D", lineHeight: 1.6 }}>{result.message}</p>

            {result.user_code && result.issued_password && (
              <div
                style={{
                  background: "#5C1E2E",
                  color: "#EFE6D8",
                  padding: 18,
                  borderRadius: 14,
                  marginBottom: 16,
                  display: "grid",
                  gap: 10,
                }}
              >
                <div style={{ fontSize: "0.78rem", letterSpacing: "0.08em", opacity: 0.9 }}>
                  SAVE YOUR IRSSPL COACH PORTAL LOGIN CREDENTIALS
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: 12,
                  }}
                >
                  <div style={{ background: "rgba(255,255,255,0.1)", padding: 12, borderRadius: 10 }}>
                    <div style={{ fontSize: "0.76rem", opacity: 0.85 }}>Login User ID</div>
                    <div style={{ fontSize: "1.15rem", fontWeight: 800, fontFamily: "monospace" }}>
                      {result.user_code}
                    </div>
                  </div>
                  <div style={{ background: "rgba(255,255,255,0.1)", padding: 12, borderRadius: 10 }}>
                    <div style={{ fontSize: "0.76rem", opacity: 0.85 }}>Login Password</div>
                    <div style={{ fontSize: "1.15rem", fontWeight: 800, fontFamily: "monospace" }}>
                      {result.issued_password}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        void navigator.clipboard.writeText(
                          `IRSSPL Login ID: ${result.user_code}\nPassword: ${result.issued_password}`
                        );
                        setCopiedCreds(true);
                      }
                    }}
                    style={{
                      padding: "7px 14px",
                      borderRadius: 999,
                      border: "1px solid #EFE6D8",
                      background: "transparent",
                      color: "#EFE6D8",
                      fontWeight: 700,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                    }}
                  >
                    {copiedCreds ? "Copied Login ID & Password" : "Copy Login ID & Password"}
                  </button>
                  <span style={{ fontSize: "0.78rem", opacity: 0.85 }}>
                    Sign in using your User ID + Password or with your verified Google account.
                  </span>
                </div>
              </div>
            )}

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
                <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Aadhaar Verified</dt>
                <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>
                  {result.aadhaar_masked || "Not provided"}
                </dd>
              </div>
              <div>
                <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Status</dt>
                <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{result.status}</dd>
              </div>
              <div>
                <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Duplicate Review Flag</dt>
                <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>
                  {result.duplicate_flag ? "Flagged for Admin Review" : "Clear"}
                </dd>
              </div>
            </dl>
            <div style={{ display: "flex", gap: 12, marginTop: 20, flexWrap: "wrap" }}>
              {result.access_token && (
                <a
                  href={`${getPortalUrl("coach")}#auth_token=${encodeURIComponent(result.access_token)}`}
                  style={{ ...primaryBtnStyle, textDecoration: "none" }}
                >
                  Open Coach Portal →
                </a>
              )}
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
                Go to Coach Login
              </Link>
            </div>
          </div>

          {result.digital_card && result.access_token && (
            <div style={cardStyle}>
              <h3 style={{ marginTop: 0, color: "#4A1422" }}>
                Generated IRSSPL Coach Digital ID Card (PDF / PNG Download)
              </h3>
              <p style={{ color: "#6B2D3D", fontSize: "0.88rem", marginTop: 0 }}>
                Download your signed QR Coach Identity Card below.
              </p>
              <DigitalIdCardView
                membership={result.digital_card}
                token={result.access_token}
                onError={(msg) => setError(msg)}
              />
            </div>
          )}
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
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 12,
              marginBottom: 18,
              border: "1px solid rgba(92,30,46,0.18)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontWeight: 700, color: "#4A1422", fontSize: "0.95rem" }}>
                Step 1 · Verify with Google Account
              </div>
              <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                {googleAuth
                  ? `Verified Google Account: ${googleAuth.email}`
                  : "Connect your Google email so you can log in with Google anytime."}
              </div>
            </div>
            <GoogleSignInControl
              mode="verify"
              buttonLabel={googleAuth ? "Change Google Account" : "Continue with Google"}
              verifiedEmail={form.google_email}
              onVerifiedIdentity={(id) => {
                setGoogleAuth(id);
                setForm((prev) => ({
                  ...prev,
                  google_email: id.email,
                  full_name: prev.full_name || id.fullName || "",
                }));
              }}
              onError={(msg) => setError(msg)}
            />
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              flexWrap: "wrap",
              marginBottom: 18,
              padding: "14px 16px",
              borderRadius: 14,
              background: "#FAF6F0",
              border: "1px solid rgba(74, 20, 34, 0.14)",
            }}
          >
            <div
              style={{
                width: 74,
                height: 74,
                borderRadius: 14,
                overflow: "hidden",
                background: "#EFE6D8",
                border: "1px solid rgba(74, 20, 34, 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                color: "#5C1E2E",
                flexShrink: 0,
              }}
            >
              {uploadedPhoto ? (
                <img
                  src={uploadedPhoto.photo_url}
                  alt="Profile preview"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                "Photo"
              )}
            </div>
            <div style={{ flex: "1 1 220px" }}>
              <label style={labelStyle} htmlFor="coach-photo-upload">
                Profile Photo (Optional — PNG, JPG, WEBP)
              </label>
              <input
                id="coach-photo-upload"
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                disabled={uploadingPhoto}
                style={{ ...inputStyle, padding: "7px 10px" }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setError(null);
                  setUploadingPhoto(true);
                  try {
                    const res = await uploadProfilePhoto(file);
                    setUploadedPhoto(res);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Photo upload failed.");
                  } finally {
                    setUploadingPhoto(false);
                    e.target.value = "";
                  }
                }}
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 16,
            }}
          >
            <div>
              <label style={labelStyle} htmlFor="coach-name">
                Full Name *
              </label>
              <input
                id="coach-name"
                required
                style={inputStyle}
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-email">
                Google Email *
              </label>
              <input
                id="coach-email"
                type="email"
                required
                style={inputStyle}
                value={form.google_email}
                onChange={(e) => setForm({ ...form, google_email: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-dob">
                Date of Birth (18+ required) *
              </label>
              <input
                id="coach-dob"
                type="date"
                required
                style={inputStyle}
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-mobile">
                Mobile Number *
              </label>
              <input
                id="coach-mobile"
                required
                style={inputStyle}
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-aadhaar">
                Aadhaar Card Number (12 digits) *
              </label>
              <input
                id="coach-aadhaar"
                required
                inputMode="numeric"
                placeholder="1234-5678-9012"
                maxLength={16}
                style={inputStyle}
                value={form.aadhaar_number}
                onChange={(e) => setForm({ ...form, aadhaar_number: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-password">
                Portal Password (optional — auto-generated if blank)
              </label>
              <input
                id="coach-password"
                type="password"
                minLength={8}
                placeholder="Min 8 chars or leave blank"
                style={inputStyle}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-exp">
                Coaching Experience (Years) *
              </label>
              <input
                id="coach-exp"
                type="number"
                min={0}
                max={70}
                required
                style={inputStyle}
                value={form.coach_experience_years}
                onChange={(e) =>
                  setForm({ ...form, coach_experience_years: Number(e.target.value) || 0 })
                }
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-specialty">
                Specialty *
              </label>
              <input
                id="coach-specialty"
                required
                style={inputStyle}
                value={form.coach_specialty}
                onChange={(e) => setForm({ ...form, coach_specialty: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-edu">
                Coaching Education / License (Optional)
              </label>
              <input
                id="coach-edu"
                style={inputStyle}
                value={form.coach_education}
                onChange={(e) => setForm({ ...form, coach_education: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="coach-pin">
                PIN Code *
              </label>
              <input
                id="coach-pin"
                required
                style={inputStyle}
                value={form.pin_code}
                onChange={(e) => setForm({ ...form, pin_code: e.target.value })}
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle} htmlFor="coach-address">
              Residential Address *
            </label>
            <input
              id="coach-address"
              required
              style={inputStyle}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle} htmlFor="coach-certs">
              Certifications & Achievements (Optional)
            </label>
            <input
              id="coach-certs"
              style={inputStyle}
              placeholder="List achievements or notes, and/or upload certificate files below"
              value={form.coach_certifications}
              onChange={(e) => setForm({ ...form, coach_certifications: e.target.value })}
            />
            <div style={{ marginTop: 10 }}>
              <label style={labelStyle} htmlFor="coach-cert-files">
                Upload Certificates (PDF, PNG, JPG, WEBP — max 10 MB each)
              </label>
              <input
                id="coach-cert-files"
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                disabled={uploadingCert}
                style={{ ...inputStyle, padding: "8px 10px" }}
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length === 0) return;
                  setError(null);
                  setUploadingCert(true);
                  try {
                    const results = await Promise.all(files.map((f) => uploadCoachCertificate(f)));
                    setUploadedCerts((prev) => [...prev, ...results]);
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : "Failed to upload certificate."
                    );
                  } finally {
                    setUploadingCert(false);
                    e.target.value = "";
                  }
                }}
              />
              {uploadingCert && (
                <div style={{ fontSize: "0.82rem", color: "#6B2D3D", marginTop: 6 }}>
                  Uploading certificate(s)...
                </div>
              )}
              {uploadedCerts.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                  {uploadedCerts.map((cert) => (
                    <span
                      key={cert.file_id}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "5px 11px",
                        borderRadius: 999,
                        background: "#FAF6F0",
                        border: "1px solid rgba(74, 20, 34, 0.2)",
                        fontSize: "0.82rem",
                        fontWeight: 600,
                      }}
                    >
                      {cert.file_name} ({Math.max(1, Math.round(cert.size_bytes / 1024))} KB)
                      <button
                        type="button"
                        aria-label={`Remove ${cert.file_name}`}
                        onClick={() =>
                          setUploadedCerts((prev) =>
                            prev.filter((item) => item.file_id !== cert.file_id)
                          )
                        }
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#7A1C24",
                          fontWeight: 800,
                          cursor: "pointer",
                          padding: 0,
                        }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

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
              checked={form.coach_background_consent}
              onChange={(e) =>
                setForm({ ...form, coach_background_consent: e.target.checked })
              }
            />
            I consent to background and safeguarding verification before assigned batch access. *
          </label>

          <div style={{ marginTop: 24 }}>
            <button type="submit" disabled={submitting} style={primaryBtnStyle}>
              {submitting ? "Submitting..." : "Submit Coach Application"}
            </button>
          </div>
        </form>
      )}
    </PublicRouteShell>
  );
}
