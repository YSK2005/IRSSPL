"use client";

import Link from "next/link";
import { useState } from "react";
import {
  getPortalUrl,
  loginWithUserCode,
  verifyMfaCode,
  type UserRole,
} from "@irsspl/shared";
import { GoogleSignInControl } from "@irsspl/ui";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

function roleToPortalUrl(role: UserRole, accessToken?: string | null): string {
  let base = "/";
  switch (role) {
    case "STUDENT":
      base = getPortalUrl("student");
      break;
    case "COACH":
      base = getPortalUrl("coach");
      break;
    default:
      base = "/";
  }
  if (accessToken && base !== "/") {
    return `${base}#auth_token=${encodeURIComponent(accessToken)}`;
  }
  return base;
}

export default function PublicLoginPage() {
  const [userCode, setUserCode] = useState("");
  const [password, setPassword] = useState("");
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [verifiedRole, setVerifiedRole] = useState<UserRole | null>(null);
  const [verifiedCode, setVerifiedCode] = useState<string | null>(null);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginWithUserCode(userCode, password);
      if (res.role !== "STUDENT" && res.role !== "COACH") {
        setError("Please sign in with a Student or Coach User ID on Member Login.");
        return;
      }
      if (res.mfa_required) {
        setPendingToken(res.access_token);
      } else {
        setVerifiedRole(res.role);
        setVerifiedCode(res.user_code);
        setVerifiedToken(res.access_token);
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
      setVerifiedToken(res.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="IRSSPL · Student & Coach Sign-In"
      title="Member Login"
      subtitle="Sign in with your permanent Student or Coach User ID (e.g. IRSSPL-ST-000001 or IRSSPL-CO-000001) and password, or continue with Google."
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
                href={roleToPortalUrl(verifiedRole, verifiedToken)}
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
                {loading ? "Signing in..." : "Sign In with ID & Password"}
              </button>
              <div
                style={{
                  borderTop: "1px solid rgba(92,30,46,0.16)",
                  paddingTop: 14,
                  marginTop: 6,
                }}
              >
                <div
                  style={{
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    color: "#6B2D3D",
                    marginBottom: 8,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  Or Sign In with Google
                </div>
                <GoogleSignInControl
                  mode="login"
                  buttonLabel="Continue with Google"
                  onSuccessLogin={(res) => {
                    setError(null);
                    if (res.role !== "STUDENT" && res.role !== "COACH") {
                      setError("Please sign in with a Student or Coach Google account on Member Login.");
                      return;
                    }
                    if (res.mfa_required) {
                      setPendingToken(res.access_token);
                    } else {
                      setVerifiedRole(res.role);
                      setVerifiedCode(res.user_code);
                      setVerifiedToken(res.access_token);
                    }
                  }}
                  onError={(msg) => setError(msg)}
                />
              </div>
            </form>
          )}
        </div>

        <div style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: "1.2rem" }}>Student & Coach Portals</h2>
          <p style={{ color: "#6B2D3D", fontSize: "0.92rem", lineHeight: 1.55 }}>
            Access your Student Athlete or Coach workspace, or complete your registration to receive a Login ID, Password, and Digital ID Card.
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
          </div>
          <div
            style={{
              display: "grid",
              gap: 10,
              marginTop: 18,
              paddingTop: 16,
              borderTop: "1px solid rgba(92,30,46,0.16)",
            }}
          >
            <div style={{ fontSize: "0.86rem", fontWeight: 700, color: "#4A1422" }}>
              New to IRSSPL? Register to get your ID Card:
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link
                href="/register/student"
                style={{
                  padding: "9px 16px",
                  borderRadius: 999,
                  border: "1.5px solid #5C1E2E",
                  color: "#5C1E2E",
                  textDecoration: "none",
                  fontWeight: 700,
                  fontSize: "0.86rem",
                }}
              >
                Student Registration
              </Link>
              <Link
                href="/register/coach"
                style={{
                  padding: "9px 16px",
                  borderRadius: 999,
                  border: "1.5px solid #5C1E2E",
                  color: "#5C1E2E",
                  textDecoration: "none",
                  fontWeight: 700,
                  fontSize: "0.86rem",
                }}
              >
                Coach Registration
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PublicRouteShell>
  );
}
