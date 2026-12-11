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
        background: "#EFE6D8",
        color: "#4A1422",
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      <header
        style={{
          borderBottom: "1px solid rgba(74, 20, 34, 0.14)",
          background: "#9EA9A0",
          padding: "16px 24px",
        }}
      >
        <div
          style={{
            maxWidth: 1080,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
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
            <IrssplBrandLogo width={148} />
          </Link>
          {!hideNav && (
            <nav
              aria-label="Public portal navigation"
              style={{ display: "flex", flexWrap: "wrap", gap: 10 }}
            >
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 999,
                    background: "rgba(239, 230, 216, 0.72)",
                    color: "#4A1422",
                    textDecoration: "none",
                    fontSize: "0.86rem",
                    fontWeight: 600,
                  }}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>

      <main style={{ maxWidth: 960, margin: "0 auto", padding: "40px 20px 64px" }}>
        <div style={{ marginBottom: 28 }}>
          {eyebrow ? (
            <div
              style={{
                fontSize: "0.78rem",
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#6B2D3D",
                marginBottom: 8,
              }}
            >
              {eyebrow}
            </div>
          ) : null}
          <h1
            style={{
              fontFamily: "'Fraunces', Georgia, serif",
              fontSize: "clamp(1.9rem, 3.6vw, 2.75rem)",
              lineHeight: 1.12,
              margin: subtitle ? "0 0 10px" : 0,
              color: "#4A1422",
            }}
          >
            {title}
          </h1>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: "1rem", lineHeight: 1.6, color: "#6B2D3D" }}>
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
  borderRadius: 20,
  padding: "28px 24px",
  border: "1px solid rgba(74, 20, 34, 0.12)",
  boxShadow: "0 14px 36px rgba(74, 20, 34, 0.06)",
};

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: 10,
  border: "1px solid rgba(74, 20, 34, 0.22)",
  background: "#FAF6F0",
  color: "#4A1422",
  fontSize: "0.94rem",
  boxSizing: "border-box",
};

export const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.84rem",
  fontWeight: 600,
  color: "#4A1422",
  marginBottom: 6,
};

export const primaryBtnStyle: React.CSSProperties = {
  padding: "12px 22px",
  borderRadius: 999,
  border: "none",
  background: "#5C1E2E",
  color: "#EFE6D8",
  fontWeight: 700,
  fontSize: "0.94rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-block",
};

export const secondaryBtnStyle: React.CSSProperties = {
  padding: "11px 20px",
  borderRadius: 999,
  border: "1px solid rgba(92, 30, 46, 0.3)",
  background: "#FAF6F0",
  color: "#5C1E2E",
  fontWeight: 700,
  fontSize: "0.94rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-block",
};
