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

export interface IrssplBrandLogoProps {
  width?: number | string;
}

export function IrssplBrandLogo({ width = 260 }: IrssplBrandLogoProps) {
  return (
    <svg
      style={{ width, maxWidth: "100%", height: "auto", display: "block" }}
      viewBox="0 0 420 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="IRSSPL Indian Rolling Speed Skating Premier League logo"
    >
      <path
        d="M 105 22 C 122 15, 140 20, 143 32 C 144 37, 140 42, 136 44 C 138 35, 130 27, 105 22 Z"
        fill="#521020"
      />
      <path
        d="M 88 60 C 72 78, 48 92, 22 96 C 50 96, 78 86, 98 66 Z"
        fill="#F3E2C3"
      />
      <path
        d="M 124 48 C 129 66, 148 70, 162 42 C 154 58, 138 60, 131 44 Z"
        fill="#F3E2C3"
      />
      <path
        d="M 128 38 C 110 22, 62 24, 62 44 C 62 60, 104 58, 128 98 C 120 66, 76 54, 76 44 C 76 34, 112 34, 122 44 C 116 49, 105 51, 96 49 C 110 56, 125 52, 128 38 Z"
        fill="#521020"
      />
      <circle cx="28" cy="112" r="13.5" fill="#521020" />
      <circle cx="28" cy="112" r="5" fill="#F3E2C3" />
      <circle cx="64" cy="112" r="13.5" fill="#F3E2C3" />
      <circle cx="64" cy="112" r="5" fill="#521020" />
      <circle cx="100" cy="112" r="13.5" fill="#F3E2C3" />
      <circle cx="100" cy="112" r="5" fill="#521020" />
      <circle cx="136" cy="112" r="13.5" fill="#521020" />
      <circle cx="136" cy="112" r="5" fill="#F3E2C3" />
      <line x1="28" y1="112" x2="64" y2="112" stroke="#521020" strokeWidth="3.8" strokeLinecap="round" />
      <line x1="64" y1="112" x2="100" y2="112" stroke="#F3E2C3" strokeWidth="3.8" strokeLinecap="round" />
      <line x1="100" y1="112" x2="136" y2="112" stroke="#521020" strokeWidth="3.8" strokeLinecap="round" />
      <text
        x="176"
        y="76"
        fill="#521020"
        fontFamily="'Plus Jakarta Sans', Arial, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="56"
        letterSpacing="2"
      >
        IRSSPL
      </text>
      <text
        x="176"
        y="99"
        fill="#F3E2C3"
        fontFamily="'Plus Jakarta Sans', Arial, sans-serif"
        fontWeight="700"
        fontSize="13.5"
        letterSpacing="2.3"
      >
        INDIAN ROLLING SPEED
      </text>
      <text
        x="176"
        y="116"
        fill="#F3E2C3"
        fontFamily="'Plus Jakarta Sans', Arial, sans-serif"
        fontWeight="700"
        fontSize="13.5"
        letterSpacing="2.3"
      >
        SKATING PREMIER LEAGUE
      </text>
    </svg>
  );
}

export interface SidebarNavItem {
  key: string;
  label: string;
}

export interface PortalShellProps {
  portalName: string;
  roleLabel: string;
  subtitle: string;
  userName?: string;
  portalScope?: UserRole;
  navItems?: SidebarNavItem[];
  activeNavKey?: string;
  onSelectNav?: (key: string) => void;
  actionSlot?: ReactNode;
  children?: ReactNode;
}

