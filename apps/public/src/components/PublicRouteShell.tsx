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
        background: "#F8F9FA",
        color: "#000000",
        fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      <header
        style={{
          borderBottom: "2px solid #C40018",
          background: "linear-gradient(135deg, #FFFFFF, #F8F9FA, #E5E7EB)",
          padding: "12px 20px",
          boxShadow: "0 4px 18px rgba(0, 0, 0, 0.06)",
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
                      border: isLogin ? "none" : "1px solid #C0C0C0",
                      background: isLogin ? "linear-gradient(135deg, #E60023, #C40018, #8B0015)" : "#FFFFFF",
                      color: isLogin ? "#FFFFFF" : "#000000",
                      textDecoration: "none",
                      fontFamily: "'Inter', 'Plus Jakarta Sans', sans-serif",
                      fontSize: "0.78rem",
                      fontWeight: 600,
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
                fontFamily: "'Inter', 'Plus Jakarta Sans', sans-serif",
                fontSize: "0.72rem",
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "#C40018",
                marginBottom: 6,
              }}
            >
              {eyebrow}
            </div>
          ) : null}
          <h1
            style={{
              fontFamily: "'Barlow Condensed', 'Plus Jakarta Sans', sans-serif",
              fontSize: "clamp(2rem, 4vw, 3rem)",
              fontWeight: 900,
              lineHeight: 1.02,
              letterSpacing: "-0.01em",
              margin: subtitle ? "0 0 8px" : 0,
              color: "#000000",
            }}
          >
            {title}
          </h1>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: "0.95rem", lineHeight: 1.5, color: "#52525B" }}>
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
  background: "#FFFFFF",
  borderRadius: 12,
  padding: "20px",
  border: "1px solid #E5E7EB",
  boxShadow: "0 4px 16px rgba(0, 0, 0, 0.04)",
  color: "#000000",
};

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 14px",
  borderRadius: 9999,
  border: "1px solid #C0C0C0",
  background: "#FFFFFF",
  color: "#000000",
  fontSize: "0.88rem",
  boxSizing: "border-box",
};

export const labelStyle: React.CSSProperties = {
  display: "block",
  fontFamily: "'Inter', 'Plus Jakarta Sans', sans-serif",
  fontSize: "0.8rem",
  fontWeight: 600,
  color: "#000000",
  marginBottom: 6,
};

export const primaryBtnStyle: React.CSSProperties = {
  padding: "0 20px",
  height: 38,
  borderRadius: 9999,
  border: "none",
  background: "linear-gradient(135deg, #E60023, #C40018, #8B0015)",
  color: "#FFFFFF",
  fontFamily: "'Inter', 'Plus Jakarta Sans', sans-serif",
  fontWeight: 700,
  fontSize: "0.84rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

export const secondaryBtnStyle: React.CSSProperties = {
  padding: "0 20px",
  height: 38,
  borderRadius: 9999,
  border: "1px solid #C0C0C0",
  background: "#FFFFFF",
  color: "#000000",
  fontFamily: "'Inter', 'Plus Jakarta Sans', sans-serif",
  fontWeight: 700,
  fontSize: "0.84rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};
