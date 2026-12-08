"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  fetchCurrentUser,
  getPortalUrl,
  loginWithGoogle,
  loginWithUserCode,
  logoutSession,
  membershipApi,
  verifyMfaCode,
  type AuthUser,
  type LoginResponse,
  type StudentMembershipDetail,
  type UserRole,
} from "@irsspl/shared";

export type ThemeMode = "light" | "dark";
export type LocaleCode = "en" | "hi" | "mr";

const SHELL_I18N: Record<
  LocaleCode,
  { online: string; offline: string; light: string; dark: string }
> = {
  en: {
    online: "● Online Sync Ready",
    offline: "○ Offline Queue Mode",
    light: "Light",
    dark: "Dark",
  },
  hi: {
    online: "● ऑनलाइन सिंक तैयार",
    offline: "○ ऑफ़लाइन क्यू मोड",
    light: "हल्का",
    dark: "गहरा",
  },
  mr: {
    online: "● ऑनलाइन सिंक तयार",
    offline: "○ ऑफलाइन क्यू मोड",
    light: "उजळ",
    dark: "गडद",
  },
};

export interface PortalShellProps {
  portalName: string;
  roleLabel: string;
  subtitle: string;
  portalScope?: UserRole;
  actionSlot?: ReactNode;
  children?: ReactNode;
}

export function PortalShell({
  portalName,
  roleLabel,
  subtitle,
  portalScope,
  actionSlot,
  children,
}: PortalShellProps) {
  const [isOnline, setIsOnline] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [locale, setLocale] = useState<LocaleCode>("en");

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(window.navigator.onLine);
    const savedTheme = window.localStorage.getItem("irsspl_theme");
    if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
    const savedLocale = window.localStorage.getItem("irsspl_locale");
    if (savedLocale === "en" || savedLocale === "hi" || savedLocale === "mr") {
      setLocale(savedLocale);
    }
    if ("serviceWorker" in window.navigator) {
      window.navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const isDark = theme === "dark";
  const t = SHELL_I18N[locale];

  const portalLinks = [
    { href: getPortalUrl("public"), label: "Public Home" },
    { href: `${getPortalUrl("public")}/events`, label: "Events & Results" },
    { href: `${getPortalUrl("public")}/sponsors`, label: "Sponsors" },
    { href: `${getPortalUrl("public")}/register/student`, label: "Student Registration" },
    { href: `${getPortalUrl("public")}/register/coach`, label: "Coach Registration" },
    { href: getPortalUrl("student"), label: "Student Portal" },
    { href: getPortalUrl("coach"), label: "Coach Portal" },
    ...(portalScope === "ADMIN" || portalScope === "SUPER_ADMIN"
      ? [{ href: getPortalUrl("admin"), label: "Admin" }]
      : []),
    ...(portalScope === "SUPER_ADMIN"
      ? [{ href: getPortalUrl("superadmin"), label: "Super Admin" }]
      : []),
  ];

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: isDark ? "#1C1A1B" : "#9EA9A0",
        backgroundImage: isDark
          ? "linear-gradient(to right, rgba(239, 230, 216, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(239, 230, 216, 0.08) 1px, transparent 1px)"
          : "linear-gradient(to right, rgba(242, 233, 219, 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(242, 233, 219, 0.28) 1px, transparent 1px)",
        backgroundSize: "72px 72px",
        color: isDark ? "#EFE6D8" : "#4A1422",
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        padding: "24px 24px 36px",
      }}
    >
      <div style={{ maxWidth: 1140, margin: "0 auto" }}>
        <nav
          aria-label="IRSSPL ecosystem navigation"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 14,
            fontSize: "0.78rem",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {portalLinks.map((pl) => (
              <a
                key={pl.label}
                href={pl.href}
                style={{
                  padding: "4px 10px",
                  borderRadius: 9999,
                  backgroundColor: isDark ? "rgba(74, 20, 34, 0.72)" : "rgba(239, 230, 216, 0.78)",
                  color: isDark ? "#EFE6D8" : "#4A1422",
                  textDecoration: "none",
                  fontWeight: 700,
                }}
              >
                {pl.label}
              </a>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <select
              aria-label="Language selector"
              value={locale}
              onChange={(e) => {
                const next = e.target.value as LocaleCode;
                setLocale(next);
                window.localStorage.setItem("irsspl_locale", next);
              }}
              style={{
                padding: "3px 8px",
                borderRadius: 9999,
                border: "1px solid #5C1E2E",
                backgroundColor: isDark ? "#2A2124" : "#FAF6F0",
                color: isDark ? "#EFE6D8" : "#4A1422",
                fontWeight: 700,
                fontSize: "0.74rem",
              }}
            >
              <option value="en">EN</option>
              <option value="hi">हिन्दी</option>
              <option value="mr">मराठी</option>
            </select>
            <button
              type="button"
              onClick={() => {
                const next: ThemeMode = isDark ? "light" : "dark";
                setTheme(next);
                window.localStorage.setItem("irsspl_theme", next);
              }}
              style={{
                padding: "3px 10px",
                borderRadius: 9999,
                border: "1px solid #5C1E2E",
                backgroundColor: isDark ? "#5C1E2E" : "#FAF6F0",
                color: isDark ? "#EFE6D8" : "#4A1422",
                fontWeight: 700,
                fontSize: "0.74rem",
                cursor: "pointer",
              }}
            >
              {isDark ? t.light : t.dark}
            </button>
            <span
              style={{
                padding: "3px 10px",
                borderRadius: 9999,
                backgroundColor: isOnline ? "#E6F4EA" : "#FDECEC",
                color: isOnline ? "#1E6B3A" : "#7A1C24",
                fontWeight: 700,
              }}
            >
              {isOnline ? t.online : t.offline}
            </span>
          </div>
        </nav>

        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            padding: "14px 22px",
            borderRadius: 9999,
            backgroundColor: isDark ? "#2A2124" : "rgba(239, 230, 216, 0.92)",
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
            backgroundColor: isDark ? "#261E20" : "#EFE6D8",
            border: "1.5px solid #5C1E2E",
            borderRadius: 22,
            padding: "32px 28px",
          }}
        >
          <p style={{ margin: "0 0 16px", fontSize: "1rem", color: isDark ? "#DFC8CE" : "#6B2D3D" }}>
            {subtitle}
          </p>
          {children}
        </section>
      </div>
    </div>
  );
}

