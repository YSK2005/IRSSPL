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
export type ThemeMode = "light" | "dark";
export type LocaleCode = "en" | "hi" | "mr";

const SHELL_I18N: Record<
  LocaleCode,
  { online: string; offline: string; light: string; dark: string }
> = {
  en: {
    online: "Ã¢—Â Online Sync Ready",
    offline: "Ã¢—â€¹ Offline Queue Mode",
    light: "Light",
    dark: "Dark",
  },
  hi: {
    online: "Ã¢—Â Ã Â¤â€˜Ã Â¤Â¨Ã Â¤Â²Ã Â¤Â¾Ã Â¤â€¡Ã Â¤Â¨ Ã Â¤Â¸Ã Â¤Â¿Ã Â¤â€šÃ Â¤â€¢ Ã Â¤Â¤Ã Â¥Ë†Ã Â¤Â¯Ã Â¤Â¾Ã Â¤Â°",
    offline: "Ã¢—â€¹ Ã Â¤â€˜Ã Â¤Â«Ã Â¤Â¼Ã Â¤Â²Ã Â¤Â¾Ã Â¤â€¡Ã Â¤Â¨ Ã Â¤â€¢Ã Â¥ÂÃ Â¤Â¯Ã Â¥â€š Ã Â¤Â®Ã Â¥â€¹Ã Â¤Â¡",
    light: "Ã Â¤Â¹Ã Â¤Â²Ã Â¥ÂÃ Â¤â€¢Ã Â¤Â¾",
    dark: "Ã Â¤—Ã Â¤Â¹Ã Â¤Â°Ã Â¤Â¾",
  },
  mr: {
    online: "Ã¢—Â Ã Â¤â€˜Ã Â¤Â¨Ã Â¤Â²Ã Â¤Â¾Ã Â¤â€¡Ã Â¤Â¨ Ã Â¤Â¸Ã Â¤Â¿Ã Â¤â€šÃ Â¤â€¢ Ã Â¤Â¤Ã Â¤Â¯Ã Â¤Â¾Ã Â¤Â°",
    offline: "Ã¢—â€¹ Ã Â¤â€˜Ã Â¤Â«Ã Â¤Â²Ã Â¤Â¾Ã Â¤â€¡Ã Â¤Â¨ Ã Â¤â€¢Ã Â¥ÂÃ Â¤Â¯Ã Â¥â€š Ã Â¤Â®Ã Â¥â€¹Ã Â¤Â¡",
    light: "Ã Â¤â€°Ã Â¤Å“Ã Â¤Â³",
    dark: "Ã Â¤—Ã Â¤Â¡Ã Â¤Â¦",
  },
};

export interface IrssplBrandLogoProps {
  width?: number | string;
  variant?: "light" | "dark";
}

