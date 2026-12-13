"use client";

import { useEffect, useState } from "react";
import { publicCatalogApi, type PublicPolicyItem } from "@irsspl/shared";
import { PublicRouteShell, cardStyle } from "../../components/PublicRouteShell";

export default function PublicPoliciesPage() {
  const [policies, setPolicies] = useState<PublicPolicyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicCatalogApi
      .listPolicies()
      .then((rows) => setPolicies(rows))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load policies."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PublicRouteShell
      eyebrow="FR-PRV Â· Privacy, Terms & Child Safeguarding"
      title="Governance Policies"
      subtitle="Published privacy, Aadhaar data-minimization, participation terms, child safeguarding, and optional media consent policies."
    >
      <div style={{ display: "grid", gap: 16 }}>
        {error && (
          <div style={{ ...cardStyle, background: "#fef2f2", color: "#C40018", fontWeight: 600 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={cardStyle}>Loading effective policies...</div>
        ) : policies.length === 0 ? (
          <div style={cardStyle}>No published policies found yet.</div>
        ) : (
          policies.map((p) => (
            <article key={p.policy_version_id} style={cardStyle}>
              <div style={{ fontSize: "0.76rem", fontWeight: 700, color: "#52525B" }}>
                {p.policy_type} Â· {p.version_code} Â· Effective {p.effective_at}
              </div>
              <h2 style={{ margin: "6px 0 8px", fontSize: "1.2rem" }}>{p.title}</h2>
              <p style={{ margin: 0, lineHeight: 1.65, color: "#000000" }}>{p.content}</p>
            </article>
          ))
        )}
      </div>
    </PublicRouteShell>
  );
}

