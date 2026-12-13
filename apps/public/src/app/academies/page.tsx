"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { publicCatalogApi, type PublicAcademyDirectoryItem } from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function PublicAcademiesPage() {
  const [academies, setAcademies] = useState<PublicAcademyDirectoryItem[]>([]);
  const [filterCity, setFilterCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicCatalogApi
      .listAcademies()
      .then((rows) => setAcademies(rows))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load academies."))
      .finally(() => setLoading(false));
  }, []);

  const filtered = academies.filter((a) => {
    const q = filterCity.trim().toLowerCase();
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      a.city.toLowerCase().includes(q) ||
      a.district.toLowerCase().includes(q) ||
      a.pin_code.toLowerCase().includes(q)
    );
  });

  return (
    <PublicRouteShell
      eyebrow="FR-ORG Â· Centrally Owned IRSSPL Academies"
      title="Academy Directory"
      subtitle="Explore official IRSSPL roller speed skating academies across Maharashtra, active batch counts, and capacity before applying."
    >
      <div style={{ display: "grid", gap: 18 }}>
        <div style={cardStyle}>
          <input
            aria-label="Filter academies by city, district, name, or PIN"
            placeholder="Filter by city, district, PIN code, or academy name..."
            style={inputStyle}
            value={filterCity}
            onChange={(e) => setFilterCity(e.target.value)}
          />
        </div>

        {error && (
          <div style={{ ...cardStyle, background: "#fef2f2", color: "#F4510B", fontWeight: 600 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={cardStyle}>Loading active IRSSPL academies...</div>
        ) : filtered.length === 0 ? (
          <div style={cardStyle}>No matching academies found.</div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 16,
            }}
          >
            {filtered.map((ac) => (
              <div key={ac.academy_id} style={{ ...cardStyle, display: "grid", gap: 8 }}>
                <div style={{ fontSize: "0.76rem", fontWeight: 700, color: "#536060" }}>
                  {ac.code} Â· {ac.state}
                </div>
                <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{ac.name}</h2>
                <div style={{ fontSize: "0.9rem", color: "#536060" }}>
                  {ac.address}, {ac.city}, {ac.district} â€” {ac.pin_code}
                </div>
                <div style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                  Active Batches: {ac.active_batches_count} Â· Capacity: {ac.capacity} athletes
                </div>
                <div style={{ marginTop: 6 }}>
                  <Link
                    href="/register/student"
                    style={{
                      ...primaryBtnStyle,
                      display: "inline-block",
                      textDecoration: "none",
                      fontSize: "0.84rem",
                      padding: "9px 16px",
                    }}
                  >
                    Apply for This Academy â†’
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PublicRouteShell>
  );
}