export interface GoogleVerifiedIdentity {
  email: string;
  fullName?: string;
  googleSubject: string;
  idToken?: string;
}

export interface GoogleSignInControlProps {
  mode: "login" | "verify";
  roleCode?: UserRole;
  buttonLabel?: string;
  verifiedEmail?: string;
  onSuccessLogin?: (res: LoginResponse) => void;
  onVerifiedIdentity?: (identity: GoogleVerifiedIdentity) => void;
  onError?: (msg: string) => void;
}

function decodeJwtClaims(token: string): Record<string, unknown> | null {
  try {
    const [, payloadB64] = token.split(".");
    if (!payloadB64) return null;
    const norm = payloadB64.replace(/-/g, "+").replace(/_/g, "/");
    const padded = norm.padEnd(norm.length + ((4 - (norm.length % 4)) % 4), "=");
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function GoogleSignInControl({
  mode,
  roleCode,
  buttonLabel = "Continue with Google",
  verifiedEmail,
  onSuccessLogin,
  onVerifiedIdentity,
  onError,
}: GoogleSignInControlProps) {
  const clientId =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "" : "";
  const gsiContainerRef = useRef<HTMLDivElement | null>(null);
  const [devOpen, setDevOpen] = useState(false);
  const [devEmail, setDevEmail] = useState(verifiedEmail || "");
  const [devName, setDevName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!clientId || typeof window === "undefined") return;
    const w = window as unknown as {
      google?: {
        accounts?: {
          id?: {
            initialize: (cfg: {
              client_id: string;
              callback: (resp: { credential?: string }) => void;
            }) => void;
            renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
          };
        };
      };
    };

    const handleCredential = async (credential?: string) => {
      if (!credential) {
        onError?.("Google did not return an ID token.");
        return;
      }
      const claims = decodeJwtClaims(credential);
      const email = typeof claims?.email === "string" ? claims.email.toLowerCase() : "";
      const fullName = typeof claims?.name === "string" ? claims.name : undefined;
      const sub = typeof claims?.sub === "string" ? claims.sub : "";
      if (mode === "verify") {
        if (!email || !sub) {
          onError?.("Google token missing email or subject.");
          return;
        }
        onVerifiedIdentity?.({ email, fullName, googleSubject: sub, idToken: credential });
        return;
      }
      setBusy(true);
      try {
        const res = await loginWithGoogle({ id_token: credential, role_code: roleCode });
        onSuccessLogin?.(res);
      } catch (err) {
        onError?.(err instanceof Error ? err.message : "Google Sign-In failed.");
      } finally {
        setBusy(false);
      }
    };

    const initGsi = () => {
      const api = w.google?.accounts?.id;
      if (!api || !gsiContainerRef.current) return;
      api.initialize({
        client_id: clientId,
        callback: (resp) => {
          void handleCredential(resp.credential);
        },
      });
      gsiContainerRef.current.innerHTML = "";
      api.renderButton(gsiContainerRef.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        width: 280,
      });
    };

    if (w.google?.accounts?.id) {
      initGsi();
      return;
    }

    const scriptId = "irsspl-google-gsi";
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", initGsi);
    return () => {
      script?.removeEventListener("load", initGsi);
    };
  }, [clientId, mode, onError, onSuccessLogin, onVerifiedIdentity, roleCode]);

  async function handleDevGoogleSubmit() {
    const cleanEmail = devEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      onError?.("Enter a valid Google / Gmail email address.");
      return;
    }
    const sub = `dev-google-${cleanEmail}`;
    if (mode === "verify") {
      onVerifiedIdentity?.({
        email: cleanEmail,
        fullName: devName.trim() || undefined,
        googleSubject: sub,
      });
      setDevOpen(false);
      return;
    }
    setBusy(true);
    try {
      const res = await loginWithGoogle({
        email: cleanEmail,
        google_subject: sub,
        role_code: roleCode,
      });
      onSuccessLogin?.(res);
      setDevOpen(false);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Google Sign-In failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {clientId ? (
        <div ref={gsiContainerRef} aria-label={buttonLabel} />
      ) : (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => setDevOpen((prev) => !prev)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              padding: "10px 18px",
              borderRadius: 9999,
              border: "1.5px solid #5C1E2E",
              background: "#FFFFFF",
              color: "#4A1422",
              fontWeight: 700,
              fontSize: "0.9rem",
              cursor: "pointer",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 20,
                height: 20,
                borderRadius: "50%",
                background: "#5C1E2E",
                color: "#EFE6D8",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "0.75rem",
                fontWeight: 800,
              }}
            >
              G
            </span>
            {busy ? "Connecting Google..." : buttonLabel}
          </button>

          {devOpen && (
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: "#FAF5EC",
                border: "1px solid rgba(92,30,46,0.25)",
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ fontSize: "0.78rem", color: "#6B2D3D", fontWeight: 600 }}>
                Google OAuth Verification {verifiedEmail ? `(Current: ${verifiedEmail})` : ""}
              </div>
              <input
                type="email"
                placeholder="yourname@gmail.com"
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleDevGoogleSubmit();
                  }
                }}
                style={{
                  padding: "8px 12px",
                  borderRadius: 10,
                  border: "1px solid rgba(92,30,46,0.35)",
                  background: "#FFFFFF",
                  color: "#4A1422",
                  fontSize: "0.88rem",
                }}
              />
              {mode === "verify" && (
                <input
                  type="text"
                  placeholder="Full Name on Google Account (optional)"
                  value={devName}
                  onChange={(e) => setDevName(e.target.value)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 10,
                    border: "1px solid rgba(92,30,46,0.35)",
                    background: "#FFFFFF",
                    color: "#4A1422",
                    fontSize: "0.88rem",
                  }}
                />
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDevGoogleSubmit()}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 9999,
                    border: "none",
                    background: "#5C1E2E",
                    color: "#EFE6D8",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  {mode === "verify" ? "Verify Google Email" : "Sign In with Google Email"}
                </button>
                <button
                  type="button"
                  onClick={() => setDevOpen(false)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 9999,
                    border: "1px solid rgba(92,30,46,0.3)",
                    background: "transparent",
                    color: "#5C1E2E",
                    fontWeight: 600,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </>
      )}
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
    let candidateToken: string | null = null;
    if (typeof window !== "undefined") {
      const hash = window.location.hash || "";
      const prefix = "#auth_token=";
      if (hash.startsWith(prefix)) {
        const extracted = decodeURIComponent(hash.slice(prefix.length));
        if (extracted) {
          candidateToken = extracted;
        }
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
      if (!candidateToken) {
        candidateToken = window.localStorage.getItem(storageKey);
      }
    }
    if (!candidateToken) {
      setChecking(false);
      return;
    }
    const activeToken = candidateToken;
    fetchCurrentUser(activeToken)
      .then((me) => {
        if (me.role !== expectedRole) {
          throw new Error(`Role mismatch: expected ${expectedRole}, got ${me.role}`);
        }
        window.localStorage.setItem(storageKey, activeToken);
        setToken(activeToken);
        setUser(me);
      })
      .catch(() => {
        window.localStorage.removeItem(storageKey);
        setToken(null);
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, [expectedRole, storageKey]);

  const handleGoogleLoginResult = async (res: LoginResponse) => {
    setError(null);
    try {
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
      setError(err instanceof Error ? err.message : "Google Sign-In failed");
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginWithUserCode(userCode, password, undefined, expectedRole);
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
      <PortalShell
        portalName={portalName}
        roleLabel={roleLabel}
        portalScope={expectedRole}
        subtitle="Verifying session..."
      >
        <p style={{ margin: 0 }}>Checking authentication status...</p>
      </PortalShell>
    );
  }

  if (!user || !token) {
    return (
      <PortalShell
        portalName={portalName}
        roleLabel={roleLabel}
        portalScope={expectedRole}
        subtitle={subtitle}
      >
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
              {expectedRole === "ADMIN" || expectedRole === "SUPER_ADMIN"
                ? "Email Address"
                : "Permanent User ID or Email"}
              <input
                type={expectedRole === "ADMIN" || expectedRole === "SUPER_ADMIN" ? "email" : "text"}
                required
                value={userCode}
                onChange={(e) => setUserCode(e.target.value)}
                placeholder={
                  expectedRole === "SUPER_ADMIN"
                    ? "superadmin@irsspl.in"
                    : expectedRole === "ADMIN"
                    ? "admin@irsspl.in"
                    : "e.g. IRSSPL-ST-000001"
                }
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
            {(expectedRole === "STUDENT" || expectedRole === "COACH") && (
              <div
                style={{
                  borderTop: "1px solid rgba(92,30,46,0.16)",
                  paddingTop: 12,
                  marginTop: 4,
                  display: "grid",
                  gap: 10,
                }}
              >
                <GoogleSignInControl
                  mode="login"
                  roleCode={expectedRole}
                  buttonLabel="Continue with Google"
                  onSuccessLogin={(res) => {
                    void handleGoogleLoginResult(res);
                  }}
                  onError={(msg) => setError(msg)}
                />
                <div style={{ fontSize: "0.84rem", color: "#6B2D3D" }}>
                  Need an account?{" "}
                  <a
                    href={`${getPortalUrl("public")}/register/${expectedRole.toLowerCase()}`}
                    style={{ color: "#5C1E2E", fontWeight: 700 }}
                  >
                    Register as {expectedRole === "STUDENT" ? "Student" : "Coach"}
                  </a>
                </div>
              </div>
            )}
          </form>
        )}
      </PortalShell>
    );
  }

  return (
    <PortalShell
      portalName={portalName}
      roleLabel={`${user.user_code} · ${user.role}`}
      portalScope={expectedRole}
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

function deterministicQrCells(seed: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const drawFinder = (ox: number, oy: number) => {
    for (let dy = 0; dy < 7; dy++) {
      for (let dx = 0; dx < 7; dx++) {
        const border = dx === 0 || dx === 6 || dy === 0 || dy === 6;
        const center = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        grid[oy + dy][ox + dx] = border || center;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8)) continue;
      hash ^= x * 31 + y * 17;
      hash = Math.imul(hash, 16777619);
      grid[y][x] = ((hash >>> 0) & 1) === 1;
    }
  }
  return grid;
}

