"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import QRCode from "qrcode";
import {
  accountSecurityApi,
  fetchCurrentUser,
  filesApi,
  getPortalUrl,
  loginWithGoogle,
  loginWithUserCode,
  logoutAllSessions,
  logoutSession,
  membershipApi,
  supportApi,
  verifyMfaCode,
  type ActiveSessionItem,
  type AuthUser,
  type LoginResponse,
  type StudentMembershipDetail,
  type SupportTicketItem,
  type UserRole,
} from "@irsspl/shared";

export { IRSSPL_THEME } from "./theme";
export { StudentAssignments } from "./student-assignments";
export { StudentSafety } from "./student-safety";
export { StudentTraining } from "./student-training";
export { StudentPerformance } from "./student-performance";
import "./student-ledger.css";
import "./student-privacy.css";
export { StudentCompetitions } from "./student-competitions";
export { StudentSupport, StudentSupport as MemberSupportInbox } from "./student-support";
export { StudentSecurity, StudentSecurity as MemberSecurityPanel } from "./student-security";
import { SkatePrint } from "./skate-print";
import { ArrowLeft, ArrowRight, ChevronRight, Eye, EyeOff, Home, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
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
  variant?: "light" | "dark";
}

export function IrssplBrandLogo({ width = 260, variant = "light" }: IrssplBrandLogoProps) {
  const accent = "#E66B35";
  const secondary = variant === "dark" ? "#FCF8F5" : "#5F1D00";
  const wheelCore = variant === "dark" ? "#FFFFFF" : "#FCF8F5";
  const hubDot = "#5F1D00";
  return (
    <svg
      style={{ width, maxWidth: "100%", height: "auto", display: "block" }}
      viewBox="0 0 540 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="IRSSPL Indian Roller Speed Skating Premier League logo"
    >
      <path
        d="M 102 18 C 122 10, 144 17, 148 31 C 149 38, 144 43, 139 46 C 141 35, 131 25, 102 18 Z"
        fill={accent}
      />
      <path
        d="M 134 36 C 114 18, 60 20, 60 43 C 60 61, 108 59, 134 99 C 125 66, 77 54, 77 43 C 77 32, 117 32, 127 43 C 121 49, 109 51, 99 49 C 114 57, 131 52, 134 36 Z"
        fill={accent}
      />
      <path
        d="M 88 59 C 71 78, 46 93, 20 97 C 49 97, 79 86, 100 66 Z"
        fill={secondary}
      />
      <line x1="28" y1="110" x2="136" y2="110" stroke={accent} strokeWidth="5.5" strokeLinecap="round" />
      <circle cx="28" cy="110" r="13.5" fill={accent} />
      <circle cx="28" cy="110" r="5.5" fill={wheelCore} />
      <circle cx="28" cy="110" r="2.2" fill={hubDot} />
      <circle cx="64" cy="110" r="13.5" fill={accent} />
      <circle cx="64" cy="110" r="5.5" fill={wheelCore} />
      <circle cx="64" cy="110" r="2.2" fill={hubDot} />
      <circle cx="100" cy="110" r="13.5" fill={accent} />
      <circle cx="100" cy="110" r="5.5" fill={wheelCore} />
      <circle cx="100" cy="110" r="2.2" fill={hubDot} />
      <circle cx="136" cy="110" r="13.5" fill={accent} />
      <circle cx="136" cy="110" r="5.5" fill={wheelCore} />
      <circle cx="136" cy="110" r="2.2" fill={hubDot} />
      <line x1="170" y1="26" x2="170" y2="114" stroke={secondary} strokeWidth="3.5" strokeLinecap="round" />
      <text
        x="190"
        y="72"
        fill={accent}
        fontFamily="'Manrope', 'Inter', Arial, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="60"
        letterSpacing="3"
      >
        IRSSPL
      </text>
      <text
        x="192"
        y="94"
        fill={secondary}
        fontFamily="'Inter', Arial, sans-serif"
        fontWeight="700"
        fontSize="12.2"
        letterSpacing="1.15"
      >
        INDIAN ROLLER SPEED SKATING PREMIER LEAGUE
      </text>
      <path
        d="M 190 113 C 238 103, 352 103, 514 106 C 364 111, 244 115, 190 113 Z"
        fill={accent}
      />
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

function SidebarOutlineIcon({ navKey }: { navKey: string }) {
  const k = navKey.toLowerCase();
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.85,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    style: { flexShrink: 0 },
  };
  if (k.includes("overview") || k.includes("dashboard")) {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (k.includes("profile") || k.includes("guardian") || k.includes("admin")) {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c1.8-3.6 5-5 8-5s6.2 1.4 8 5" />
      </svg>
    );
  }
  if (k.includes("member") || k.includes("id")) {
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <circle cx="9" cy="12" r="2" />
        <path d="M14 10h4M14 14h4" />
      </svg>
    );
  }
  if (k.includes("academ") || k.includes("batch") || k.includes("transfer")) {
    return (
      <svg {...common}>
        <path d="M12 3L2 8l10 5 10-5-10-5z" />
        <path d="M6 10.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5" />
      </svg>
    );
  }
  if (k.includes("safe") || k.includes("med") || k.includes("security")) {
    return (
      <svg {...common}>
        <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
      </svg>
    );
  }
  if (k.includes("league") || k.includes("team")) {
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3" />
        <circle cx="16.5" cy="9.5" r="2.5" />
        <path d="M3 19c1.2-2.8 3.5-4 6-4s4.8 1.2 6 4M15.5 15.5c2 0 3.7 1 4.5 3" />
      </svg>
    );
  }
  if (k.includes("train") || k.includes("attend") || k.includes("leave")) {
    return (
      <svg {...common}>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M8 2v4M16 2v4M3 10h18M9 15l2 2 4-4" />
      </svg>
    );
  }
  if (k.includes("analytic") || k.includes("perf") || k.includes("stopwatch")) {
    return (
      <svg {...common}>
        <path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6" />
      </svg>
    );
  }
  if (k.includes("comp") || k.includes("event") || k.includes("trial") || k.includes("byoc")) {
    return (
      <svg {...common}>
        <path d="M8 4h8v5a4 4 0 0 1-8 0V4z" />
        <path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3M12 13v5M8 20h8" />
      </svg>
    );
  }
  if (k.includes("inv") || k.includes("fin") || k.includes("fee") || k.includes("pay")) {
    return (
      <svg {...common}>
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <path d="M3 10h18M7 14h4" />
      </svg>
    );
  }
  if (k.includes("notif") || k.includes("cms") || k.includes("prv")) {
    return (
      <svg {...common}>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
        <path d="M10.3 20a2 2 0 0 0 3.4 0" />
      </svg>
    );
  }
  if (k.includes("support") || k.includes("task")) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.5 9.5a2.5 2.5 0 0 1 5 1c0 1.5-2.5 2-2.5 3.5M12 17h.01" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c0 .66.39 1.26 1 1.51.31.13.65.2.99.2H21a2 2 0 1 1 0 4h-.09c-.66 0-1.26.39-1.51 1z" />
    </svg>
  );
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in window.navigator) {
      window.navigator.serviceWorker.register("/sw.js").catch(() => { });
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

  const menu = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const active = navItems?.find(item => item.key === activeNavKey);
  function closeMenu() {
    setMobileNavOpen(false);
    menu.current?.focus();
  }
  return (
    <div className="irsspl-portal-shell" data-collapsed={sidebarCollapsed} data-portal={portalScope}
      onKeyDown={e => { if (e.key === "Escape" && mobileNavOpen) closeMenu(); }}>
      <a href="#portal-content" className="league-skip">Skip to content</a>
      <div className="irsspl-portal-mobile-header">
        <a href={getPortalUrl("public") || "/"}><IrssplBrandLogo width={136} variant="dark" /></a>
        <button type="button" ref={menu} aria-expanded={mobileNavOpen} aria-controls="portal-menu"
          onClick={() => setMobileNavOpen(v => !v)}>
          {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}{mobileNavOpen ? "Close" : "Menu"}
        </button>
      </div>
      <aside id="portal-menu" className="irsspl-portal-sidebar" data-mobile-open={mobileNavOpen} aria-label={portalName}>
        <div className="portal-brand">
          <a href={getPortalUrl("public") || "/"}><IrssplBrandLogo width={166} variant="dark" /></a>
          <button onClick={() => setSidebarCollapsed(v => !v)} type="button"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!sidebarCollapsed}>
            {sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>
        </div>
        <nav aria-label="Portal navigation">
          {navItems?.length ? navItems.map(item => (
            <button type="button" key={item.key} title={item.label}
              aria-current={item.key === activeNavKey ? "page" : undefined}
              onClick={() => {
                onSelectNav?.(item.key);
                setMobileNavOpen(false);
                main.current?.focus({ preventScroll: true });
                window.scrollTo({ top: 0, behavior: "instant" });
              }}>
              <SidebarOutlineIcon navKey={item.key} /><span>{item.label}</span>
            </button>
          )) : portalLinks.map(item => (
            <a key={item.label} href={item.href} title={item.label}
              aria-current={item.scope && item.scope === portalScope ? "page" : undefined}>
              <SidebarOutlineIcon navKey={item.label} /><span>{item.label}</span>
            </a>
          ))}
        </nav>
        <div className="portal-account">
          <div><strong>{userName || portalName}</strong><small>{roleLabel}</small></div>
          {actionSlot}
        </div>
      </aside>
      <main ref={main} id="portal-content" tabIndex={-1} aria-label={active?.label || subtitle}>
        <div className="portal-crumb"><span>{portalName.replace(/^IRSSPL /,"")}</span>
          {active && <><ChevronRight size={15}/><strong>{active.label}</strong></>}
          <a href={getPortalUrl("public") || "/"}><Home size={16}/> <span>League home</span></a>
        </div>
        <div className={activeNavKey === "overview" ? "portal-work" : "portal-work irsspl-card-clean"}>{children}</div>
      </main>
    </div>
  );
}

