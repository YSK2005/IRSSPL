"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { publicContentApi, type CompetitionItem } from "@irsspl/shared";

const DEFAULT_HEADLINES = [
  "IRSSPL Speed Skating Circuit — Live Rankings & Race Schedules",
  "Student & Coach Onboarding Open — Digital ID & Verified Academy Placement",
  "Venue QR Spot-Registration Ready for External Athletes & Coaches",
];

export function EspnLightLiveTicker() {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<CompetitionItem[]>([]);
  const [tickerIdx, setTickerIdx] = useState(0);

  useEffect(() => {
    publicContentApi
      .listCompetitions()
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) {
          setEvents(res.slice(0, 3));
        }
      })
      .catch(() => {});
  }, []);

  const headlines =
    events.length > 0
      ? events.map(
          (ev) => `${ev.title} · ${ev.venue || "Official Track"} (${ev.status})`
        )
      : DEFAULT_HEADLINES;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % headlines.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [headlines.length]);

  return (
    <div
      style={{
        position: "fixed",
        left: 16,
        bottom: 16,
        zIndex: 60,
        fontFamily: "'Roboto', 'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      {open && (
        <div
          role="dialog"
          aria-label="IRSSPL Live Sports Hub"
          style={{
            width: "min(360px, calc(100vw - 32px))",
            marginBottom: 10,
            background: "#ffffff",
            border: "1px solid #d9dadd",
            borderRadius: 8,
            padding: 16,
            boxShadow: "0 14px 36px rgba(17, 17, 17, 0.18)",
            color: "#48494a",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottom: "1px solid #e5e7eb",
              paddingBottom: 10,
              marginBottom: 12,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                  color: "#3772df",
                }}
              >
                IRSSPL BROADCAST HUB
              </div>
              <div
                style={{
                  fontFamily: "'Barlow Condensed', 'Ignite Display Condensed', sans-serif",
                  fontSize: "24px",
                  fontWeight: 900,
                  lineHeight: 1.05,
                  color: "#111111",
                }}
              >
                MATCHDAY &amp; PORTALS
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close live hub"
              style={{
                border: "1px solid #d9dadd",
                background: "#edeef0",
                color: "#111111",
                borderRadius: 9999,
                width: 28,
                height: 28,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ×
            </button>
          </div>

          <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
            {(events.length > 0
              ? events
              : [
                  {
                    event_id: "preview-1",
                    event_code: "NAT-2026",
                    title: "National Speed Track Qualifier",
                    venue: "Mumbai Track",
                    event_tier: "NATIONAL",
                    starts_at: "Season 2026",
                    ends_at: "Season 2026",
                    rule_version_code: null,
                    status: "UPCOMING",
                  },
                  {
                    event_id: "preview-2",
                    event_code: "CUP-2026",
                    title: "Inter-Academy Sprint Cup",
                    venue: "Pune Rink",
                    event_tier: "INTER_ACADEMY",
                    starts_at: "Season 2026",
                    ends_at: "Season 2026",
                    rule_version_code: null,
                    status: "OPEN",
                  },
                ]
            ).map((ev) => (
              <div
                key={ev.event_id}
                style={{
                  background: "#edeef0",
                  borderRadius: 8,
                  padding: "10px 12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#111111",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {ev.title}
                  </div>
                  <div style={{ fontSize: "11px", color: "#48494a" }}>
                    {ev.venue || "Official Venue"} · {ev.starts_at ? ev.starts_at.slice(0, 10) : "Scheduled"}
                  </div>
                </div>
                <span
                  style={{
                    background: "#ffffff",
                    border: "1px solid #d9dadd",
                    color: "#3772df",
                    borderRadius: 9999,
                    padding: "4px 10px",
                    fontSize: "10px",
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {ev.status}
                </span>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <Link
              href="/events"
              style={{
                flex: "1 1 140px",
                height: 32,
                borderRadius: 9999,
                background: "#3772df",
                color: "#ffffff",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                textDecoration: "none",
                fontSize: "12px",
                fontWeight: 700,
              }}
            >
              Events &amp; Results
            </Link>
            <Link
              href="/login"
              style={{
                flex: "1 1 120px",
                height: 32,
                borderRadius: 9999,
                border: "1px solid #d9dadd",
                background: "#ffffff",
                color: "#111111",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                textDecoration: "none",
                fontSize: "12px",
                fontWeight: 700,
              }}
            >
              Member Login
            </Link>
            <Link
              href="/academies"
              style={{
                padding: "4px 10px",
                borderRadius: 9999,
                background: "#edeef0",
                color: "#48494a",
                textDecoration: "none",
                fontSize: "11px",
                fontWeight: 600,
              }}
            >
              Academies
            </Link>
            <Link
              href="/register/student"
              style={{
                padding: "4px 10px",
                borderRadius: 9999,
                background: "#edeef0",
                color: "#48494a",
                textDecoration: "none",
                fontSize: "11px",
                fontWeight: 600,
              }}
            >
              Register Athlete
            </Link>
            <Link
              href="/certificates"
              style={{
                padding: "4px 10px",
                borderRadius: 9999,
                background: "#edeef0",
                color: "#48494a",
                textDecoration: "none",
                fontSize: "11px",
                fontWeight: 600,
              }}
            >
              Verify ID
            </Link>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          height: 36,
          maxWidth: "calc(100vw - 32px)",
          padding: "0 14px",
          borderRadius: 9999,
          border: "1px solid #3772df",
          background: "#111111",
          color: "#ffffff",
          cursor: "pointer",
          boxShadow: "0 10px 28px rgba(17, 17, 17, 0.28)",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            background: "#3772df",
            color: "#ffffff",
            borderRadius: 9999,
            padding: "2px 8px",
            fontSize: "10px",
            fontWeight: 800,
            letterSpacing: "0.04em",
            flexShrink: 0,
          }}
        >
          ● LIVE HUB
        </span>
        <span
          style={{
            fontSize: "12px",
            fontWeight: 500,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            maxWidth: 260,
          }}
        >
          {headlines[tickerIdx]}
        </span>
      </button>
    </div>
  );
}