export function IrssplBrandLogo({ width = 260, variant = "light" }: IrssplBrandLogoProps) {
  const accent = "#F4510B";
  const secondary = variant === "dark" ? "#F3F0E8" : "#303B3B";
  const wheelCore = variant === "dark" ? "#FFFFFF" : "#F3F0E8";
  const hubDot = "#303B3B";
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

  return (
    <div
      className="irsspl-portal-shell"
      style={{
        minHeight: "100vh",
        display: "flex",
        flexWrap: "nowrap",
        backgroundColor: "#F3F0E8",
        color: "#303B3B",
        fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      {/* Mobile Sticky Portal Top Bar */}
      <div className="irsspl-portal-mobile-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <IrssplBrandLogo width={108} variant="dark" />
          <div style={{ fontSize: "0.85rem", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {portalName}
          </div>
        </div>
        <button
          type="button"
          aria-expanded={mobileNavOpen}
          aria-label="Toggle portal navigation"
          onClick={() => setMobileNavOpen((prev) => !prev)}
          style={{
            minHeight: 36,
            padding: "6px 14px",
            borderRadius: 9999,
            border: "1px solid #465454",
            backgroundColor: mobileNavOpen ? "#F4510B" : "#202929",
            color: mobileNavOpen ? "#000000" : "#FFFFFF",
            fontSize: "0.8rem",
            fontWeight: 700,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {mobileNavOpen ? "Close" : "Menu"}
        </button>
      </div>

      {/* Left Sidebar (Midnight Slate Gradient + Racing Stripes) */}
      <aside
        className="irsspl-portal-sidebar"
        data-mobile-open={mobileNavOpen ? "true" : "false"}
        aria-label="IRSSPL ecosystem navigation"
        style={{
          position: "relative",
          overflow: "hidden",
          flex: sidebarCollapsed ? "0 0 80px" : "0 0 264px",
          width: sidebarCollapsed ? 80 : 264,
          minHeight: "100vh",
          boxSizing: "border-box",
          background: "linear-gradient(145deg, #303B3B 0%, #14282E 100%)",
          borderRight: "1px solid rgba(255, 255, 255, 0.08)",
          padding: sidebarCollapsed ? "18px 10px 44px" : "18px 14px 44px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 18,
          color: "#FFFFFF",
          transition: "width 200ms ease, flex-basis 200ms ease",
        }}
      >
        <div style={{ display: "grid", gap: 14, position: "relative", zIndex: 1 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: sidebarCollapsed ? "center" : "space-between",
              gap: 8,
              padding: "4px 4px 14px",
              borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
            }}
          >
            {!sidebarCollapsed && <IrssplBrandLogo width={176} variant="dark" />}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                border: "1px solid rgba(255, 255, 255, 0.18)",
                background: "rgba(255, 255, 255, 0.06)",
                color: "#F3F0E8",
                fontSize: "0.78rem",
                fontWeight: 700,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              {sidebarCollapsed ? "»" : "«"}
            </button>
          </div>

          <nav style={{ display: "grid", gap: 5 }}>
            {navItems && navItems.length > 0
              ? navItems.map((item) => {
                const isActive = item.key === activeNavKey;
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    className={isActive ? "irsspl-sidebar-active" : "irsspl-sidebar-item"}
                    onClick={() => {
                      onSelectNav?.(item.key);
                      setMobileNavOpen(false);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: sidebarCollapsed ? "center" : "flex-start",
                      gap: 11,
                      width: "100%",
                      minHeight: 42,
                      textAlign: "left",
                      padding: sidebarCollapsed ? "9px" : "9px 13px",
                      borderRadius: 13,
                      border: "none",
                      backgroundColor: "transparent",
                      color: "#FFFFFF",
                      fontFamily: "'Inter', sans-serif",
                      fontSize: "0.875rem",
                      fontWeight: isActive ? 700 : 500,
                      cursor: "pointer",
                    }}
                  >
                    <SidebarOutlineIcon navKey={item.key} />
                    {!sidebarCollapsed && <span style={{ minWidth: 0 }}>{item.label}</span>}
                  </button>
                );
              })
              : portalLinks.map((pl) => {
                const isActive = pl.scope !== undefined && pl.scope === portalScope;
                return (
                  <a
                    key={pl.label}
                    href={pl.href}
                    title={sidebarCollapsed ? pl.label : undefined}
                    className={isActive ? "irsspl-sidebar-active" : "irsspl-sidebar-item"}
                    onClick={() => setMobileNavOpen(false)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: sidebarCollapsed ? "center" : "flex-start",
                      gap: 11,
                      minHeight: 42,
                      padding: sidebarCollapsed ? "9px" : "9px 13px",
                      borderRadius: 13,
                      border: "none",
                      backgroundColor: "transparent",
                      color: "#FFFFFF",
                      textDecoration: "none",
                      fontFamily: "'Inter', sans-serif",
                      fontSize: "0.875rem",
                      fontWeight: isActive ? 700 : 500,
                    }}
                  >
                    <SidebarOutlineIcon navKey={pl.label} />
                    {!sidebarCollapsed && <span>{pl.label}</span>}
                  </a>
                );
              })}
          </nav>
        </div>

        {/* Pinned Bottom User Profile Card */}
        <div
          style={{
            position: "relative",
            zIndex: 1,
            borderTop: "1px solid rgba(255, 255, 255, 0.12)",
            paddingTop: 14,
            display: "grid",
            gap: 10,
          }}
        >
          {!sidebarCollapsed && (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 14,
                backgroundColor: "rgba(255, 255, 255, 0.06)",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                color: "#FFFFFF",
                display: "grid",
                gap: 4,
              }}
            >
              <div style={{ fontSize: "0.86rem", fontWeight: 700, color: "#FFFFFF" }}>
                {userName || portalName}
              </div>
              <div
                style={{
                  fontSize: "0.74rem",
                  fontFamily: "monospace",
                  color: "#C5CECA",
                }}
              >
                {roleLabel}
              </div>
            </div>
          )}
          {actionSlot}
        </div>

        {/* Subtle bottom orange & ivory racing stripes */}
        <svg
          aria-hidden="true"
          viewBox="0 0 264 72"
          preserveAspectRatio="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            width: "100%",
            height: 64,
            pointerEvents: "none",
            zIndex: 0,
          }}
        >
          <polygon points="0,72 170,72 264,18 264,34 198,72 0,72" fill="#F3F0E8" opacity="0.88" />
          <polygon points="0,72 198,72 264,34 264,72" fill="#F4510B" />
        </svg>
      </aside>

      {/* Main Content Workspace */}
      <main
        style={{
          position: "relative",
          flex: "1 1 600px",
          minWidth: 0,
          padding: "24px 28px 48px",
          boxSizing: "border-box",
          display: "grid",
          alignContent: "start",
          gap: 18,
          overflowX: "auto",
        }}
      >
        {/* Subtle top-right orange racing accent */}
        <svg
          aria-hidden="true"
          viewBox="0 0 560 120"
          preserveAspectRatio="none"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            width: "min(520px, 55%)",
            height: 110,
            pointerEvents: "none",
            zIndex: 0,
          }}
        >
          <polygon points="180,0 560,0 560,120 430,0" fill="#F4510B" opacity="0.16" />
          <polygon points="320,0 560,0 480,76" fill="#FF6D00" opacity="0.88" />
          <polygon points="240,0 310,0 385,48 340,48" fill="#E2E5E7" opacity="0.65" />
        </svg>

        {activeNavKey === "overview" ? (
          <div style={{ position: "relative", zIndex: 1 }}>{children}</div>
        ) : (
          <section
            className="irsspl-card-clean"
            style={{
              position: "relative",
              zIndex: 1,
              backgroundColor: "#FFFFFF",
              border: "1px solid #E2E5E7",
              borderRadius: 20,
              padding: "24px",
              boxShadow: "0 4px 12px rgba(16, 24, 32, 0.05), 0 12px 28px rgba(16, 24, 32, 0.06)",
              overflowX: "auto",
            }}
          >
            {children}
          </section>
        )}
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
              border: "1.5px solid #F4510B",
              background: "#FFFFFF",
              color: "#303B3B",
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
                background: "#F4510B", color: "#000000",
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
                border: "1px solid #DDDCD5",
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ fontSize: "0.78rem", color: "#536060", fontWeight: 600 }}>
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
                  border: "1px solid #DDDCD5",
                  background: "#FFFFFF",
                  color: "#303B3B",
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
                    border: "1px solid #DDDCD5",
                    background: "#FFFFFF",
                    color: "#303B3B",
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
                    background: "#F4510B", color: "#000000",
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
                    border: "1px solid #DDDCD5",
                    background: "transparent",
                    color: "#B73700",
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
          fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif",
        }}
      >
        {/* Left Half: Centered IRSSPL Logo on ESPN Light Neutral Grid */}
        <div
          style={{
            backgroundColor: "#ffffff",
            backgroundImage:
              "linear-gradient(to right, #DDDCD5 1px, transparent 1px), linear-gradient(to bottom, #DDDCD5 1px, transparent 1px)",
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
              fontFamily: "'Plus Jakarta Sans', 'Benton Sans', sans-serif",
              fontSize: "0.82rem",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: "#303B3B",
              textAlign: "center",
            }}
          >
            {portalName} · {roleLabel}
          </div>
        </div>

        {/* Right Half: ESPN Light Dark Brand Bar with Crisp White Sign-In Card */}
        <div
          style={{
            position: "relative",
            overflow: "hidden",
            backgroundColor: "#303B3B",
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
              opacity: 0.28,
            }}
          >
            <circle cx="180" cy="180" r="110" fill="none" stroke="#F4510B" strokeWidth="1.5" />
            <circle cx="180" cy="180" r="145" fill="none" stroke="#F4510B" strokeWidth="1.5" />
          </svg>

          <div
            style={{
              position: "relative",
              zIndex: 1,
              width: "100%",
              maxWidth: 400,
              backgroundColor: "#ffffff",
              border: "1px solid #DDDCD5",
              borderRadius: 8,
              padding: "28px 24px",
              color: "#536060",
            }}
          >
            <h1
              style={{
                margin: "0 0 6px",
                fontFamily: "'Barlow Condensed', 'Plus Jakarta Sans', sans-serif",
                fontSize: "2rem",
                fontWeight: 900,
                lineHeight: 1.05,
                color: "#303B3B",
              }}
            >
              Hello!
            </h1>
            <p style={{ margin: "0 0 20px", fontSize: "0.9rem", color: "#536060" }}>
              {subtitle}
            </p>

            {error && (
              <div
                role="alert"
                style={{
                  padding: "10px 14px",
                  borderRadius: 8,
                  backgroundColor: "#fef2f2",
                  border: "1px solid #fecaca",
                  color: "#B73700",
                  marginBottom: 16,
                  fontSize: "0.86rem",
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            {pendingMfaToken ? (
              <form onSubmit={handleMfa} style={{ display: "grid", gap: 12 }}>
                <input
                  type="text"
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="6-digit Authenticator Code (MFA)"
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "10px 14px",
                    borderRadius: 9999,
                    border: "1px solid #DDDCD5",
                    background: "#ffffff",
                    color: "#536060",
                    fontSize: "0.88rem",
                  }}
                />
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    height: 36,
                    padding: "0 18px",
                    borderRadius: 9999,
                    border: "none",
                    background: "#F4510B", color: "#000000",
                    fontWeight: 700,
                    fontSize: "0.86rem",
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
                    padding: "10px 14px",
                    borderRadius: 9999,
                    border: "1px solid #DDDCD5",
                    background: "#ffffff",
                    color: "#536060",
                    fontSize: "0.88rem",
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
                    padding: "10px 14px",
                    borderRadius: 9999,
                    border: "1px solid #DDDCD5",
                    background: "#ffffff",
                    color: "#536060",
                    fontSize: "0.88rem",
                  }}
                />
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    height: 36,
                    padding: "0 18px",
                    borderRadius: 9999,
                    border: "none",
                    background: "#F4510B", color: "#000000",
                    fontWeight: 700,
                    fontSize: "0.86rem",
                    cursor: "pointer",
                    marginTop: 4,
                  }}
                >
                  {submitting ? "Signing in..." : "Login"}
                </button>
                {(expectedRole === "STUDENT" || expectedRole === "COACH") && (
                  <div
                    style={{
                      borderTop: "1px solid #DDDCD5",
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
                    <div style={{ fontSize: "0.82rem", color: "#536060", textAlign: "center", display: "grid", gap: 4 }}>
                      <div>
                        Need an account?{" "}
                        <a
                          href={`${getPortalUrl("public")}/register/${expectedRole.toLowerCase()}`}
                          style={{ color: "#B73700", fontWeight: 700 }}
                        >
                          Register as {expectedRole === "STUDENT" ? "Student" : "Coach"}
                        </a>
                      </div>
                      <div>
                        <a
                          href={`${getPortalUrl("public")}/recover`}
                          style={{ color: "#B73700", fontWeight: 700 }}
                        >
                          Forgot Password?
                        </a>{" "}
                        ·{" "}
                        <a
                          href={`${getPortalUrl("public")}/register/status`}
                          style={{ color: "#B73700", fontWeight: 700 }}
                        >
                          Application Status
                        </a>
                      </div>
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
      actionSlot={
        <button
          type="button"
          onClick={handleLogout}
          style={{
            width: "100%",
            height: 32,
            padding: "0 18px",
            borderRadius: 9999,
            border: "1px solid #DDDCD5",
            background: "#ffffff",
            color: "#303B3B",
            fontWeight: 700,
            fontSize: "0.82rem",
            cursor: "pointer",
          }}
        >
          Sign out
        </button>
      }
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
        border: "1px solid #DDDCD5",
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
          background: "#303B3B", color: "#FFFFFF",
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
                background: "#F4510B",
                padding: "6px 10px",
                borderRadius: 8,
                fontSize: "0.82rem",
                fontWeight: 700,
              }}
            >
              REVOKED at {card.revoked_at}
              {card.revocation_reason ? ` Ã¢â‚¬â€ ${card.revocation_reason}` : ""}
            </div>
          )}
        </div>

        <div
          style={{
            background: "#F3F0E8",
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
          <span style={{ fontSize: "0.68rem", color: "#303B3B", fontFamily: "monospace" }}>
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
          background: "#F3F0E8",
          padding: "12px 16px",
          borderRadius: 12,
        }}
      >
        <div style={{ fontSize: "0.82rem", color: "#536060", maxWidth: 620 }}>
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
                background: "#F4510B", color: "#000000",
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
                border: "1.5px solid #F4510B",
                background: "#F3F0E8",
                color: "#B73700",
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
  border: "1px solid #DDDCD5",
  background: "#F3F0E8",
  color: "#303B3B",
  fontSize: "0.88rem",
  boxSizing: "border-box",
};

