"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { IrssplBrandLogo } from "@irsspl/ui";

interface PublicRouteShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  hideNav?: boolean;
  children: ReactNode;
}

const PRIMARY_NAV = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/academies", label: "Academies" },
  { href: "/coaches", label: "Coaches" },
  { href: "/events", label: "Events & Results" },
  { href: "/membership", label: "Memberships" },
  { href: "/sponsors", label: "Sponsors" },
  { href: "/register", label: "Register" },
  { href: "/contact", label: "Contact" },
];

const SECONDARY_NAV = [
  { href: "/rulebook", label: "Rulebook" },
  { href: "/certificates", label: "Verify Certificate" },
  { href: "/register/status", label: "Application Status" },
  { href: "/policies", label: "Policies" },
  { href: "/support", label: "Support" },
];

export function PublicRouteShell({
  eyebrow,
  title,
  subtitle,
  hideNav = false,
  children,
}: PublicRouteShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "#FAF9F7",
        color: "#101820",
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      <header
        style={{
          borderBottom: "2px solid #F4510B",
          background: "#FFFFFF",
          padding: "12px 20px",
          boxShadow: "0 4px 12px rgba(16, 24, 32, 0.05)",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <div
          style={{
            maxWidth: 1200,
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
            <IrssplBrandLogo width={132} />
          </Link>

          {!hideNav && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                  aria-expanded={mobileMenuOpen}
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="irsspl-public-mobile-btn"
                  style={{
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 14px",
                    borderRadius: 9999,
                    border: "1px solid #E2E5E7",
                    background: "#FAF9F7",
                    color: "#101820",
                    fontWeight: 700,
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  {mobileMenuOpen ? "Close" : "Menu"}
                </button>
                <Link
                  href="/login"
                  className="irsspl-btn"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    minHeight: 36,
                    padding: "0 18px",
                    borderRadius: 9999,
                    background: "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)",
                    color: "#FFFFFF",
                    textDecoration: "none",
                    fontSize: "0.8rem",
                    fontWeight: 700,
                    boxShadow: "0 6px 18px rgba(244, 81, 11, 0.22)",
                  }}
                >
                  Member Login
                </Link>
              </div>

              <nav
                aria-label="Public portal navigation"
                data-open={mobileMenuOpen ? "true" : "false"}
                className="irsspl-public-nav"
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 6,
                  width: "100%",
                  paddingTop: 8,
                  borderTop: "1px solid #F3F0E8",
                }}
              >
                {[...PRIMARY_NAV, ...SECONDARY_NAV].map((item) => {
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="irsspl-nav-pill"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        minHeight: 32,
                        padding: "5px 12px",
                        borderRadius: 9999,
                        border: isActive ? "1px solid #F4510B" : "1px solid #E2E5E7",
                        background: isActive ? "#FFF0E1" : "#FFFFFF",
                        color: isActive ? "#B73700" : "#303B3B",
                        textDecoration: "none",
                        fontFamily: "'Inter', sans-serif",
                        fontSize: "0.78rem",
                        fontWeight: isActive ? 700 : 600,
                      }}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </>
          )}
        </div>
      </header>

      <main style={{ flex: 1, width: "100%", maxWidth: 1120, margin: "0 auto", padding: "26px 20px 56px", boxSizing: "border-box" }}>
        <section className="irsspl-hero-banner" style={{ marginBottom: 24 }}>
          <svg
            aria-hidden="true"
            viewBox="0 0 600 180"
            style={{
              position: "absolute",
              right: -20,
              top: 0,
              height: "100%",
              width: "auto",
              pointerEvents: "none",
              opacity: 0.25,
            }}
          >
            <path d="M 120 180 Q 280 70 590 25" fill="none" stroke="#F4510B" strokeWidth="4" />
            <path d="M 220 180 Q 370 100 600 65" fill="none" stroke="#F3F0E8" strokeWidth="2" opacity="0.6" />
          </svg>
          <div style={{ position: "relative", zIndex: 1 }}>
            {eyebrow ? (
              <div
                style={{
                  display: "inline-block",
                  padding: "4px 12px",
                  borderRadius: 9999,
                  background: "rgba(244, 81, 11, 0.2)",
                  border: "1px solid rgba(255, 109, 0, 0.45)",
                  fontFamily: "'Manrope', 'Inter', sans-serif",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: "#FFB38A",
                  marginBottom: 10,
                }}
              >
                {eyebrow}
              </div>
            ) : null}
            <h1
              style={{
                fontFamily: "'Barlow Condensed', 'Manrope', sans-serif",
                fontSize: "clamp(2.1rem, 4.2vw, 3.2rem)",
                fontWeight: 900,
                lineHeight: 1.02,
                letterSpacing: "-0.01em",
                margin: subtitle ? "0 0 10px" : 0,
                color: "#FFFFFF",
              }}
            >
              {title}
            </h1>
            {subtitle ? (
              <p style={{ margin: 0, fontSize: "0.96rem", lineHeight: 1.55, color: "#E2E5E7", maxWidth: 720 }}>
                {subtitle}
              </p>
            ) : null}
          </div>
        </section>

        {children}
      </main>

      <footer
        style={{
          background: "linear-gradient(145deg, #14282E 0%, #303B3B 100%)",
          color: "#E2E5E7",
          borderTop: "3px solid #F4510B",
          padding: "24px 20px",
        }}
      >
        <div
          style={{
            maxWidth: 1120,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 14,
            fontSize: "0.82rem",
          }}
        >
          <div>
            <strong style={{ color: "#FFFFFF" }}>IRSSPL</strong> · Indian Roller Speed Skating Premier League
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
            {[
              { href: "/rulebook", label: "Rulebook" },
              { href: "/policies", label: "Policies" },
              { href: "/certificates", label: "Verify Certificate" },
              { href: "/support", label: "Support" },
              { href: "/login", label: "Member Login" },
            ].map((l) => (
              <Link key={l.href} href={l.href} style={{ color: "#F3F0E8", textDecoration: "none", fontWeight: 600 }}>
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

export const cardStyle: React.CSSProperties = {
  background: "#FFFFFF",
  borderRadius: 20,
  padding: "22px",
  border: "1px solid #E2E5E7",
  boxShadow: "0 4px 12px rgba(16, 24, 32, 0.05), 0 12px 28px rgba(16, 24, 32, 0.06)",
  color: "#101820",
};

export const inputStyle: React.CSSProperties = {
  width: "100%",
  minHeight: 44,
  padding: "10px 14px",
  borderRadius: 12,
  border: "1px solid #D1D5DB",
  background: "#FFFFFF",
  color: "#101820",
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
  background: "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)",
  color: "#FFFFFF",
  fontFamily: "'Inter', sans-serif",
  fontWeight: 700,
  fontSize: "0.88rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  boxShadow: "0 8px 24px rgba(244, 81, 11, 0.18)",
};

export const secondaryBtnStyle: React.CSSProperties = {
  padding: "0 22px",
  height: 44,
  borderRadius: 9999,
  border: "1px solid #303B3B",
  background: "#FFFFFF",
  color: "#101820",
  fontFamily: "'Inter', sans-serif",
  fontWeight: 700,
  fontSize: "0.88rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};
