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
        background: "#edeef0",
        color: "#48494a",
        fontFamily: "'Roboto', 'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      <header
        style={{
          borderBottom: "2px solid #3772df",
          background: "#111111",
          padding: "10px 20px",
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
              background: "#ffffff",
              padding: "4px 10px",
              borderRadius: 8,
            }}
          >
            <IrssplBrandLogo width={132} />
          </Link>
          {!hideNav && (
            <nav
              aria-label="Public portal navigation"
              style={{ display: "flex", flexWrap: "wrap", gap: 6 }}
            >
              {NAV_LINKS.map((item) => {
                const isLogin = item.href === "/login";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 9999,
                      background: isLogin ? "#3772df" : "rgba(255, 255, 255, 0.08)",
                      color: "#ffffff",
                      textDecoration: "none",
                      fontFamily: "'Plus Jakarta Sans', 'Benton Sans', sans-serif",
                      fontSize: "0.76rem",
                      fontWeight: 600,
                      letterSpacing: "0.01em",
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
                fontFamily: "'Plus Jakarta Sans', 'Benton Sans', sans-serif",
                fontSize: "0.72rem",
                fontWeight: 700,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: "#3772df",
                marginBottom: 6,
              }}
            >
              {eyebrow}
            </div>
          ) : null}
          <h1
            style={{
              fontFamily: "'Barlow Condensed', 'Ignite Display Condensed', sans-serif",
              fontSize: "clamp(2rem, 4vw, 3rem)",
              fontWeight: 900,
              lineHeight: 1.02,
              letterSpacing: "-0.01em",
              margin: subtitle ? "0 0 8px" : 0,
              color: "#111111",
            }}
          >
            {title}
          </h1>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: "0.95rem", lineHeight: 1.5, color: "#48494a" }}>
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
  background: "#ffffff",
  borderRadius: 8,
  padding: "16px",
  border: "1px solid #d9dadd",
  color: "#48494a",
};

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 14px",
  borderRadius: 9999,
  border: "1px solid #d9dadd",
  background: "#ffffff",
  color: "#48494a",
  fontSize: "0.88rem",
  boxSizing: "border-box",
};

export const labelStyle: React.CSSProperties = {
  display: "block",
  fontFamily: "'Plus Jakarta Sans', 'Benton Sans', sans-serif",
  fontSize: "0.8rem",
  fontWeight: 600,
  color: "#111111",
  marginBottom: 6,
};

export const primaryBtnStyle: React.CSSProperties = {
  padding: "0 18px",
  height: 32,
  borderRadius: 9999,
  border: "none",
  background: "#3772df",
  color: "#ffffff",
  fontFamily: "'Plus Jakarta Sans', 'Benton Sans', sans-serif",
  fontWeight: 700,
  fontSize: "0.8rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

export const secondaryBtnStyle: React.CSSProperties = {
  padding: "0 18px",
  height: 32,
  borderRadius: 9999,
  border: "1px solid #d9dadd",
  background: "#ffffff",
  color: "#111111",
  fontFamily: "'Plus Jakarta Sans', 'Benton Sans', sans-serif",
  fontWeight: 700,
  fontSize: "0.8rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};
