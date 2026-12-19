"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState, type ReactNode } from "react";
import { IrssplBrandLogo } from "@irsspl/ui";

interface PublicRouteShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  hideNav?: boolean;
  children: ReactNode;
}

const primary = [
  ["/about","About"], ["/academies","Academies"], ["/coaches","Coaches"],
  ["/events","Events & results"], ["/membership","Membership"],
];
const more = [
  ["/sponsors","Sponsors"], ["/rulebook","Rulebook"], ["/certificates","Verify certificate"],
  ["/register/status","Application status"], ["/spot-register","Venue registration"],
  ["/contact","Contact"], ["/policies","Policies"], ["/support","Support"],
];

export function PublicRouteShell({ eyebrow, title, subtitle, hideNav, children }: PublicRouteShellProps) {
  const pathname = usePathname();
  const [open,setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useId();
  const link = ([href,label]: string[]) => (
    <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
      onClick={() => setOpen(false)}>{label}</Link>
  );
  return (
    <div className="league-public">
      <a href="#public-content" className="league-skip">Skip to content</a>
      <header className="public-header">
        <div className="public-bar">
          <Link href="/" className="league-brand" aria-label="IRSSPL home"><IrssplBrandLogo variant="dark" width={158} /></Link>
          {!hideNav && <nav aria-label="League pages" className="public-main-nav">{primary.map(link)}</nav>}
          {hideNav && pathname.startsWith("/register/") && <Link className="public-change" href="/register">Change role</Link>}
          <div className="public-tools">
            <div className="league-menu" data-simple={hideNav || false}
              onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
              onKeyDown={e => {
                if(e.key === "Escape") { setOpen(false); trigger.current?.focus(); }
              }}>
              <button type="button" ref={trigger} aria-expanded={open} aria-controls={menu}
                onClick={() => setOpen(v => !v)}>
                <span>{hideNav ? "Menu" : "More"}</span><Menu size={19} aria-hidden="true" />
              </button>
              <nav id={menu} hidden={!open} aria-label="All league pages">
                <div className="menu-primary">{primary.map(link)}</div>
                {more.map(link)}
                <Link className="mobile-register" href="/register">Register</Link>
              </nav>
            </div>
            {!hideNav && <Link href="/register" className="public-register">Register</Link>}
            <Link href="/login" className="league-cta">Sign in</Link>
          </div>
        </div>
      </header>
      <main id="public-content">
        <div className="public-intro league-track">
          <div className="public-width">
            <div className="league-kicker">{eyebrow}</div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
        </div>
        <div className="public-width public-body">{children}</div>
      </main>
      <footer className="public-footer"><div className="public-width">
        <Link href="/" aria-label="IRSSPL home"><IrssplBrandLogo width={164} variant="dark"/></Link>
        <nav aria-label="Resources">{more.map(link)}</nav>
      </div></footer>
    </div>
  );
}

export const cardStyle: React.CSSProperties = {
  background: "#FFFFFF",
  borderRadius: 20,
  padding: "clamp(16px, 2.4vw, 26px)",
  border: "1px solid #E7D9D0",
  boxShadow: "var(--shadow-card)",
  color: "#5F1D00",
};

export const inputStyle: React.CSSProperties = {
  width: "100%",
  minHeight: 44,
  padding: "10px 14px",
  borderRadius: 12,
  border: "1px solid var(--border-control)",
  background: "#FFFFFF",
  color: "#5F1D00",
  fontSize: "0.9rem",
  boxSizing: "border-box",
};

export const labelStyle: React.CSSProperties = {
  display: "block",
  fontFamily: "'Inter', sans-serif",
  fontSize: "0.82rem",
  fontWeight: 600,
  color: "#5F1D00",
  marginBottom: 6,
};

export const primaryBtnStyle: React.CSSProperties = {
  padding: "10px 20px",
  minHeight: 44,
  borderRadius: 9999,
  border: "none",
  background: "var(--brand-orange)",
  color: "var(--text-on-primary)",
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
  padding: "10px 20px",
  minHeight: 44,
  borderRadius: 9999,
  border: "1px solid #5F1D00",
  background: "#FFFFFF",
  color: "#5F1D00",
  fontFamily: "'Inter', sans-serif",
  fontWeight: 700,
  fontSize: "0.88rem",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};