interface SignInProps {
  portal?: string;
  subtitle: string;
  userCode: string;
  password: string;
  code: string;
  mfa: boolean;
  busy: boolean;
  error: string | null;
  setUserCode: (value: string) => void;
  setPassword: (value: string) => void;
  setCode: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onBack: () => void;
  children?: ReactNode;
}

export function LeagueSignIn({
  portal, subtitle, userCode, password, code, mfa, busy, error,
  setUserCode, setPassword, setCode, onSubmit, onBack, children,
}: SignInProps) {
  const [show, setShow] = useState(false);
  const home = getPortalUrl("public");
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (mfa) codeRef.current?.focus(); }, [mfa]);
  return (
    <main className="league-auth">
      <div className="auth-art league-track">
        <a href={home || "/"} aria-label="IRSSPL home" className="league-brand"><IrssplBrandLogo width={184} variant="dark" /></a>
        <div className="auth-poster" aria-hidden="true">
          <div>It begins<br/>with a <em>roll.</em></div>
          <SkatePrint />
        </div>
        <span className="league-kicker">Speed · Skill · Community</span>
      </div>
      <div className="auth-content">
        <div className="auth-panel">
          <span className="league-kicker">{portal || "IRSSPL members"}</span>
          <h1>{mfa ? "Verify your sign-in" : "Sign in"}</h1>
          <p id="login-help">{mfa ? "Enter the six-digit code from your authenticator app." : subtitle}</p>
          {error && <p role="alert">{error}</p>}
          <form onSubmit={onSubmit} aria-describedby="login-help" aria-busy={busy}>
            {mfa ? (
              <label>Verification code
                <input ref={codeRef} type="text" name="code" autoComplete="one-time-code" inputMode="numeric"
                  pattern="[0-9]{6}" maxLength={6} required value={code} placeholder="000000"
                  onChange={e => setCode(e.target.value.replace(/\D/g, ""))} />
              </label>
            ) : <>
              <label>User ID or email
                <input name="username" autoComplete="username" autoCapitalize="none" required value={userCode}
                  onChange={e => setUserCode(e.target.value)} placeholder="Enter your ID or email" />
              </label>
              <div>
                <div className="auth-between">
                  <label htmlFor="irsspl-login-password">Password</label>
                  {children && <a href={home + "/recover"}>Forgot password?</a>}
                </div>
                <div className="auth-password">
                  <input id="irsspl-login-password" autoComplete="current-password" name="password" required
                    type={show ? "text" : "password"} value={password} placeholder="Enter your password"
                    onChange={e => setPassword(e.target.value)} />
                  <button type="button" aria-label={show ? "Hide password" : "Show password"}
                    aria-pressed={show} onClick={() => setShow(s => !s)}>
                    {show ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>
            </>}
            <button className="league-cta" type="submit" disabled={busy}>
              {busy ? (mfa ? "Verifying…" : "Signing in…") : (mfa ? "Verify code" : "Sign in")} <ArrowRight size={18} />
            </button>
          </form>
          {mfa ? <button className="auth-back" disabled={busy} type="button" onClick={onBack}>Back to sign in</button>
            : children && <>
              <div className="auth-divider">or</div>
              {children}
              <div className="auth-links">
                <span>New to IRSSPL? <a href={home + "/register"}>Create an account</a></span>
                <a href={home + "/register/status"}>Track application</a>
              </div>
            </>}
          <div className="auth-between auth-foot">
            <a href={home || "/"}><ArrowLeft size={15} /> Back to home</a>
            <a href={home + "/support"}>Get help</a>
          </div>
        </div>
      </div>
    </main>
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
              border: "1.5px solid #E66B35",
              background: "#FFFFFF",
              color: "#5F1D00",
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
                background: "#E66B35", color: "#000000",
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
                border: "1px solid #E7D9D0",
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ fontSize: "0.78rem", color: "#785747", fontWeight: 600 }}>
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
                  border: "1px solid #E7D9D0",
                  background: "#FFFFFF",
                  color: "#5F1D00",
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
                    border: "1px solid #E7D9D0",
                    background: "#FFFFFF",
                    color: "#5F1D00",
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
                    background: "#E66B35", color: "#000000",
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
                    border: "1px solid #E7D9D0",
                    background: "transparent",
                    color: "#5F1D00",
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
  getNavItems?: (user: AuthUser) => SidebarNavItem[];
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
  getNavItems,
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
      await logoutSession(token).catch(() => { });
    }
    window.localStorage.removeItem(storageKey);
    setToken(null);
    setUser(null);
    setPendingMfaToken(null);
  };

  if (checking) {
    return <main className="league-loading" role="status">Checking your session…</main>;
  }
  if (!user || !token) {
    return (
      <LeagueSignIn portal={portalName} subtitle={subtitle} userCode={userCode} password={password}
        code={mfaCode} mfa={Boolean(pendingMfaToken)} busy={submitting} error={error}
        setUserCode={setUserCode} setPassword={setPassword} setCode={setMfaCode}
        onSubmit={pendingMfaToken ? handleMfa : handleLogin}
        onBack={() => { setPendingMfaToken(null); setMfaCode(""); setError(null); }}>
        {(expectedRole === "STUDENT" || expectedRole === "COACH") && (
          <GoogleSignInControl mode="login" roleCode={expectedRole}
            buttonLabel="Continue with Google" onSuccessLogin={handleGoogleLoginResult} onError={setError} />
        )}
      </LeagueSignIn>
    );
  }

  const resolvedNavItems = getNavItems ? getNavItems(user) : navItems;
  const effectiveNavKey =
    resolvedNavItems && resolvedNavItems.length > 0 && !resolvedNavItems.some((n) => n.key === activeNavKey)
      ? resolvedNavItems[0].key
      : activeNavKey;

  return (
    <PortalShell
      portalName={portalName}
      roleLabel={`${user.user_code} · ${user.role}`}
      userName={user.full_name}
      portalScope={expectedRole}
      subtitle={subtitle}
      navItems={resolvedNavItems}
      activeNavKey={effectiveNavKey}
      onSelectNav={setActiveNavKey}
      actionSlot={<button type="button" onClick={handleLogout}>Sign out</button>}
    >
      {children(user, token, effectiveNavKey, setActiveNavKey)}
    </PortalShell>
  );
}

