"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fetchRegistrationStatus, type RegistrationStatusResponse } from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../../components/PublicRouteShell";

function RegistrationStatusInner() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("application_id") || "";
  const [applicationId, setApplicationId] = useState(initialId);
  const [result, setResult] = useState<RegistrationStatusResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async (id: string) => {
    const clean = id.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    try {
      const data = await fetchRegistrationStatus(clean);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Could not find registration application.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (initialId) {
      void loadStatus(initialId);
    }
  }, [initialId, loadStatus]);

  return (
    <PublicRouteShell
      eyebrow="Application Tracker"
      title="Registration Verification Status"
      subtitle="Enter your Registration Application ID to track Admin verification, duplicate checks, and onboarding history."
    >
      <div style={{ ...cardStyle, maxWidth: 680, margin: "0 auto", display: "grid", gap: 16 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadStatus(applicationId);
          }}
          style={{ display: "grid", gap: 12 }}
        >
          <div>
            <label style={labelStyle} htmlFor="reg-app-id">
              Application ID (UUID) *
            </label>
            <input
              id="reg-app-id"
              required
              placeholder="Paste your application ID from registration confirmation"
              style={inputStyle}
              value={applicationId}
              onChange={(e) => setApplicationId(e.target.value)}
            />
          </div>
          <button type="submit" disabled={busy} style={primaryBtnStyle}>
            {busy ? "Checking Status..." : "Check Application Status"}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            style={{
              background: "#FDECEC",
              color: "#7A1C24",
              padding: "10px 14px",
              borderRadius: 12,
              fontSize: "0.88rem",
              fontWeight: 600,
            }}
          >
            {error}
          </div>
        )}

        {result && (
          <div
            style={{
              background: "#FAF6F0",
              borderRadius: 14,
              padding: 18,
              border: "1px solid rgba(74, 20, 34, 0.14)",
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>{result.full_name}</div>
                <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                  Type: <strong>{result.application_type}</strong> · Submitted{" "}
                  {new Date(result.created_at).toLocaleDateString()}
                </div>
              </div>
              <span
                style={{
                  padding: "6px 12px",
                  borderRadius: 999,
                  background:
                    result.status === "APPROVED"
                      ? "#E7F4EC"
                      : result.status === "REJECTED"
                      ? "#FDECEC"
                      : "#EFE6D8",
                  color:
                    result.status === "APPROVED"
                      ? "#22543D"
                      : result.status === "REJECTED"
                      ? "#7A1C24"
                      : "#5C1E2E",
                  fontWeight: 800,
                  fontSize: "0.82rem",
                  height: "fit-content",
                }}
              >
                {result.status}
              </span>
            </div>

            {result.duplicate_flag && (
              <div
                style={{
                  background: "#FFF4E5",
                  color: "#7A4B00",
                  padding: "8px 12px",
                  borderRadius: 10,
                  fontSize: "0.82rem",
                  fontWeight: 600,
                }}
              >
                Duplicate record flag raised: Registration Admin review is in progress.
              </div>
            )}

            <div style={{ display: "grid", gap: 8 }}>
              <strong style={{ fontSize: "0.86rem" }}>Verification Timeline</strong>
              {result.history.map((item, idx) => (
                <div
                  key={`${item.created_at}-${idx}`}
                  style={{
                    background: "#FFFFFF",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1px solid rgba(74, 20, 34, 0.1)",
                    fontSize: "0.84rem",
                  }}
                >
                  <strong>
                    {item.from_status ? `${item.from_status} → ` : ""}
                    {item.to_status}
                  </strong>{" "}
                  <span style={{ color: "#6B2D3D" }}>
                    ({new Date(item.created_at).toLocaleString()})
                  </span>
                  {item.note && <div style={{ marginTop: 4 }}>{item.note}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ fontSize: "0.84rem", color: "#6B2D3D", textAlign: "center" }}>
          <Link href="/login" style={{ color: "#5C1E2E", fontWeight: 700 }}>
            Member Login
          </Link>{" "}
          ·{" "}
          <Link href="/register/student" style={{ color: "#5C1E2E", fontWeight: 700 }}>
            Student Registration
          </Link>{" "}
          ·{" "}
          <Link href="/register/coach" style={{ color: "#5C1E2E", fontWeight: 700 }}>
            Coach Registration
          </Link>
        </div>
      </div>
    </PublicRouteShell>
  );
}

export default function RegistrationStatusPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32 }}>Loading application tracker...</div>}>
      <RegistrationStatusInner />
    </Suspense>
  );
}