export function PortalShell({
  portalName,
  roleLabel,
  subtitle,
  userName,
  portalScope,
  navItems,
  activeNavKey,
  onSelectNav,
  actionSlot,
  children,
}: PortalShellProps) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in window.navigator) {
      window.navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  const portalLinks: Array<{ href: string; label: string; scope?: UserRole }> = [
    { href: getPortalUrl("public") || "/", label: "Public Home" },
    { href: `${getPortalUrl("public")}/events`, label: "Events & Results" },
    { href: `${getPortalUrl("public")}/sponsors`, label: "Sponsors" },
    { href: `${getPortalUrl("public")}/register/student`, label: "Student Registration" },
    { href: `${getPortalUrl("public")}/register/coach`, label: "Coach Registration" },
    { href: getPortalUrl("student"), label: "Student Portal", scope: "STUDENT" },
    { href: getPortalUrl("coach"), label: "Coach Portal", scope: "COACH" },
    ...(portalScope === "ADMIN" || portalScope === "SUPER_ADMIN"
      ? [{ href: getPortalUrl("admin"), label: "Admin Portal", scope: "ADMIN" as UserRole }]
      : []),
    ...(portalScope === "SUPER_ADMIN"
      ? [
          {
            href: getPortalUrl("superadmin"),
            label: "Super Admin Portal",
            scope: "SUPER_ADMIN" as UserRole,
          },
        ]
      : []),
  ];

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexWrap: "wrap",
        backgroundColor: "#FAF6F0",
        color: "#4A1422",
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      {/* Left Sidebar (matching reference dashboard layout) */}
      <aside
        aria-label="IRSSPL ecosystem navigation"
        style={{
          flex: "0 0 248px",
          width: 248,
          minHeight: "100vh",
          boxSizing: "border-box",
          backgroundColor: "#FFFFFF",
          borderRight: "1px solid rgba(74, 20, 34, 0.1)",
          padding: "22px 16px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 24,
        }}
      >
        <div style={{ display: "grid", gap: 20 }}>
          <div style={{ padding: "4px 6px" }}>
            <IrssplBrandLogo width={168} />
          </div>

          <nav style={{ display: "grid", gap: 4 }}>
            {navItems && navItems.length > 0
              ? navItems.map((item) => {
                  const isActive = item.key === activeNavKey;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onSelectNav?.(item.key)}
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: "none",
                        backgroundColor: isActive ? "#EFE6D8" : "transparent",
                        color: isActive ? "#5C1E2E" : "#6B2D3D",
                        fontSize: "0.86rem",
                        fontWeight: isActive ? 700 : 600,
                        cursor: "pointer",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })
              : portalLinks.map((pl) => {
                  const isActive = pl.scope !== undefined && pl.scope === portalScope;
                  return (
                    <a
                      key={pl.label}
                      href={pl.href}
                      style={{
                        display: "block",
                        padding: "10px 12px",
                        borderRadius: 10,
                        backgroundColor: isActive ? "#EFE6D8" : "transparent",
                        color: isActive ? "#5C1E2E" : "#6B2D3D",
                        textDecoration: "none",
                        fontSize: "0.86rem",
                        fontWeight: isActive ? 700 : 600,
                      }}
                    >
                      {pl.label}
                    </a>
                  );
                })}
          </nav>
        </div>

        {/* Pinned Bottom User Profile Card */}
        <div
          style={{
            borderTop: "1px solid rgba(74, 20, 34, 0.1)",
            paddingTop: 14,
            display: "grid",
            gap: 10,
          }}
        >
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 12,
              backgroundColor: "#FAF6F0",
              border: "1px solid rgba(74, 20, 34, 0.1)",
              display: "grid",
              gap: 3,
            }}
          >
            <div style={{ fontSize: "0.86rem", fontWeight: 700, color: "#4A1422" }}>
              {userName || portalName}
            </div>
            <div
              style={{
                fontSize: "0.74rem",
                fontFamily: "monospace",
                color: "#6B2D3D",
              }}
            >
              {roleLabel}
            </div>
          </div>
          {actionSlot}
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main
        style={{
          flex: "1 1 600px",
          minWidth: 0,
          padding: "28px 32px 48px",
          boxSizing: "border-box",
          display: "grid",
          alignContent: "start",
          gap: 20,
        }}
      >
        <section
          style={{
            backgroundColor: "#FFFFFF",
            border: "1px solid rgba(74, 20, 34, 0.1)",
            borderRadius: 18,
            padding: "24px",
            boxShadow: "0 4px 20px rgba(74, 20, 34, 0.04)",
          }}
        >
          {children}
        </section>
      </main>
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
  navItems?: SidebarNavItem[];
  defaultNavKey?: string;
  children: (
    user: AuthUser,
    token: string,
    activeNavKey: string,
    setActiveNavKey: (key: string) => void
  ) => ReactNode;
}

