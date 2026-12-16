"use client";

import Link from "next/link";
import { IrssplBrandLogo } from "@irsspl/ui";

const cardBtnStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  textAlign: "center",
  padding: "12px 18px",
  borderRadius: 9999,
  border: "none",
  background: "#F4510B",
  color: "#FFFFFF",
  fontWeight: 700,
  fontSize: "0.94rem",
  textDecoration: "none",
  cursor: "pointer",
};

export default function RegisterSelectionPage() {
  const registerCards = [
    {
      key: "student",
      title: "Student Registration",
      badge: "18+ ATHLETE",
      desc: "Independent registration for athletes aged 18 and above. Get your permanent IRSSPL Student ID and Digital ID.",
      href: "/register/student",
      cta: "Register as Student →",
      bg: "#FFFFFF",
      textColor: "#101820",
      subColor: "#526060",
    },
    {
      key: "parent",
      title: "Parent Registration",
      badge: "UNDER-18 GUARDIAN",
      desc: "Register independently as a Parent or Guardian first, then add your under-18 child(ren) from your dashboard.",
      href: "/register/parent",
      cta: "Register as Parent →",
      bg: "linear-gradient(155deg, #303B3B 0%, #14282E 100%)",
      textColor: "#FFFFFF",
      subColor: "#D1D5DB",
    },
    {
      key: "coach",
      title: "Coach Registration",
      badge: "ACADEMY & LEAGUE",
      desc: "Apply for IRSSPL coaching credentials, submit certifications, and manage assigned academy batches.",
      href: "/register/coach",
      cta: "Register as Coach →",
      bg: "#FFFFFF",
      textColor: "#101820",
      subColor: "#526060",
    },
  ];

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#F3F0E8",
        backgroundImage:
          "linear-gradient(to right, rgba(48, 59, 59, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(48, 59, 59, 0.06) 1px, transparent 1px)",
        backgroundSize: "48px 48px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 24px",
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      <div style={{ marginBottom: 24, textAlign: "center" }}>
        <Link href="/" style={{ textDecoration: "none", display: "inline-block" }}>
          <IrssplBrandLogo variant="light" />
        </Link>
        <h1 style={{ margin: "14px 0 6px", fontSize: "1.8rem", fontWeight: 800, color: "#101820" }}>
          Create Your IRSSPL Account
        </h1>
        <p style={{ margin: 0, fontSize: "0.94rem", color: "#526060" }}>
          Choose Student (18+), Parent (for Under-18), or Coach registration.
        </p>
      </div>

      <div
        style={{
          width: "100%",
          maxWidth: 1020,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 24,
        }}
      >
        {registerCards.map((card) => (
          <div
            key={card.key}
            style={{
              background: card.bg,
              color: card.textColor,
              borderRadius: 20,
              border: "1px solid #DDDCD5",
              boxShadow: "0 14px 34px rgba(16, 24, 32, 0.08)",
              padding: "32px 26px",
              minHeight: 340,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 20,
            }}
          >
            <div style={{ display: "grid", gap: 12 }}>
              <span
                style={{
                  display: "inline-block",
                  width: "fit-content",
                  padding: "5px 12px",
                  borderRadius: 999,
                  background: card.key === "parent" ? "rgba(244, 81, 11, 0.22)" : "#FFF0E1",
                  color: card.key === "parent" ? "#FF8A50" : "#F4510B",
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                }}
              >
                {card.badge}
              </span>
              <h2 style={{ margin: 0, fontSize: "1.45rem", fontWeight: 800 }}>{card.title}</h2>
              <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.6, color: card.subColor }}>
                {card.desc}
              </p>
            </div>

            <div style={{ display: "grid", gap: 12 }}>
              <Link href={card.href} style={cardBtnStyle}>
                {card.cta}
              </Link>
              <div style={{ textAlign: "center", fontSize: "0.82rem" }}>
                <Link
                  href="/login"
                  style={{
                    color: card.key === "parent" ? "#FF8A50" : "#B73700",
                    fontWeight: 700,
                    textDecoration: "none",
                  }}
                >
                  Already registered? Sign In
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