export function QrMatrixSvg({
  value,
  size = 132,
  label = "QR Code",
  bg = "#FFFFFF",
  fg = "#000000",
}: {
  value: string;
  size?: number;
  label?: string;
  bg?: string;
  fg?: string;
}) {
  const qr = QRCode.create(value || "IRSSPL", { errorCorrectionLevel: "M" });
  const moduleCount = qr.modules.size;
  const rects: ReactNode[] = [];
  for (let y = 0; y < moduleCount; y++) {
    for (let x = 0; x < moduleCount; x++) {
      if (qr.modules.get(y, x)) {
        rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fg} />);
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`-2 -2 ${moduleCount + 4} ${moduleCount + 4}`}
      role="img"
      aria-label={label}
      style={{
        display: "block",
        background: bg,
        borderRadius: 10,
        border: "1px solid #E7D9D0",
      }}
    >
      <rect x={-2} y={-2} width={moduleCount + 4} height={moduleCount + 4} fill={bg} />
      {rects}
    </svg>
  );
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
  const origin = typeof window !== "undefined" ? window.location.origin : "https://irsspl.vercel.app";
  const qrValue = card.verify_url
    ? card.verify_url.startsWith("http")
      ? card.verify_url
      : `${origin}${card.verify_url}`
    : card.signed_qr_payload || `${origin}/certificates?code=${encodeURIComponent(card.card_number || card.user_code)}`;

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
          background: "#5F1D00", color: "#FFFFFF",
          padding: 22,
          borderRadius: 18,
          border: "2px solid #000000",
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
                background: "#E66B35",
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
            background: "#FCF8F5",
            padding: 10,
            borderRadius: 12,
            display: "grid",
            justifyItems: "center",
            gap: 6,
          }}
        >
          <QrMatrixSvg
            value={qrValue}
            size={120}
            bg="#FFFFFF"
            fg="#000000"
            label={`Signed verification QR for ${card.user_code}`}
          />
          <span style={{ fontSize: "0.68rem", color: "#5F1D00", fontFamily: "monospace" }}>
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
          background: "#FCF8F5",
          padding: "12px 16px",
          borderRadius: 12,
        }}
      >
        <div style={{ fontSize: "0.82rem", color: "#785747", maxWidth: 620 }}>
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
                background: "#E66B35", color: "#000000",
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
                border: "1.5px solid #E66B35",
                background: "#FCF8F5",
                color: "#5F1D00",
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

const panelInputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 11px",
  borderRadius: 10,
  border: "1px solid #E7D9D0",
  background: "#FCF8F5",
  color: "#5F1D00",
  fontSize: "0.88rem",
  boxSizing: "border-box",
};

const panelBtnStyle: React.CSSProperties = {
  padding: "9px 15px",
  borderRadius: 999,
  border: "none",
  background: "#E66B35", color: "#000000",
  fontWeight: 700,
  fontSize: "0.84rem",
  cursor: "pointer",
};

export function PerformanceTrendChart({
  title,
  points,
  unit = "ms",
}: {
  title: string;
  points: Array<{ label: string; value: number; subtitle?: string }>;
  unit?: string;
}) {
  if (points.length === 0) {
    return (
      <div
        style={{
          padding: 16,
          borderRadius: 14,
          background: "#FCF8F5",
          border: "1px dashed #E7D9D0",
          color: "#785747",
          fontSize: "0.86rem",
        }}
      >
        {title}: Record training or lap sessions to visualize performance trends.
      </div>
    );
  }
  const maxVal = Math.max(...points.map((p) => p.value), 1);
  return (
    <div
      style={{
        padding: 16,
        borderRadius: 14,
        background: "#FCF8F5",
        border: "1px solid #E7D9D0",
        display: "grid",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <strong style={{ color: "#5F1D00" }}>{title}</strong>
        <span style={{ fontSize: "0.78rem", color: "#785747" }}>
          Latest {points.length} entries ({unit})
        </span>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${points.length}, minmax(36px, 1fr))`,
          gap: 8,
          alignItems: "end",
          height: 148,
          paddingTop: 12,
        }}
      >
        {points.map((pt, idx) => {
          const pct = Math.max(12, Math.round((pt.value / maxVal) * 100));
          return (
            <div
              key={`${pt.label}-${idx}`}
              title={`${pt.label}: ${pt.value} ${unit}${pt.subtitle ? ` (${pt.subtitle})` : ""}`}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "flex-end",
                height: "100%",
                gap: 4,
              }}
            >
              <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#5F1D00" }}>
                {pt.value}
              </span>
              <div
                style={{
                  width: "100%",
                  maxWidth: 38,
                  height: `${pct}%`,
                  borderRadius: "8px 8px 3px 3px",
                  background: "linear-gradient(180deg, #E66B35 0%, #5F1D00 100%)",
                }}
              />
              <span
                style={{
                  fontSize: "0.68rem",
                  color: "#785747",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: 56,
                }}
              >
                {pt.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AccountSecurityPanel({
  user,
  token,
}: {
  user: AuthUser;
  token: string;
}) {
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [loadingSess, setLoadingSess] = useState(true);
  const [pwForm, setPwForm] = useState({ current_password: "", new_password: "", confirm: "" });
  const [mfaEnabled, setMfaEnabled] = useState(Boolean(user.mfa_enabled));
  const [enrollSecret, setEnrollSecret] = useState<{ secret: string; provisioning_uri: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [disablePw, setDisablePw] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = () => {
    setLoadingSess(true);
    void accountSecurityApi
      .listSessions(token)
      .then((rows) => setSessions(rows))
      .catch(() => setSessions([]))
      .finally(() => setLoadingSess(false));
  };

  useEffect(() => {
    loadSessions();
  }, [token]);

  const supportsOptionalMfa = user.role === "STUDENT" || user.role === "COACH";

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {notice && (
        <div
          style={{
            background: "#E7F4EC",
            color: "#22543D",
            padding: "10px 14px",
            borderRadius: 12,
            fontSize: "0.86rem",
            fontWeight: 600,
          }}
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          style={{
            background: "#fef2f2",
            color: "#5F1D00",
            padding: "10px 14px",
            borderRadius: 12,
            fontSize: "0.86rem",
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {!user.restricted_mode && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            setNotice(null);
            if (pwForm.new_password !== pwForm.confirm) {
              setError("New passwords do not match.");
              return;
            }
            void accountSecurityApi
              .changePassword(token, {
                current_password: pwForm.current_password,
                new_password: pwForm.new_password,
              })
              .then(() => {
                setNotice("Password updated successfully.");
                setPwForm({ current_password: "", new_password: "", confirm: "" });
              })
              .catch((err) => setError(err instanceof Error ? err.message : "Password change failed."));
          }}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 10,
            padding: 16,
            borderRadius: 14,
            background: "#FCF8F5",
          }}
        >
          <input
            type="password"
            required
            placeholder="Current Password"
            style={panelInputStyle}
            value={pwForm.current_password}
            onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
          />
          <input
            type="password"
            required
            minLength={10}
            placeholder="New Password (10+ chars)"
            style={panelInputStyle}
            value={pwForm.new_password}
            onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
          />
          <input
            type="password"
            required
            minLength={10}
            placeholder="Confirm New Password"
            style={panelInputStyle}
            value={pwForm.confirm}
            onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
          />
          <button type="submit" style={panelBtnStyle}>
            Change Password
          </button>
        </form>
      )}

      {supportsOptionalMfa && !user.restricted_mode && (
        <div
          style={{
            padding: 16,
            borderRadius: 14,
            background: "#FCF8F5",
            display: "grid",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div>
              <strong>Optional Two-Factor Authentication (TOTP)</strong>
              <div style={{ fontSize: "0.82rem", color: "#785747" }}>
                Status: <strong>{mfaEnabled ? "Enabled" : "Disabled"}</strong>
              </div>
            </div>
            {!mfaEnabled ? (
              <button
                type="button"
                style={panelBtnStyle}
                onClick={() => {
                  setError(null);
                  void accountSecurityApi
                    .enrollMfa(token)
                    .then((res) => setEnrollSecret(res))
                    .catch((err) => setError(err instanceof Error ? err.message : "MFA setup failed."));
                }}
              >
                Enable Optional MFA
              </button>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setError(null);
                  void accountSecurityApi
                    .disableMfa(token, { password: disablePw })
                    .then(() => {
                      setMfaEnabled(false);
                      setDisablePw("");
                      setNotice("Optional MFA disabled.");
                    })
                    .catch((err) => setError(err instanceof Error ? err.message : "Could not disable MFA."));
                }}
                style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
              >
                <input
                  type="password"
                  required
                  placeholder="Confirm Password"
                  style={{ ...panelInputStyle, width: 170 }}
                  value={disablePw}
                  onChange={(e) => setDisablePw(e.target.value)}
                />
                <button type="submit" style={panelBtnStyle}>
                  Disable MFA
                </button>
              </form>
            )}
          </div>
          {enrollSecret && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setError(null);
                void accountSecurityApi
                  .verifyMfa(token, mfaCode)
                  .then(() => {
                    setMfaEnabled(true);
                    setEnrollSecret(null);
                    setMfaCode("");
                    setNotice("Optional TOTP MFA enabled on your account.");
                  })
                  .catch((err) => setError(err instanceof Error ? err.message : "Invalid TOTP code."));
              }}
              style={{ display: "grid", gap: 8, paddingTop: 6 }}
            >
              <div style={{ fontSize: "0.82rem", color: "#5F1D00" }}>
                Authenticator Secret: <code>{enrollSecret.secret}</code>
              </div>
              <div style={{ fontSize: "0.75rem", color: "#785747", wordBreak: "break-all" }}>
                URI: <code>{enrollSecret.provisioning_uri}</code>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  required
                  placeholder="Enter 6-digit TOTP code"
                  style={{ ...panelInputStyle, maxWidth: 220 }}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                />
                <button type="submit" style={panelBtnStyle}>
                  Confirm & Activate
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <strong>Active Sessions ({sessions.length})</strong>
          <button
            type="button"
            style={{
              ...panelBtnStyle,
              background: "#FCF8F5",
              color: "#5F1D00",
              border: "1px solid #E7D9D0",
            }}
            onClick={() => {
              void logoutAllSessions(token)
                .then(() => loadSessions())
                .catch((err) => setError(err instanceof Error ? err.message : "Revocation failed."));
            }}
          >
            Sign Out All Sessions
          </button>
        </div>
        {loadingSess ? (
          <div style={{ fontSize: "0.84rem", color: "#785747" }}>Loading sessions...</div>
        ) : (
          sessions.map((s) => (
            <div
              key={s.session_id}
              style={{
                padding: "10px 14px",
                borderRadius: 12,
                background: "#FCF8F5",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: "0.82rem" }}>
                <strong>{s.is_current ? "Current Browser Session" : "Session"}</strong> ·{" "}
                <code>{s.session_id.slice(0, 8)}</code> · Expires{" "}
                {new Date(s.expires_at).toLocaleString()}
              </div>
              {!s.is_current && (
                <button
                  type="button"
                  style={panelBtnStyle}
                  onClick={() => {
                    void accountSecurityApi
                      .revokeSession(token, s.session_id)
                      .then(() => {
                        setNotice("Session revoked.");
                        loadSessions();
                      })
                      .catch((err) => setError(err instanceof Error ? err.message : "Revoke failed."));
                  }}
                >
                  Revoke
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SupportTicketPanel({
  token,
  role,
}: {
  token: string;
  role: UserRole;
}) {
  const isStaff = role === "ADMIN" || role === "SUPER_ADMIN";
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    category: "GENERAL" as
      | "GENERAL"
      | "REGISTRATION"
      | "MEMBERSHIP"
      | "BILLING"
      | "TRAINING"
      | "COMPETITION"
      | "TECHNICAL"
      | "PRIVACY",
    subject: "",
    description: "",
    priority: "MEDIUM" as "LOW" | "MEDIUM" | "HIGH",
  });
  const [attachmentRef, setAttachmentRef] = useState<string | null>(null);
  const [replyNotes, setReplyNotes] = useState<Record<string, string>>({});

  const refreshTickets = () => {
    setLoading(true);
    void supportApi
      .listTickets(token)
      .then((rows) => setTickets(rows))
      .catch(() => setTickets([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refreshTickets();
  }, [token]);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {notice && (
        <div style={{ background: "#E7F4EC", color: "#22543D", padding: "10px 14px", borderRadius: 12, fontSize: "0.86rem", fontWeight: 600 }}>
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" style={{ background: "#fef2f2", color: "#B91C1C", padding: "10px 14px", borderRadius: 12, fontSize: "0.86rem", fontWeight: 600 }}>
          {error}
        </div>
      )}

      {!isStaff && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            setNotice(null);
            const fullDesc = attachmentRef
              ? `${form.description.trim()}\n\n[Attached File Ref: ${attachmentRef}]`
              : form.description.trim();
            void supportApi
              .createTicket({ ...form, description: fullDesc }, token)
              .then(() => {
                setNotice("Support ticket submitted.");
                setForm({ category: "GENERAL", subject: "", description: "", priority: "MEDIUM" });
                setAttachmentRef(null);
                refreshTickets();
              })
              .catch((err) => setError(err instanceof Error ? err.message : "Could not submit ticket."));
          }}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: 10,
            padding: 16,
            borderRadius: 14,
            background: "#FCF8F5",
          }}
        >
          <select
            style={panelInputStyle}
            value={form.category}
            onChange={(e) =>
              setForm({
                ...form,
                category: e.target.value as typeof form.category,
              })
            }
          >
            <option value="GENERAL">General</option>
            <option value="REGISTRATION">Registration</option>
            <option value="MEMBERSHIP">Membership</option>
            <option value="BILLING">Billing</option>
            <option value="TRAINING">Training</option>
            <option value="COMPETITION">Competition</option>
            <option value="TECHNICAL">Technical</option>
            <option value="PRIVACY">Privacy</option>
          </select>
          <select
            style={panelInputStyle}
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value as "LOW" | "MEDIUM" | "HIGH" })}
          >
            <option value="LOW">Low Priority</option>
            <option value="MEDIUM">Medium Priority</option>
            <option value="HIGH">High Priority</option>
          </select>
          <input
            required
            placeholder="Ticket Subject"
            style={panelInputStyle}
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
          />
          <input
            required
            placeholder="Describe your question or issue"
            style={panelInputStyle}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.pdf"
            style={{ ...panelInputStyle, padding: "7px 10px" }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const uploaded = await filesApi.uploadFile(file, "OTHER", token, "PRIVATE");
                setAttachmentRef(`${uploaded.file_id} (${file.name})`);
                setNotice(`Uploaded attachment: ${file.name}`);
              } catch (err) {
                setError(err instanceof Error ? err.message : "File upload failed.");
              }
            }}
          />
          <button type="submit" style={panelBtnStyle}>
            Submit Support Ticket
          </button>
        </form>
      )}

      <div style={{ display: "grid", gap: 8 }}>
        <strong>Support Tickets ({tickets.length})</strong>
        {loading ? (
          <div style={{ fontSize: "0.84rem", color: "#785747" }}>Loading tickets...</div>
        ) : tickets.length === 0 ? (
          <div style={{ fontSize: "0.84rem", color: "#785747" }}>No support tickets found.</div>
        ) : (
          tickets.map((t) => (
            <div
              key={t.ticket_id}
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                background: "#FCF8F5",
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <strong>
                  [{t.category}] {t.subject}
                </strong>
                <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#5F1D00" }}>
                  {t.priority} · {t.status}
                </span>
              </div>
              {t.description && (
                <div style={{ fontSize: "0.84rem", color: "#5F1D00", whiteSpace: "pre-wrap" }}>
                  {t.description}
                </div>
              )}
              {t.resolution_note && (
                <div style={{ fontSize: "0.82rem", color: "#22543D" }}>
                  <strong>Resolution:</strong> {t.resolution_note}
                </div>
              )}
              {isStaff && t.status !== "CLOSED" && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input
                    placeholder="Admin resolution note"
                    style={{ ...panelInputStyle, flex: "1 1 220px" }}
                    value={replyNotes[t.ticket_id] ?? ""}
                    onChange={(e) =>
                      setReplyNotes((prev) => ({ ...prev, [t.ticket_id]: e.target.value }))
                    }
                  />
                  <button
                    type="button"
                    style={panelBtnStyle}
                    onClick={() => {
                      const note = (replyNotes[t.ticket_id] || "Resolved by IRSSPL Support").trim();
                      void supportApi
                        .decideTicket(token, t.ticket_id, { status: "RESOLVED", resolution_note: note })
                        .then(() => {
                          setNotice(`Ticket ${t.subject} marked RESOLVED.`);
                          refreshTickets();
                        })
                        .catch((err) => setError(err instanceof Error ? err.message : "Reply failed."));
                    }}
                  >
                    Resolve Ticket
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}



