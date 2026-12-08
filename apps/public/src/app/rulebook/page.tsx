"use client";

import { useEffect, useState } from "react";
import { publicCatalogApi, type PublicRulebooksPayload } from "@irsspl/shared";
import { PublicRouteShell, cardStyle } from "../../components/PublicRouteShell";

export default function PublicRulebookPage() {
  const [data, setData] = useState<PublicRulebooksPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicCatalogApi
      .listRulebooks()
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load rulebooks."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PublicRouteShell
      eyebrow="FR-RES · Sporting Rules & Categories"
      title="Official IRSSPL Rulebook"
      subtitle="Versioned competition scoring rules, heat formats, and centrally managed age/skate category templates."
    >
      <div style={{ display: "grid", gap: 20 }}>
        {error && (
          <div style={{ ...cardStyle, background: "#FDECEC", color: "#7A1C24", fontWeight: 600 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={cardStyle}>Loading published rulebooks...</div>
        ) : (
          <>
            <div style={cardStyle}>
              <h2 style={{ marginTop: 0 }}>Published Rulebook Versions</h2>
              {data && data.rulebooks.length > 0 ? (
                <div style={{ display: "grid", gap: 12 }}>
                  {data.rulebooks.map((rb) => (
                    <div
                      key={rb.rule_version_id}
                      style={{
                        background: "#FAF6F0",
                        padding: 14,
                        borderRadius: 12,
                        border: "1px solid rgba(74, 20, 34, 0.14)",
                      }}
                    >
                      <div style={{ fontWeight: 800 }}>
                        {rb.title} ({rb.version_code})
                      </div>
                      <div style={{ fontSize: "0.86rem", color: "#6B2D3D", marginTop: 4 }}>
                        Discipline: {rb.discipline}
                        {rb.effective_at ? ` · Effective: ${rb.effective_at}` : ""}
                      </div>
                      <div style={{ fontSize: "0.84rem", marginTop: 8 }}>
                        Position Points:{" "}
                        {Object.entries(rb.scoring_rules || {})
                          .map(([pos, pts]) => `#${pos}: ${pts} pts`)
                          .join(" · ") || "Standard placement scoring"}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, color: "#6B2D3D" }}>No published rulebooks yet.</p>
              )}
            </div>

            <div style={cardStyle}>
              <h2 style={{ marginTop: 0 }}>Approved Race Category Templates</h2>
              {data && data.category_templates.length > 0 ? (
                <div style={{ display: "grid", gap: 10 }}>
                  {data.category_templates.map((ct) => (
                    <div
                      key={ct.template_id}
                      style={{
                        background: "#FAF6F0",
                        padding: 12,
                        borderRadius: 10,
                        display: "flex",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 8,
                      }}
                    >
                      <div>
                        <strong>{ct.name}</strong> ({ct.template_code})
                      </div>
                      <div style={{ fontSize: "0.85rem", color: "#6B2D3D", fontWeight: 600 }}>
                        {ct.age_group} · {ct.gender} · {ct.skate_type} · {ct.default_distance_m}m ·{" "}
                        {ct.race_format}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, color: "#6B2D3D" }}>No category templates configured yet.</p>
              )}
            </div>
          </>
        )}
      </div>
    </PublicRouteShell>
  );
}
