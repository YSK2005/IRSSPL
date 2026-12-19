"use client";

import { useEffect, useState } from "react";
import { publicContentApi, type PublicSponsorItem } from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function PublicSponsorsPage() {
  const [sponsors, setSponsors] = useState<PublicSponsorItem[]>([]);
  const [form, setForm] = useState({
    organization_name: "",
    industry: "",
    contact_name: "",
    contact_email: "",
    contact_phone: "",
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicContentApi
      .listSponsors()
      .then(setSponsors)
      .catch(() => setSponsors([]));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await publicContentApi.submitSponsorEnquiry({
        ...form,
        contact_phone: form.contact_phone.trim() || undefined,
      });
      setNotice(`Enquiry submitted (Ref: ${res.sponsor_id}). Central Admin will review suitability & exclusivity.`);
      setForm({
        organization_name: "",
        industry: "",
        contact_name: "",
        contact_email: "",
        contact_phone: "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit enquiry.");
    }
  }

  return (
    <PublicRouteShell
      eyebrow="Official League & Academy Partners"
      title="Sponsorship & Advertising"
      subtitle="Child-safe, Super Admin-approved league and event sponsorships. Targeted advertising to minors and private athlete data sharing are strictly prohibited."
    >
      <div style={{ display: "grid", gap: 20 }}>
        <div style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: "1.2rem" }}>Active Official Sponsors</h2>
          {sponsors.length === 0 ? (
            <p style={{ margin: 0, color: "#785747" }}>
              No active public sponsor placements yet. Submit an enquiry below.
            </p>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {sponsors.map((s) => (
                <div
                  key={s.contract_code}
                  style={{ padding: 14, borderRadius: 12, background: "#FCF8F5" }}
                >
                  <strong>{s.organization_name}</strong> ({s.industry}) · {s.scope_type}:{" "}
                  {s.scope_ref}
                  {s.placements.length > 0 && (
                    <div style={{ fontSize: "0.84rem", color: "#785747", marginTop: 4 }}>
                      Placements: {s.placements.map((p) => `${p.placement} (${p.title})`).join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: "1.2rem" }}>Sponsor Enquiry</h2>
          {error && <p style={{ color: "#E66B35", fontWeight: 700 }}>{error}</p>}
          {notice && <p style={{ color: "#1E6B3A", fontWeight: 700 }}>{notice}</p>}
          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12, maxWidth: 520 }}>
            <div>
              <label htmlFor="sponsor-organization-name" style={labelStyle}>Organization Name</label>
              <input
                id="sponsor-organization-name"
                required
                style={inputStyle}
                value={form.organization_name}
                onChange={(e) => setForm({ ...form, organization_name: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="sponsor-industry" style={labelStyle}>Industry Category (for Exclusivity Review)</label>
              <input
                id="sponsor-industry"
                required
                placeholder="e.g. SKATE_GEAR, SPORTS_NUTRITION"
                style={inputStyle}
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="sponsor-contact-name" style={labelStyle}>Contact Name</label>
              <input
                id="sponsor-contact-name"
                required
                style={inputStyle}
                value={form.contact_name}
                onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="sponsor-contact-email" style={labelStyle}>Contact Email</label>
              <input
                id="sponsor-contact-email"
                required
                type="email"
                style={inputStyle}
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="sponsor-phone" style={labelStyle}>Phone (optional)</label>
              <input
                id="sponsor-phone"
                type="tel"
                autoComplete="tel"
                style={inputStyle}
                value={form.contact_phone}
                onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
              />
            </div>
            <button type="submit" style={primaryBtnStyle}>
              Submit Sponsor Enquiry
            </button>
          </form>
        </div>
      </div>
    </PublicRouteShell>
  );
}

