"use client";

import Link from "next/link";
import { useState } from "react";
import {
  accountSecurityApi,
  getPortalUrl,
  loginWithUserCode,
  verifyMfaCode,
  type UserRole,
} from "@irsspl/shared";
import { GoogleSignInControl, IrssplBrandLogo } from "@irsspl/ui";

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

const pillInputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 18px",
  borderRadius: 9999,
  border: "1px solid #E5E7EB",
  background: "#F8F9FA",
  color: "#000000",
  fontSize: "0.92rem",
};

const pillBtnStyle: React.CSSProperties = {
  width: "100%",
  padding: "12px 18px",
  borderRadius: 9999,
  border: "none",
  background: "#C40018",
  color: "#ffffff",
  fontWeight: 700,
  fontSize: "0.94rem",
  cursor: "pointer",
};

export default function PublicLoginPage() {
  const [userCode, setUserCode] = useState("");
  const [password, setPassword] = useState("");
  const [loginMode, setLoginMode] = useState<"member" | "external_coach">("member");
  const [extCode, setExtCode] = useState("");
  const [extEmail, setExtEmail] = useState("");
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
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      {/* Left Half: Centered IRSSPL Logo on Sage Grid */}
      <div
        style={{
          position: "relative",
          backgroundColor: "#ffffff",
          backgroundImage:
            "linear-gradient(to right, #E5E7EB 1px, transparent 1px), linear-gradient(to bottom, #E5E7EB 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "48px 32px",
          gap: 18,
        }}
      >
        <Link
          href="/"
          style={{
            position: "absolute",
            top: 22,
            left: 24,
            fontSize: "0.86rem",
            fontWeight: 700,
            color: "#000000",
            textDecoration: "none",
          }}
        >
          â† Back to Home
        </Link>

        <IrssplBrandLogo width={340} />
      </div>

      {/* Right Half: Colored Panel with Centered White Sign-In Card */}
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          backgroundColor: "#121212",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "48px 24px",
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 320 320"
          style={{
            position: "absolute",
            right: -70,
            bottom: -70,
            width: 300,
            height: 300,
            pointerEvents: "none",
            opacity: 0.22,
          }}
        >
          <circle cx="180" cy="180" r="110" fill="none" stroke="#C40018" strokeWidth="1.5" />
          <circle cx="180" cy="180" r="145" fill="none" stroke="#C40018" strokeWidth="1.5" />
        </svg>

        <div
          style={{
            position: "relative",
            zIndex: 1,
            width: "100%",
            maxWidth: 400,
            backgroundColor: "#FFFFFF",
            borderRadius: 18,
            padding: "34px 30px",
            boxShadow: "0 20px 50px rgba(26, 6, 12, 0.28)",
            color: "#000000",
          }}
        >
          <h1 style={{ margin: "0 0 6px", fontSize: "1.55rem", fontWeight: 800 }}>Hello!</h1>
          <p style={{ margin: "0 0 14px", fontSize: "0.9rem", color: "#52525B" }}>
            Sign in with your IRSSPL User ID, Google account, or verified External Coach pass.
          </p>
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <button
              type="button"
              onClick={() => {
                setLoginMode("member");
                setError(null);
              }}
              style={{
                flex: 1,
                padding: "8px 10px",
                borderRadius: 9999,
                border: "1px solid #E5E7EB",
                background: loginMode === "member" ? "#C40018" : "#F8F9FA",
                color: loginMode === "member" ? "#ffffff" : "#52525B",
                fontWeight: 700,
                fontSize: "0.8rem",
                cursor: "pointer",
              }}
            >
              Student / Coach
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode("external_coach");
                setError(null);
              }}
              style={{
                flex: 1,
                padding: "8px 10px",
                borderRadius: 9999,
                border: "1px solid #E5E7EB",
                background: loginMode === "external_coach" ? "#C40018" : "#F8F9FA",
                color: loginMode === "external_coach" ? "#ffffff" : "#52525B",
                fontWeight: 700,
                fontSize: "0.8rem",
                cursor: "pointer",
              }}
            >
              External Coach Pass
            </button>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                background: "#fef2f2",
                color: "#C40018",
                padding: "10px 14px",
                borderRadius: 12,
                marginBottom: 14,
                fontSize: "0.86rem",
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          {verifiedRole ? (
            <div style={{ display: "grid", gap: 12 }}>
              <p style={{ color: "#22543D", fontWeight: 700, margin: 0 }}>
                Verified {verifiedCode} ({verifiedRole})
              </p>
              <a
                href={roleToPortalUrl(verifiedRole, verifiedToken)}
                style={{
                  ...pillBtnStyle,
                  display: "block",
                  textAlign: "center",
                  textDecoration: "none",
                  boxSizing: "border-box",
                }}
              >
                Open {verifiedRole} Portal â†’
              </a>
            </div>
          ) : pendingToken ? (
            <form onSubmit={handleMfa} style={{ display: "grid", gap: 12 }}>
              <input
                id="login-mfa"
                required
                style={pillInputStyle}
                placeholder="6-digit TOTP Authenticator Code"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
              />
              <button type="submit" disabled={loading} style={pillBtnStyle}>
                {loading ? "Verifying..." : "Verify MFA"}
              </button>
            </form>
          ) : loginMode === "external_coach" ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                setLoading(true);
                try {
                  const res = await accountSecurityApi.loginExternalCoach({
                    accreditation_code: extCode.trim(),
                    email: extEmail.trim(),
                  });
                  setVerifiedRole(res.role);
                  setVerifiedCode(res.user_code);
                  setVerifiedToken(res.access_token);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "External coach sign-in failed.");
                } finally {
                  setLoading(false);
                }
              }}
              style={{ display: "grid", gap: 12 }}
            >
              <input
                required
                style={pillInputStyle}
                placeholder="Accreditation Code (e.g. EXT-CO-XXXXXX)"
                value={extCode}
                onChange={(e) => setExtCode(e.target.value)}
              />
              <input
                type="email"
                required
                style={pillInputStyle}
                placeholder="Registered Email"
                value={extEmail}
                onChange={(e) => setExtEmail(e.target.value)}
              />
              <button type="submit" disabled={loading} style={pillBtnStyle}>
                {loading ? "Verifying Accreditation..." : "Open Restricted Coach Portal"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} style={{ display: "grid", gap: 12 }}>
              <input
                id="login-user-code"
                required
                style={pillInputStyle}
                placeholder="User ID or Email (e.g. IRSSPL-ST-000001)"
                value={userCode}
                onChange={(e) => setUserCode(e.target.value)}
              />
              <input
                id="login-password"
                type="password"
                required
                style={pillInputStyle}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="submit" disabled={loading} style={{ ...pillBtnStyle, marginTop: 4 }}>
                {loading ? "Signing in..." : "Login"}
              </button>

              <div
                style={{
                  borderTop: "1px solid #E5E7EB",
                  paddingTop: 12,
                  marginTop: 4,
                  display: "grid",
                  gap: 10,
                }}
              >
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
                <div style={{ fontSize: "0.82rem", color: "#52525B", textAlign: "center", display: "grid", gap: 4 }}>
                  <div>
                    New here?{" "}
                    <Link href="/register/student" style={{ color: "#C40018", fontWeight: 700 }}>
                      Register Student
                    </Link>{" "}
                    Â·{" "}
                    <Link href="/register/coach" style={{ color: "#C40018", fontWeight: 700 }}>
                      Register Coach
                    </Link>
                  </div>
                  <div>
                    <Link href="/recover" style={{ color: "#C40018", fontWeight: 700 }}>
                      Forgot Password?
                    </Link>{" "}
                    Â·{" "}
                    <Link href="/register/status" style={{ color: "#C40018", fontWeight: 700 }}>
                      Application Status
                    </Link>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}


