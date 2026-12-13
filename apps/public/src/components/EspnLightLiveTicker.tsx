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
  const [paused, setPaused] = useState(false);
  const [events, setEvents] = useState<CompetitionItem[]>([]);
  const [tickerIdx, setTickerIdx] = useState(0);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPaused(true);
    }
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
    if (paused) return undefined;
    const timer = window.setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % headlines.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [headlines.length, paused]);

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
            background: "#303B3B",
            border: "1px solid #465454",
            borderRadius: 12,
            padding: 16,
            boxShadow: "0 18px 42px rgba(32, 41, 41, 0.4)",
            color: "#FFFFFF",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottom: "1px solid #465454",
              paddingBottom: 10,
              marginBottom: 12,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: "#F4510B",
                }}
              >
                IRSSPL LIVE HUB
              </div>
              <div
                style={{
                  fontFamily: "'Barlow Condensed', 'Sora', sans-serif",
                  fontSize: "24px",
                  fontWeight: 900,
                  lineHeight: 1.05,
                  color: "#FFFFFF",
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
                border: "1px solid #465454",
                background: "#202929",
                color: "#F3F0E8",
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
                  background: "#202929",
                  border: "1px solid #465454",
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
                      color: "#FFFFFF",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {ev.title}
                  </div>
                  <div style={{ fontSize: "11px", color: "#F3F0E8" }}>
                    {ev.venue || "Official Venue"} · {ev.starts_at ? ev.starts_at.slice(0, 10) : "Scheduled"}
                  </div>
                </div>
                <span
                  style={{
                    background: "#303B3B",
                    border: "1px solid #F4510B",
                    color: "#FF763D",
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
                height: 34,
                borderRadius: 9999,
                background: "#F4510B",
                color: "#000000",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                textDecoration: "none",
                fontSize: "12px",
                fontWeight: 800,
              }}
            >
              Events &amp; Results
            </Link>
            <Link
              href="/login"
              style={{
                flex: "1 1 120px",
                height: 34,
                borderRadius: 9999,
                border: "1px solid #DDDCD5",
                background: "#FFFFFF",
                color: "#303B3B",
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
                background: "#202929",
                color: "#F3F0E8",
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
                background: "#202929",
                color: "#F3F0E8",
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
                background: "#202929",
                color: "#F3F0E8",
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

      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "calc(100vw - 32px)" }}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            height: 40,
            minWidth: 0,
            padding: "0 14px",
            borderRadius: 9999,
            border: "1px solid #F4510B",
            background: "#303B3B",
            color: "#FFFFFF",
            cursor: "pointer",
            boxShadow: "0 10px 28px rgba(32, 41, 41, 0.35)",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: "#F4510B",
              color: "#000000",
              borderRadius: 9999,
              padding: "3px 9px",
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
              maxWidth: 230,
            }}
          >
            {headlines[tickerIdx]}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? "Resume live ticker" : "Pause live ticker"}
          title={paused ? "Resume ticker" : "Pause ticker"}
          style={{
            width: 36,
            height: 36,
            borderRadius: 9999,
            border: "1px solid #465454",
            background: "#303B3B",
            color: "#F3F0E8",
            fontSize: "12px",
            fontWeight: 700,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {paused ? "▶" : "❚❚"}
        </button>
      </div>
    </div>
  );
}
