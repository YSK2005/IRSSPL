"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { publicCatalogApi, type PublicCoachDirectoryItem } from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function PublicCoachesPage() {
  const [coaches, setCoaches] = useState<PublicCoachDirectoryItem[]>([]);
  const [filterText, setFilterText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicCatalogApi
      .listCoaches()
      .then((rows) => setCoaches(rows))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load coaches."))
      .finally(() => setLoading(false));
  }, []);

  const filtered = coaches.filter((c) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.user_code.toLowerCase().includes(q) ||
      c.specialty.toLowerCase().includes(q) ||
      (c.academy_preference || "").toLowerCase().includes(q)
    );
  });

  return (
    <PublicRouteShell
      eyebrow="IRSSPL Coaching Panel · Accredited Directory"
      title="IRSSPL Accredited Coaches"
      subtitle="Browse verified IRSSPL speed skating coaches, specializations, and active training batch assignments (public non-PII directory)."
    >
      <div style={{ display: "grid", gap: 18 }}>
        <div style={cardStyle}>
          <input
            aria-label="Filter coaches by name, ID, specialty, or academy"
            placeholder="Search by coach name, Coach ID, specialty, or academy..."
            style={inputStyle}
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
        </div>

        {loading && <div style={cardStyle}>Loading accredited coaches...</div>}
        {error && (
          <div style={{ ...cardStyle, borderColor: "#D9A8A8", color: "#8B1E24" }}>{error}</div>
        )}
        {!loading && !error && filtered.length === 0 && (
          <div style={cardStyle}>No accredited coaches matched your filter.</div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
            gap: 14,
          }}
        >
          {filtered.map((coach) => (
            <div key={coach.user_code} style={cardStyle}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#B73700" }}>
                {coach.user_code}
              </div>
              <h2 style={{ margin: "4px 0 6px", fontSize: 19, color: "#101820" }}>{coach.full_name}</h2>
              <div style={{ fontSize: 14, color: "#526060", marginBottom: 10 }}>
                <strong>Specialty:</strong> {coach.specialty}
                {coach.experience_years !== null ? ` · ${coach.experience_years} yrs exp.` : ""}
              </div>
              {coach.academy_preference && (
                <div style={{ fontSize: 13.5, color: "#526060", marginBottom: 4 }}>
                  <strong>Academy:</strong> {coach.academy_preference}
                </div>
              )}
              {coach.education && (
                <div style={{ fontSize: 13.5, color: "#526060", marginBottom: 4 }}>
                  <strong>Qualification:</strong> {coach.education}
                </div>
              )}
              {coach.certifications && (
                <div style={{ fontSize: 13.5, color: "#5C4B51", marginBottom: 10 }}>
                  <strong>Certifications:</strong> {coach.certifications}
                </div>
              )}
              <div style={{ fontSize: 13, color: "#2D6A4F", fontWeight: 700, marginBottom: 12 }}>
                Active Assigned Batches: {coach.active_batches_count}
              </div>
              <Link href="/register/coach" style={primaryBtnStyle}>
                Apply as Coach
              </Link>
            </div>
          ))}
        </div>
      </div>
    </PublicRouteShell>
  );
}