const panelBtnStyle: React.CSSProperties = {
  padding: "9px 15px",
  borderRadius: 999,
  border: "none",
  background: "#F4510B", color: "#000000",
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
          background: "#F3F0E8",
          border: "1px dashed #DDDCD5",
          color: "#536060",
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
        background: "#F3F0E8",
        border: "1px solid #DDDCD5",
        display: "grid",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <strong style={{ color: "#303B3B" }}>{title}</strong>
        <span style={{ fontSize: "0.78rem", color: "#536060" }}>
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
              <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#B73700" }}>
                {pt.value}
              </span>
              <div
                style={{
                  width: "100%",
                  maxWidth: 38,
                  height: `${pct}%`,
                  borderRadius: "8px 8px 3px 3px",
                  background: "linear-gradient(180deg, #F4510B 0%, #303B3B 100%)",
                }}
              />
              <span
                style={{
                  fontSize: "0.68rem",
                  color: "#536060",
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
            color: "#B73700",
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
            background: "#F3F0E8",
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
            background: "#F3F0E8",
            display: "grid",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div>
              <strong>Optional Two-Factor Authentication (TOTP)</strong>
              <div style={{ fontSize: "0.82rem", color: "#536060" }}>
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
              <div style={{ fontSize: "0.82rem", color: "#303B3B" }}>
                Authenticator Secret: <code>{enrollSecret.secret}</code>
              </div>
              <div style={{ fontSize: "0.75rem", color: "#536060", wordBreak: "break-all" }}>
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
              background: "#F3F0E8",
              color: "#B73700",
              border: "1px solid #DDDCD5",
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
          <div style={{ fontSize: "0.84rem", color: "#536060" }}>Loading sessions...</div>
        ) : (
          sessions.map((s) => (
            <div
              key={s.session_id}
              style={{
                padding: "10px 14px",
                borderRadius: 12,
                background: "#F3F0E8",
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
            background: "#F3F0E8",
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
          <div style={{ fontSize: "0.84rem", color: "#536060" }}>Loading tickets...</div>
        ) : tickets.length === 0 ? (
          <div style={{ fontSize: "0.84rem", color: "#536060" }}>No support tickets found.</div>
        ) : (
          tickets.map((t) => (
            <div
              key={t.ticket_id}
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                background: "#F3F0E8",
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <strong>
                  [{t.category}] {t.subject}
                </strong>
                <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#B73700" }}>
                  {t.priority} · {t.status}
                </span>
              </div>
              {t.description && (
                <div style={{ fontSize: "0.84rem", color: "#303B3B", whiteSpace: "pre-wrap" }}>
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



