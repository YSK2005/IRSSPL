"use client";

import Link from "next/link";
import { useState } from "react";
import {
  getPortalUrl,
  loginWithUserCode,
  verifyMfaCode,
  type UserRole,
} from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

function roleToPortalUrl(role: UserRole): string {
  switch (role) {
    case "STUDENT":
      return getPortalUrl("student");
    case "COACH":
      return getPortalUrl("coach");
    case "ADMIN":
      return getPortalUrl("admin");
    case "SUPER_ADMIN":
      return getPortalUrl("superadmin");
    default:
      return "/";
  }
}

export default function PublicLoginPage() {
  const [userCode, setUserCode] = useState("");
  const [password, setPassword] = useState("");
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [verifiedRole, setVerifiedRole] = useState<UserRole | null>(null);
  const [verifiedCode, setVerifiedCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginWithUserCode(userCode, password);
      if (res.mfa_required) {
        setPendingToken(res.access_token);
      } else {
        setVerifiedRole(res.role);
        setVerifiedCode(res.user_code);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await verifyMfaCode(pendingToken, mfaCode);
      setPendingToken(null);
      setVerifiedRole(res.role);
      setVerifiedCode(res.user_code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="FR-IAM · Permanent User ID Sign-In"
      title="IRSSPL Portal Login"
      subtitle="Sign in with your permanent IRSSPL User ID (e.g. IRSSPL-ST-000001 or IRSSPL-CO-000001) and password, or launch your role portal directly."
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
          gap: 20,
        }}
      >
        <div style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: "1.2rem" }}>Verify Credentials</h2>
          {error && (
            <div
              role="alert"
              style={{
                background: "#FDECEC",
                color: "#7A1C24",
                padding: "10px 12px",
                borderRadius: 10,
                marginBottom: 14,
                fontSize: "0.88rem",
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          {verifiedRole ? (
            <div>
              <p style={{ color: "#22543D", fontWeight: 700 }}>
                Verified {verifiedCode} ({verifiedRole})
              </p>
              <a
                href={roleToPortalUrl(verifiedRole)}
                style={{ ...primaryBtnStyle, display: "inline-block", textDecoration: "none" }}
              >
                Open {verifiedRole} Portal →
              </a>
            </div>
          ) : pendingToken ? (
            <form onSubmit={handleMfa} style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={labelStyle} htmlFor="login-mfa">
                  TOTP Authenticator Code
                </label>
                <input
                  id="login-mfa"
                  required
                  style={inputStyle}
                  placeholder="6-digit code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                />
              </div>
              <button type="submit" disabled={loading} style={primaryBtnStyle}>
                {loading ? "Verifying..." : "Verify MFA"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={labelStyle} htmlFor="login-user-code">
                  Permanent User ID
                </label>
                <input
                  id="login-user-code"
                  required
                  style={inputStyle}
                  placeholder="IRSSPL-ST-000001"
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value)}
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="login-password">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  style={inputStyle}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <button type="submit" disabled={loading} style={primaryBtnStyle}>
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>
          )}
        </div>

        <div style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: "1.2rem" }}>Direct Portal Access</h2>
          <p style={{ color: "#6B2D3D", fontSize: "0.92rem", lineHeight: 1.55 }}>
            Each IRSSPL role operates in its dedicated portal with role-based session gates.
          </p>
          <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
            <a
              href={getPortalUrl("student")}
              style={{ ...primaryBtnStyle, textDecoration: "none", textAlign: "center" }}
            >
              Student & Parent Portal
            </a>
            <a
              href={getPortalUrl("coach")}
              style={{ ...primaryBtnStyle, textDecoration: "none", textAlign: "center" }}
            >
              Coach Portal
            </a>
            <a
              href={getPortalUrl("admin")}
              style={{ ...primaryBtnStyle, textDecoration: "none", textAlign: "center" }}
            >
              Central Admin Portal
            </a>
            <a
              href={getPortalUrl("superadmin")}
              style={{ ...primaryBtnStyle, textDecoration: "none", textAlign: "center" }}
            >
              Super Admin Portal
            </a>
          </div>
          <p style={{ marginTop: 18, fontSize: "0.86rem", color: "#6B2D3D" }}>
            New to IRSSPL?{" "}
            <Link href="/register/student" style={{ color: "#5C1E2E", fontWeight: 700 }}>
              Register as Student
            </Link>{" "}
            or{" "}
            <Link href="/register/coach" style={{ color: "#5C1E2E", fontWeight: 700 }}>
              Register as Coach
            </Link>
            .
          </p>
        </div>
      </div>
    </PublicRouteShell>
  );
}