export function ProtectedPortalGate({
  portalName,
  roleLabel,
  expectedRole,
  subtitle,
  navItems,
  defaultNavKey,
  children,
}: ProtectedPortalGateProps) {
  const storageKey = `irsspl_token_${expectedRole.toLowerCase()}`;
  const [activeNavKey, setActiveNavKey] = useState<string>(
    defaultNavKey || navItems?.[0]?.key || ""
  );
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
            backgroundColor: "#9EA9A0",
            backgroundImage:
              "linear-gradient(to right, rgba(242, 233, 219, 0.34) 1px, transparent 1px), linear-gradient(to bottom, rgba(242, 233, 219, 0.34) 1px, transparent 1px)",
            backgroundSize: "72px 72px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "48px 32px",
            gap: 18,
          }}
        >
          <IrssplBrandLogo width={340} />
          <div
            style={{
              fontSize: "0.82rem",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#4A1422",
              textAlign: "center",
            }}
          >
            {portalName} · {roleLabel}
          </div>
        </div>

        {/* Right Half: Colored Panel with Centered White Sign-In Card */}
        <div
          style={{
            position: "relative",
            overflow: "hidden",
            backgroundColor: "#5C1E2E",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "48px 24px",
          }}
        >
          {/* Decorative subtle curved rings (matching reference layout) */}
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
            <circle cx="180" cy="180" r="110" fill="none" stroke="#EFE6D8" strokeWidth="1.5" />
            <circle cx="180" cy="180" r="145" fill="none" stroke="#EFE6D8" strokeWidth="1.5" />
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
              color: "#4A1422",
            }}
          >
            <h1 style={{ margin: "0 0 6px", fontSize: "1.55rem", fontWeight: 800 }}>
              Hello!
            </h1>
            <p style={{ margin: "0 0 22px", fontSize: "0.9rem", color: "#6B2D3D" }}>
              {subtitle}
            </p>

            {error && (
              <div
                role="alert"
                style={{
                  padding: "10px 14px",
                  borderRadius: 12,
                  backgroundColor: "#FDECEC",
                  color: "#7A1C24",
                  marginBottom: 16,
                  fontSize: "0.86rem",
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            {pendingMfaToken ? (
              <form onSubmit={handleMfa} style={{ display: "grid", gap: 14 }}>
                <input
                  type="text"
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="6-digit Authenticator Code (MFA)"
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "12px 18px",
                    borderRadius: 9999,
                    border: "1px solid rgba(74, 20, 34, 0.2)",
                    background: "#FAF6F0",
                    color: "#4A1422",
                    fontSize: "0.92rem",
                  }}
                />
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    padding: "12px 18px",
                    borderRadius: 9999,
                    border: "none",
                    background: "#5C1E2E",
                    color: "#EFE6D8",
                    fontWeight: 700,
                    fontSize: "0.94rem",
                    cursor: "pointer",
                  }}
                >
                  {submitting ? "Verifying..." : "Verify MFA"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} style={{ display: "grid", gap: 12 }}>
                <input
                  type={expectedRole === "ADMIN" || expectedRole === "SUPER_ADMIN" ? "email" : "text"}
                  required
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value)}
                  placeholder={
                    expectedRole === "SUPER_ADMIN"
                      ? "Email Address (superadmin@irsspl.in)"
                      : expectedRole === "ADMIN"
                      ? "Email Address (admin@irsspl.in)"
                      : "User ID or Email (e.g. IRSSPL-ST-000001)"
                  }
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "12px 18px",
                    borderRadius: 9999,
                    border: "1px solid rgba(74, 20, 34, 0.2)",
                    background: "#FAF6F0",
                    color: "#4A1422",
                    fontSize: "0.92rem",
                  }}
                />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "12px 18px",
                    borderRadius: 9999,
                    border: "1px solid rgba(74, 20, 34, 0.2)",
                    background: "#FAF6F0",
                    color: "#4A1422",
                    fontSize: "0.92rem",
                  }}
                />
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    padding: "12px 18px",
                    borderRadius: 9999,
                    border: "none",
                    background: "#5C1E2E",
                    color: "#EFE6D8",
                    fontWeight: 700,
                    fontSize: "0.94rem",
                    cursor: "pointer",
                    marginTop: 4,
                  }}
                >
                  {submitting ? "Signing in..." : "Login"}
                </button>
                {(expectedRole === "STUDENT" || expectedRole === "COACH") && (
                  <div
                    style={{
                      borderTop: "1px solid rgba(92,30,46,0.14)",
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
                    <div style={{ fontSize: "0.82rem", color: "#6B2D3D", textAlign: "center" }}>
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
          </div>
        </div>
      </div>
    );
  }

  return (
    <PortalShell
      portalName={portalName}
      roleLabel={`${user.user_code} · ${user.role}`}
      userName={user.full_name}
      portalScope={expectedRole}
      subtitle={subtitle}
      navItems={navItems}
      activeNavKey={activeNavKey}
      onSelectNav={setActiveNavKey}
      actionSlot={
        <button
          type="button"
          onClick={handleLogout}
          style={{
            width: "100%",
            padding: "8px 14px",
            borderRadius: 10,
            border: "1px solid rgba(92, 30, 46, 0.25)",
            background: "#FFFFFF",
            color: "#5C1E2E",
            fontWeight: 700,
            fontSize: "0.82rem",
            cursor: "pointer",
          }}
        >
          Sign out
        </button>
      }
    >
      {children(user, token, activeNavKey, setActiveNavKey)}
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
