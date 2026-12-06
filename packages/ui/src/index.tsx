"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  fetchCurrentUser,
  loginWithUserCode,
  logoutSession,
  verifyMfaCode,
  type AuthUser,
  type UserRole,
} from "@irsspl/shared";

export interface PortalShellProps {
  portalName: string;
  roleLabel: string;
  subtitle: string;
  actionSlot?: ReactNode;
  children?: ReactNode;
}

export function PortalShell({
  portalName,
  roleLabel,
  subtitle,
  actionSlot,
  children,
}: PortalShellProps) {
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#9EA9A0",
        backgroundImage:
          "linear-gradient(to right, rgba(242, 233, 219, 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(242, 233, 219, 0.28) 1px, transparent 1px)",
        backgroundSize: "72px 72px",
        color: "#4A1422",
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        padding: "32px 24px",
      }}
    >
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            padding: "14px 22px",
            borderRadius: 9999,
            backgroundColor: "rgba(239, 230, 216, 0.92)",
            border: "1.5px solid #5C1E2E",
            marginBottom: 32,
          }}
        >
          <strong style={{ fontSize: "1rem", letterSpacing: "-0.02em" }}>
            {portalName}
          </strong>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                fontFamily: "monospace",
                fontSize: "0.78rem",
                fontWeight: 700,
                padding: "4px 12px",
                borderRadius: 9999,
                backgroundColor: "#5C1E2E",
                color: "#EFE6D8",
              }}
            >
              {roleLabel}
            </span>
            {actionSlot}
          </div>
        </header>

        <section
          style={{
            backgroundColor: "#EFE6D8",
            border: "1.5px solid #5C1E2E",
            borderRadius: 22,
            padding: "32px 28px",
          }}
        >
          <p style={{ margin: "0 0 16px", fontSize: "1rem", color: "#6B2D3D" }}>
            {subtitle}
          </p>
          {children}
        </section>
      </div>
    </div>
  );
}

export interface ProtectedPortalGateProps {
  portalName: string;
  roleLabel: string;
  expectedRole: UserRole;
  subtitle: string;
  children: (user: AuthUser, token: string) => ReactNode;
}

export function ProtectedPortalGate({
  portalName,
  roleLabel,
  expectedRole,
  subtitle,
  children,
}: ProtectedPortalGateProps) {
  const storageKey = `irsspl_token_${expectedRole.toLowerCase()}`;
  const [token, setToken] = useState<string | null>(null);
  const [pendingMfaToken, setPendingMfaToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [userCode, setUserCode] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");

  useEffect(() => {
    const saved =
      typeof window !== "undefined" ? window.localStorage.getItem(storageKey) : null;
    if (!saved) {
      setChecking(false);
      return;
    }
    fetchCurrentUser(saved)
      .then((me) => {
        if (me.role !== expectedRole) {
          throw new Error(`Role mismatch: expected ${expectedRole}, got ${me.role}`);
        }
        setToken(saved);
        setUser(me);
      })
      .catch(() => {
        window.localStorage.removeItem(storageKey);
        setToken(null);
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, [expectedRole, storageKey]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginWithUserCode(userCode, password);
      if (res.role !== expectedRole) {
        throw new Error(`This portal requires ${expectedRole} credentials.`);
      }
      if (res.mfa_required) {
        setPendingMfaToken(res.access_token);
        return;
      }
      const me = await fetchCurrentUser(res.access_token);
      window.localStorage.setItem(storageKey, res.access_token);
      setToken(res.access_token);
      setUser(me);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfa = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingMfaToken) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await verifyMfaCode(pendingMfaToken, mfaCode);
      const me = await fetchCurrentUser(res.access_token);
      window.localStorage.setItem(storageKey, res.access_token);
      setToken(res.access_token);
      setUser(me);
      setPendingMfaToken(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await logoutSession(token).catch(() => {});
    }
    window.localStorage.removeItem(storageKey);
    setToken(null);
    setUser(null);
    setPendingMfaToken(null);
  };

  if (checking) {
    return (
      <PortalShell portalName={portalName} roleLabel={roleLabel} subtitle="Verifying session...">
        <p style={{ margin: 0 }}>Checking authentication status...</p>
      </PortalShell>
    );
  }

  if (!user || !token) {
    return (
      <PortalShell portalName={portalName} roleLabel={roleLabel} subtitle={subtitle}>
        {error && (
          <div
            role="alert"
            style={{
              padding: "10px 14px",
              borderRadius: 12,
              backgroundColor: "#5C1E2E",
              color: "#EFE6D8",
              marginBottom: 16,
              fontSize: "0.9rem",
            }}
          >
            {error}
          </div>
        )}

        {pendingMfaToken ? (
          <form onSubmit={handleMfa} style={{ display: "grid", gap: 14, maxWidth: 380 }}>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              Authenticator Code (MFA Required)
              <input
                type="text"
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="6-digit TOTP code"
                style={{
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "1.5px solid #5C1E2E",
                  background: "#FAF5EC",
                  color: "#4A1422",
                }}
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "10px 18px",
                borderRadius: 9999,
                border: "none",
                background: "#5C1E2E",
                color: "#EFE6D8",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {submitting ? "Verifying..." : "Verify MFA"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} style={{ display: "grid", gap: 14, maxWidth: 380 }}>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              Permanent User ID
              <input
                type="text"
                required
                value={userCode}
                onChange={(e) => setUserCode(e.target.value)}
                placeholder="e.g. IRSSPL-ST-000001"
                style={{
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "1.5px solid #5C1E2E",
                  background: "#FAF5EC",
                  color: "#4A1422",
                }}
              />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              Password
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                style={{
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "1.5px solid #5C1E2E",
                  background: "#FAF5EC",
                  color: "#4A1422",
                }}
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "10px 18px",
                borderRadius: 9999,
                border: "none",
                background: "#5C1E2E",
                color: "#EFE6D8",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        )}
      </PortalShell>
    );
  }

  return (
    <PortalShell
      portalName={portalName}
      roleLabel={`${user.user_code} · ${user.role}`}
      subtitle={subtitle}
      actionSlot={
        <button
          type="button"
          onClick={handleLogout}
          style={{
            padding: "5px 12px",
            borderRadius: 9999,
            border: "1.5px solid #5C1E2E",
            background: "transparent",
            color: "#5C1E2E",
            fontWeight: 700,
            fontSize: "0.78rem",
            cursor: "pointer",
          }}
        >
          Sign out
        </button>
      }
    >
      {children(user, token)}
    </PortalShell>
  );
}
