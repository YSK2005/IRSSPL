"use client";

import Link from "next/link";
import {
  PublicRouteShell,
  cardStyle,
  primaryBtnStyle,
  secondaryBtnStyle,
} from "../../components/PublicRouteShell";

const PILLARS = [
  {
    title: "Vision & Mission",
    body: "Build India's premier merit-based roller speed skating league combining standardized academy training, strict safeguarding, verified timing integrity, and digital-first athlete credentials.",
  },
  {
    title: "Centrally Governed Academies",
    body: "All IRSSPL academies operate under unified infrastructure safety checklists, capacity tracking, and certified coaching oversight with seamless athlete transfer portability.",
  },
  {
    title: "Zero-Auction Merit League",
    body: "Squad rosters are selected strictly through coach trial evaluations and verified competition timing records — never player auctions or commercial drafts.",
  },
  {
    title: "Bring Your Own Coach & Open Events",
    body: "Athletes competing in open IRSSPL meets may declare an accredited internal or external coach for an event without altering primary academy affiliation.",
  },
];

const DISCIPLINES = [
  {
    name: "Inline Speed Skating",
    details: "Track sprints (300m, 500m, 1000m), elimination races, and road endurance marathons scored under official IRSSPL rulebooks.",
  },
  {
    name: "Quad Speed Skating",
    details: "Age-group foundational & competitive quad track heats with protective-gear verification prior to every check-in.",
  },
  {
    name: "Coach Development & Safeguarding",
    details: "Verified background checks, first-aid preparedness, multi-lane lap telemetry, and structured athlete progression goals.",
  },
];

export default function PublicAboutPage() {
  return (
    <PublicRouteShell
      eyebrow="IRSSPL Governance · About the League"
      title="Indian Roller Speed Skating Premier League"
      subtitle="A centralized, transparent, and athlete-first roller speed skating ecosystem across academy training, state meets, and league seasons."
    >
      <div style={{ display: "grid", gap: 18 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
            gap: 14,
          }}
        >
          {PILLARS.map((item) => (
            <div key={item.title} style={cardStyle}>
              <h2 style={{ margin: "0 0 8px", fontSize: 18, color: "#5F1D00" }}>{item.title}</h2>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "#785747" }}>
                {item.body}
              </p>
            </div>
          ))}
        </div>

        <div style={cardStyle}>
          <h2 style={{ margin: "0 0 12px", fontSize: 18, color: "#5F1D00" }}>
            Training Programmes & Disciplines
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
              gap: 12,
            }}
          >
            {DISCIPLINES.map((d) => (
              <div
                key={d.name}
                style={{
                  border: "1px solid #E7D9D0",
                  borderRadius: 12,
                  padding: 14,
                  background: "#FCF8F5",
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6, color: "#5F1D00" }}>{d.name}</div>
                <div style={{ fontSize: 13.5, lineHeight: 1.5, color: "#785747" }}>
                  {d.details}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
            <Link href="/academies" style={primaryBtnStyle}>
              Explore Academies
            </Link>
            <Link href="/coaches" style={secondaryBtnStyle}>
              Accredited Coaches
            </Link>
            <Link href="/register/student" style={secondaryBtnStyle}>
              Student Registration
            </Link>
          </div>
        </div>
      </div>
    </PublicRouteShell>
  );
}