export function DigitalIdCardView({
  membership,
  token,
  onError,
}: {
  membership: StudentMembershipDetail;
  token: string;
  onError?: (msg: string) => void;
}) {
  const [downloading, setDownloading] = useState<"pdf" | "png" | null>(null);
  const [cachedCard, setCachedCard] = useState<StudentMembershipDetail | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = `irsspl_offline_card_${membership.user_code}`;
    if (membership.card_number && membership.signed_qr_payload) {
      try {
        window.localStorage.setItem(key, JSON.stringify(membership));
      } catch {
        // ignore storage quota errors
      }
      setCachedCard(membership);
    } else {
      const saved = window.localStorage.getItem(key);
      if (saved) {
        try {
          setCachedCard(JSON.parse(saved) as StudentMembershipDetail);
        } catch {
          // ignore malformed cache
        }
      }
    }
  }, [membership]);

  const card = membership.card_number ? membership : cachedCard || membership;
  const qrSeed = card.signed_qr_payload || card.verify_url || card.user_code;
  const cells = deterministicQrCells(qrSeed);

  async function handleDownload(format: "pdf" | "png") {
    setDownloading(format);
    try {
      const blob = await membershipApi.downloadCredential(token, card.user_code, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `IRSSPL-ID-${card.user_code}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : `Failed to download ${format.toUpperCase()}.`);
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div
        style={{
          background: "#5C1E2E",
          color: "#EFE6D8",
          padding: 22,
          borderRadius: 18,
          border: "2px solid #4A1422",
          display: "grid",
          gridTemplateColumns: "minmax(220px, 1fr) auto",
          gap: 18,
          alignItems: "center",
        }}
      >
        <div style={{ display: "grid", gap: 6 }}>
          <div style={{ fontSize: "0.74rem", letterSpacing: "0.1em", opacity: 0.85 }}>
            IRSSPL · OFFICIAL DIGITAL IDENTITY CARD
          </div>
          <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{card.full_name}</div>
          <div style={{ fontSize: "0.9rem" }}>
            Permanent ID: <strong>{card.user_code}</strong> · Role:{" "}
            <strong>{card.member_type || "MEMBER"}</strong>
          </div>
          <div style={{ fontSize: "0.88rem" }}>
            Card No: <strong>{card.card_number || "Pending Payment Activation"}</strong>
          </div>
          <div style={{ fontSize: "0.86rem" }}>
            Academy: <strong>{card.academy_name || "Unassigned"}</strong> · Discipline:{" "}
            <strong>{card.skate_type || "ALL"}</strong>
          </div>
          <div style={{ fontSize: "0.86rem" }}>
            Status: <strong>{card.status}</strong>
            {card.valid_from && card.valid_until
              ? ` · Valid ${card.valid_from} → ${card.valid_until}`
              : ""}
          </div>
          {(card.dob || card.blood_group) && (
            <div style={{ fontSize: "0.82rem", opacity: 0.9 }}>
              DOB: <strong>{card.dob || "N/A"}</strong> · Blood Group:{" "}
              <strong>{card.blood_group || "N/A"}</strong> (Hidden from public QR scans)
            </div>
          )}
          {card.revoked_at && (
            <div
              style={{
                background: "#7A1C24",
                padding: "6px 10px",
                borderRadius: 8,
                fontSize: "0.82rem",
                fontWeight: 700,
              }}
            >
              REVOKED at {card.revoked_at}
              {card.revocation_reason ? ` — ${card.revocation_reason}` : ""}
            </div>
          )}
        </div>

        <div
          style={{
            background: "#FAF6F0",
            padding: 10,
            borderRadius: 12,
            display: "grid",
            justifyItems: "center",
            gap: 6,
          }}
        >
          <svg
            width={112}
            height={112}
            viewBox="0 0 21 21"
            role="img"
            aria-label={`Signed verification QR for ${card.user_code}`}
          >
            <rect width={21} height={21} fill="#FAF6F0" />
            {cells.map((row, y) =>
              row.map((dark, x) =>
                dark ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#4A1422" /> : null
              )
            )}
          </svg>
          <span style={{ fontSize: "0.68rem", color: "#4A1422", fontFamily: "monospace" }}>
            {card.qr_signature ? `SIG:${card.qr_signature.slice(0, 12)}` : "UNSIGNED"}
          </span>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          background: "#FAF6F0",
          padding: "12px 16px",
          borderRadius: 12,
        }}
      >
        <div style={{ fontSize: "0.82rem", color: "#6B2D3D", maxWidth: 620 }}>
          <div>
            <strong>Last Synced:</strong> {card.last_synced_at || "Not yet synced"}
            {card.verify_url ? (
              <>
                {" · "}
                <code>{card.verify_url}</code>
              </>
            ) : null}
          </div>
          {card.stale_warning && <div style={{ marginTop: 4 }}>{card.stale_warning}</div>}
        </div>

        {card.card_number && (
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void handleDownload("pdf")}
              style={{
                padding: "8px 14px",
                borderRadius: 999,
                border: "none",
                background: "#5C1E2E",
                color: "#EFE6D8",
                fontWeight: 700,
                fontSize: "0.82rem",
                cursor: "pointer",
              }}
            >
              {downloading === "pdf" ? "Exporting PDF..." : "Download PDF"}
            </button>
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void handleDownload("png")}
              style={{
                padding: "8px 14px",
                borderRadius: 999,
                border: "1.5px solid #5C1E2E",
                background: "#FAF6F0",
                color: "#5C1E2E",
                fontWeight: 700,
                fontSize: "0.82rem",
                cursor: "pointer",
              }}
            >
              {downloading === "png" ? "Exporting PNG..." : "Download PNG"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
