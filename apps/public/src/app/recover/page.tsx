"use client";

import Link from "next/link";
import { useState } from "react";
import { accountSecurityApi } from "@irsspl/shared";
import { GoogleSignInControl, type GoogleVerifiedIdentity } from "@irsspl/ui";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function RecoverAccountPage() {
  const [userCode, setUserCode] = useState("");
  const [googleIdentity, setGoogleIdentity] = useState<GoogleVerifiedIdentity | null>(null);
  const [recoveryToken, setRecoveryToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRequestRecovery(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!googleIdentity) {
      setError("Please verify your linked Google account first.");
      return;
    }
    setBusy(true);
    try {
      const res = await accountSecurityApi.recoverAccount({
        user_code: userCode.trim(),
        id_token: googleIdentity.idToken,
        google_subject: googleIdentity.googleSubject,
        email: googleIdentity.email,
      });
      setRecoveryToken(res.recovery_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account recovery verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!recoveryToken) return;
    if (newPassword.length < 10) {
      setError("New password must be at least 10 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await accountSecurityApi.setupPassword({
        token: recoveryToken,
        password: newPassword,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password reset failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="Account Recovery"
      title="Reset Your Password via Google Identity"
      subtitle="Verify your permanent IRSSPL User ID and your registered Google identity to set a new password."
    >
      <div style={{ ...cardStyle, maxWidth: 560, margin: "0 auto", display: "grid", gap: 16 }}>
        {error && (
          <div
            role="alert"
            style={{
              background: "#fef2f2",
              color: "var(--link)",
              padding: "10px 14px",
              borderRadius: 12,
              fontSize: "0.88rem",
              fontWeight: 600,
            }}
          >
            {error}
          </div>
        )}

        {done ? (
          <div style={{ display: "grid", gap: 12 }}>
            <div
              style={{
                background: "#E7F4EC",
                color: "#22543D",
                padding: "12px 16px",
                borderRadius: 12,
                fontWeight: 700,
              }}
            >
              Password updated successfully for {userCode.trim()}.
            </div>
            <Link
              href="/login"
              style={{
                ...primaryBtnStyle,
                display: "inline-block",
                textAlign: "center",
                textDecoration: "none",
              }}
            >
              Return to Member Login →
            </Link>
          </div>
        ) : recoveryToken ? (
          <form onSubmit={handleResetPassword} style={{ display: "grid", gap: 14 }}>
            <div style={{ fontSize: "0.88rem", color: "#22543D", fontWeight: 700 }}>
              Google identity confirmed for {userCode.trim()}. Set your new password below.
            </div>
            <div>
              <label style={labelStyle} htmlFor="rec-new-pass">
                New Password (minimum 10 characters)
              </label>
              <input
                id="rec-new-pass"
                type="password"
                required
                minLength={10}
                style={inputStyle}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="rec-confirm-pass">
                Confirm New Password
              </label>
              <input
                id="rec-confirm-pass"
                type="password"
                required
                minLength={10}
                style={inputStyle}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <button type="submit" disabled={busy} style={primaryBtnStyle}>
              {busy ? "Saving Password..." : "Save New Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRequestRecovery} style={{ display: "grid", gap: 14 }}>
            <div>
              <label style={labelStyle} htmlFor="rec-user-code">
                Permanent User ID *
              </label>
              <input
                id="rec-user-code"
                required
                placeholder="e.g. IRSSPL-ST-000001 or IRSSPL-CO-000001"
                style={inputStyle}
                value={userCode}
                onChange={(e) => setUserCode(e.target.value)}
              />
            </div>

            <div style={{ display: "grid", gap: 8 }}>
              <label style={labelStyle}>Linked Google Account Verification *</label>
              <GoogleSignInControl
                mode="verify"
                verifiedEmail={googleIdentity?.email}
                buttonLabel="Verify Linked Google Email"
                onVerifiedIdentity={(id) => {
                  setError(null);
                  setGoogleIdentity(id);
                }}
                onError={(msg) => setError(msg)}
              />
              {googleIdentity && (
                <div style={{ fontSize: "0.82rem", color: "#22543D", fontWeight: 600 }}>
                  Verified: {googleIdentity.email}
                </div>
              )}
            </div>

            <button type="submit" disabled={busy || !googleIdentity} style={primaryBtnStyle}>
              {busy ? "Verifying Identity..." : "Verify & Continue"}
            </button>
          </form>
        )}

        <div style={{ fontSize: "0.84rem", color: "#785747", textAlign: "center" }}>
          <Link href="/login" style={{ color: "var(--link)", fontWeight: 700 }}>
            Back to Member Login
          </Link>{" "}
          ·{" "}
          <Link href="/register/status" style={{ color: "var(--link)", fontWeight: 700 }}>
            Check Application Status
          </Link>
        </div>
      </div>
    </PublicRouteShell>
  );
}

