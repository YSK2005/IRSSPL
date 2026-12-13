"use client";

import { useState } from "react";
import { publicContentApi, type CertificateVerifyResponse } from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function PublicCertificateVerifyPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cert, setCert] = useState<CertificateVerifyResponse | null>(null);

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCert(null);
    setLoading(true);
    try {
      const res = await publicContentApi.verifyCertificate(code.trim().toUpperCase());
      setCert(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Certificate could not be verified.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="FR-RES Â· Public Achievement Authenticity"
      title="Verify Competition Certificate"
      subtitle="Verify an IRSSPL QR certificate code to confirm medal, race placement, and active vs. revoked authenticity."
    >
      <div style={{ display: "grid", gap: 20 }}>
        <form onSubmit={handleCheck} style={{ ...cardStyle, display: "grid", gap: 12, maxWidth: 520 }}>
          <div>
            <label style={labelStyle} htmlFor="cert-code">
              Certificate Code *
            </label>
            <input
              id="cert-code"
              required
              placeholder="e.g. IRSSPL-CERT-000001"
              style={inputStyle}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <button type="submit" disabled={loading} style={primaryBtnStyle}>
            {loading ? "Verifying..." : "Verify Certificate Authenticity"}
          </button>
        </form>

        {error && (
          <div style={{ ...cardStyle, background: "#fef2f2", color: "#d92d20", fontWeight: 600 }}>
            {error}
          </div>
        )}

        {cert && (
          <div style={cardStyle}>
            <div
              style={{
                display: "inline-block",
                padding: "5px 12px",
                borderRadius: 999,
                background: cert.valid ? "#E6F4EA" : "#fef2f2",
                color: cert.valid ? "#1E6B3A" : "#d92d20",
                fontWeight: 700,
                fontSize: "0.84rem",
                marginBottom: 12,
              }}
            >
              {cert.valid ? "VALID OFFICIAL CERTIFICATE" : `STATUS: ${cert.status}`}
            </div>
            <h2 style={{ margin: "0 0 8px" }}>{cert.athlete_name}</h2>
            <div style={{ fontSize: "0.92rem", color: "#48494a", display: "grid", gap: 6 }}>
              <div>
                <strong>Certificate Code:</strong> {cert.certificate_code}
              </div>
              <div>
                <strong>Athlete ID:</strong> {cert.athlete_code}
              </div>
              <div>
                <strong>Category:</strong> {cert.category} Â· <strong>Medal:</strong> {cert.medal}
              </div>
              <div>
                <strong>Issued At:</strong> {cert.issued_at}
              </div>
              {cert.revoked_reason && (
                <div style={{ color: "#d92d20" }}>
                  <strong>Revocation Reason:</strong> {cert.revoked_reason}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </PublicRouteShell>
  );
}

