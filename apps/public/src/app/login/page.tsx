"use client";

import Link from "next/link";
import { useState } from "react";
import {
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
    case "ADMIN":
      base = getPortalUrl("admin");
      break;
    case "SUPER_ADMIN":
      base = getPortalUrl("superadmin");
      break;
    default:
      base = "/";
  }
  if (accessToken && base !== "/") {
    return `${base}#auth_token=${encodeURIComponent(accessToken)}`;
  }
  return base;
}

const pillInputWrapStyle: React.CSSProperties = {
  position: "relative",
  display: "flex",
  alignItems: "center",
  width: "100%",
};

const pillInputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "15px 48px 15px 48px",
  borderRadius: 9999,
  border: "1px solid #DDDCD5",
  background: "#F3F0E8",
  color: "#303B3B",
  fontSize: "1.06rem",
  outline: "none",
};

const pillBtnStyle: React.CSSProperties = {
  width: "100%",
  padding: "15px 22px",
  borderRadius: 9999,
  border: "none",
  background: "#F4510B",
  color: "#FFFFFF",
  fontWeight: 700,
  fontSize: "1.08rem",
  cursor: "pointer",
};

export default function PublicLoginPage() {
  const [userCode, setUserCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function completeLoginRedirect(role: UserRole, accessToken: string) {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`irsspl_token_${role.toLowerCase()}`, accessToken);
      window.location.href = roleToPortalUrl(role, accessToken);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginWithUserCode(userCode, password);
      if (res.mfa_required) {
        setPendingToken(res.access_token);
      } else {
        completeLoginRedirect(res.role, res.access_token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid credentials.");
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
      completeLoginRedirect(res.role, res.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        position: "relative",
        minHeight: "100vh",
        overflow: "hidden",
        background:
          "radial-gradient(circle at 8% 8%, rgba(244, 81, 11, 0.16) 0%, transparent 38%), linear-gradient(145deg, #2B3737 0%, #172324 100%)",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
        alignItems: "center",
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      {/* Subtle full-screen curved track decorative arcs */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
      >
        <circle cx="80" cy="40" r="280" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1.5" />
        <path
          d="M 280 900 Q 540 520 960 410"
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="1.5"
        />
        <circle cx="1360" cy="840" r="170" fill="none" stroke="rgba(244, 81, 11, 0.25)" strokeWidth="1.5" />
        <circle cx="1360" cy="840" r="220" fill="none" stroke="rgba(244, 81, 11, 0.14)" strokeWidth="1.5" />
      </svg>

      <Link
        href="/"
        style={{
          position: "absolute",
          top: 22,
          left: 26,
          zIndex: 2,
          fontSize: "0.86rem",
          fontWeight: 700,
          color: "#F3F0E8",
          textDecoration: "none",
          opacity: 0.88,
        }}
      >
        &larr; Back to Home
      </Link>

      {/* Left Side: IRSSPL Brand Logo */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "56px 32px 24px",
        }}
      >
        <IrssplBrandLogo width={450} variant="dark" />
      </div>

      {/* Right Side: Centered White Sign-In Card */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "32px 24px 48px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 500,
            backgroundColor: "#FFFFFF",
            borderRadius: 24,
            padding: "50px 40px",
            boxShadow: "0 24px 60px rgba(0, 0, 0, 0.35)",
            color: "#303B3B",
          }}
        >
          <h1
            style={{
              margin: "0 0 32px",
              fontSize: "2.25rem",
              fontWeight: 800,
              textAlign: "center",
              color: "#303B3B",
            }}
          >
            Sign In
          </h1>

          {error && (
            <div
              role="alert"
              style={{
                background: "#fef2f2",
                color: "#B73700",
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

          {pendingToken ? (
            <form onSubmit={handleMfa} style={{ display: "grid", gap: 14 }}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="6-digit MFA code"
                style={{ ...pillInputStyle, padding: "12px 18px" }}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
              />
              <button type="submit" disabled={loading} style={pillBtnStyle}>
                {loading ? "Verifying..." : "Verify MFA"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} style={{ display: "grid", gap: 18 }}>
              <div style={pillInputWrapStyle}>
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#526060"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ position: "absolute", left: 16, pointerEvents: "none" }}
                >
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
                <input
                  type="text"
                  required
                  aria-label="User ID or Email"
                  placeholder="User ID or Email"
                  style={pillInputStyle}
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value)}
                />
              </div>

              <div style={pillInputWrapStyle}>
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#526060"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ position: "absolute", left: 16, pointerEvents: "none" }}
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  aria-label="Password"
                  placeholder="Password"
                  style={pillInputStyle}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: "absolute",
                    right: 14,
                    background: "none",
                    border: "none",
                    padding: 4,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    color: "#526060",
                  }}
                >
                  {showPassword ? (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>

              <button type="submit" disabled={loading} style={pillBtnStyle}>
                {loading ? "Signing In..." : "Login"}
              </button>

              <GoogleSignInControl
                mode="login"
                buttonLabel="Continue with Google"
                onSuccessLogin={(res) => {
                  setError(null);
                  if (res.role !== "STUDENT" && res.role !== "COACH") {
                    setError("Admins and Super Admins must sign in with User ID and password.");
                    return;
                  }
                  if (res.mfa_required) {
                    setPendingToken(res.access_token);
                  } else {
                    completeLoginRedirect(res.role, res.access_token);
                  }
                }}
                onError={(msg) => setError(msg)}
              />

              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 16,
                  paddingTop: 12,
                  fontSize: "0.96rem",
                }}
              >
                <Link
                  href="/register"
                  style={{ color: "#F4510B", fontWeight: 700, textDecoration: "none" }}
                >
                  Create Account
                </Link>
                <span style={{ color: "#E5E7EB" }}>|</span>
                <Link
                  href="/recover"
                  style={{ color: "#F4510B", fontWeight: 700, textDecoration: "none" }}
                >
                  Forgot Password
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
