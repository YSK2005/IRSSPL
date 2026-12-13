"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { IrssplBrandLogo } from "@irsspl/ui";

interface PublicRouteShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  hideNav?: boolean;
  children: ReactNode;
}

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/academies", label: "Academies" },
  { href: "/coaches", label: "Coaches" },
  { href: "/events", label: "Events & Results" },
  { href: "/rulebook", label: "Rulebook" },
  { href: "/certificates", label: "Verify Certificate" },
  { href: "/sponsors", label: "Sponsors" },
  { href: "/register/student", label: "Student Registration" },
  { href: "/register/coach", label: "Coach Registration" },
  { href: "/register/status", label: "Application Status" },
  { href: "/membership", label: "Memberships" },
  { href: "/policies", label: "Policies" },
  { href: "/contact", label: "Contact" },
  { href: "/support", label: "Support" },
  { href: "/login", label: "Member Login" },
];

export function PublicRouteShell({
  eyebrow,
  title,
  subtitle,
  hideNav = false,
  children,
}: PublicRouteShellProps) {
  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at 10% 8%, rgba(244, 81, 11, 0.1), transparent 38%), radial-gradient(circle at 90% 86%, rgba(48, 59, 59, 0.12), transparent 42%), #F3F0E8",
        color: "#303B3B",
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      <header
        style={{
          borderBottom: "2px solid #F4510B",
          background: "rgba(255, 255, 255, 0.78)",
          backdropFilter: "blur(14px) saturate(150%)",
          WebkitBackdropFilter: "blur(14px) saturate(150%)",
          padding: "12px 20px",
          boxShadow: "0 6px 22px rgba(48, 59, 59, 0.08)",
        }}
      >
        <div
          style={{
            maxWidth: 1180,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Link
            href="/"
            aria-label="IRSSPL Home"
            style={{
              display: "inline-flex",
              alignItems: "center",
              textDecoration: "none",
            }}
          >
            <IrssplBrandLogo width={138} />
          </Link>
          {!hideNav && (
            <nav
              aria-label="Public portal navigation"
              style={{ display: "flex", flexWrap: "wrap", gap: 8 }}
            >
              {NAV_LINKS.map((item) => {
                const isLogin = item.href === "/login";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={isLogin ? "irsspl-btn" : "irsspl-nav-pill"}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      minHeight: 34,
                      padding: "6px 13px",
                      borderRadius: 9999,
                      border: isLogin ? "none" : "1px solid #DDDCD5",
                      background: isLogin ? "#F4510B" : "#FFFFFF",
                      color: isLogin ? "#000000" : "#303B3B",
                      textDecoration: "none",
                      fontFamily: "'Inter', sans-serif",
                      fontSize: "0.78rem",
                      fontWeight: isLogin ? 700 : 600,
                    }}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      <main style={{ maxWidth: 1080, margin: "0 auto", padding: "28px 20px 56px" }}>
        <div style={{ marginBottom: 22 }}>
          {eyebrow ? (
            <div
              style={{
                fontFamily: "'Manrope', 'Inter', sans-serif",
                fontSize: "0.78rem",
                fontWeight: 700,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "#B73700",
                marginBottom: 6,
              }}
            >
              {eyebrow}
            </div>
          ) : null}
          <h1
            style={{
              fontFamily: "'Barlow Condensed', 'Sora', sans-serif",
              fontSize: "clamp(2rem, 4vw, 3rem)",
              fontWeight: 900,
              lineHeight: 1.02,
              letterSpacing: "-0.01em",
              margin: subtitle ? "0 0 8px" : 0,
              color: "#303B3B",
            }}
          >
            {title}
          </h1>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: "0.95rem", lineHeight: 1.5, color: "#536060" }}>
              {subtitle}
            </p>
          ) : null}
        </div>

        {children}
      </main>
    </div>
  );
}

export const cardStyle: React.CSSProperties = {
  background: "rgba(255, 255, 255, 0.76)",
  backdropFilter: "blur(14px) saturate(150%)",
  WebkitBackdropFilter: "blur(14px) saturate(150%)",
  borderRadius: 14,
  padding: "20px",
  border: "1px solid rgba(255, 255, 255, 0.72)",
  boxShadow: "0 10px 28px rgba(48, 59, 59, 0.08)",
  color: "#303B3B",
};

export const inputStyle: React.CSSProperties = {
  width: "100%",
  minHeight: 44,
  padding: "10px 14px",
  borderRadius: 10,
  border: "1px solid #788482",
  background: "#FFFFFF",
  color: "#303B3B",
  fontSize: "0.9rem",
  boxSizing: "border-box",
};

export const labelStyle: React.CSSProperties = {
  display: "block",
  fontFamily: "'Inter', sans-serif",
  fontSize: "0.82rem",
  fontWeight: 600,
  color: "#303B3B",
  marginBottom: 6,
};

export const primaryBtnStyle: React.CSSProperties = {
  padding: "0 22px",
  height: 44,
  borderRadius: 9999,
  border: "none",
  background: "#F4510B",
  color: "#000000",
  fontFamily: "'Inter', sans-serif",
  fontWeight: 700,
  fontSize: "0.88rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

export const secondaryBtnStyle: React.CSSProperties = {
  padding: "0 22px",
  height: 44,
  borderRadius: 9999,
  border: "1px solid #788482",
  background: "#FFFFFF",
  color: "#303B3B",
  fontFamily: "'Inter', sans-serif",
  fontWeight: 700,
  fontSize: "0.88rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};
