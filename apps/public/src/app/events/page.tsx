"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getPortalUrl,
  publicContentApi,
  type CertificateVerifyResponse,
  type CompetitionItem,
  type CompetitionResultItem,
  type PublicAnnouncementItem,
  type RankingSnapshotItem,
} from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function PublicEventsAndResultsPage() {
  const [competitions, setCompetitions] = useState<CompetitionItem[]>([]);
  const [results, setResults] = useState<CompetitionResultItem[]>([]);
  const [rankings, setRankings] = useState<RankingSnapshotItem[]>([]);
  const [academyStandings, setAcademyStandings] = useState<RankingSnapshotItem[]>([]);
  const [announcements, setAnnouncements] = useState<PublicAnnouncementItem[]>([]);
  const [certCode, setCertCode] = useState("");
  const [certResult, setCertResult] = useState<CertificateVerifyResponse | null>(null);
  const [certError, setCertError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      publicContentApi.listCompetitions().catch(() => []),
      publicContentApi.listFinalResults().catch(() => []),
      publicContentApi.listRankings("INDIVIDUAL").catch(() => []),
      publicContentApi.listRankings("ACADEMY").catch(() => []),
      publicContentApi.listAnnouncements().catch(() => []),
    ]).then(([c, r, rk, ac, an]) => {
      setCompetitions(c);
      setResults(r);
      setRankings(rk);
      setAcademyStandings(ac);
      setAnnouncements(an);
    });
  }, []);

  async function handleVerifyCert(e: React.FormEvent) {
    e.preventDefault();
    setCertError(null);
    setCertResult(null);
    try {
      const res = await publicContentApi.verifyCertificate(certCode.trim());
      setCertResult(res);
    } catch (err) {
      setCertError(err instanceof Error ? err.message : "Certificate lookup failed.");
    }
  }

  return (
    <PublicRouteShell
      eyebrow="FR-EVT Â· FR-RES Â· FR-COM"
      title="Competitions, Official Results & Rankings"
      subtitle="Only verified final results, approved competitions, and published announcements appear here. Existing IRSSPL members sign in to enter events; non-IRSSPL athletes use venue QR."
    >
      <div style={{ display: "grid", gap: 20 }}>
        <div style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Upcoming & Published Competitions</h2>
            <div style={{ display: "flex", gap: 10 }}>
              <a
                href={getPortalUrl("student")}
                style={{ ...primaryBtnStyle, textDecoration: "none", fontSize: "0.82rem", padding: "8px 14px" }}
              >
                Member Entry (Student Portal) â†’
              </a>
              <Link
                href="/login"
                style={{
                  padding: "8px 14px",
                  borderRadius: 999,
                  border: "1.5px solid #F4510B",
                  color: "#303B3B",
                  textDecoration: "none",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                }}
              >
                Portal Login
              </Link>
            </div>
          </div>
          <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
            {competitions.length === 0 ? (
              <p style={{ margin: 0, color: "#536060" }}>No published competitions yet.</p>
            ) : (
              competitions.map((c) => (
                <div
                  key={c.event_id}
                  style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8" }}
                >
                  <strong>
                    {c.event_code} â€” {c.title}
                  </strong>
                  <div style={{ fontSize: "0.84rem", color: "#536060" }}>
                    {c.venue} Â· Tier: {c.event_tier} Â· Status: <strong>{c.status}</strong>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 20,
          }}
        >
          <div style={cardStyle}>
            <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>Verified Final Results</h2>
            {results.length === 0 ? (
              <p style={{ margin: 0, color: "#536060" }}>No finalized results published yet.</p>
            ) : (
              results.map((r) => (
                <div
                  key={r.result_id}
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#F3F0E8", marginBottom: 8 }}
                >
                  <strong>
                    #{r.position} {r.athlete_name} ({r.athlete_code})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                    {r.category} Â· {(r.official_time_ms / 1000).toFixed(2)}s Â· {r.points} pts
                  </div>
                </div>
              ))
            )}
          </div>

          <div style={cardStyle}>
            <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>Academy & Individual Standings</h2>
            {academyStandings.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <strong style={{ fontSize: "0.84rem", color: "#536060" }}>Academy Standings</strong>
                {academyStandings.map((a) => (
                  <div key={a.ranking_id} style={{ fontSize: "0.86rem", marginTop: 4 }}>
                    #{a.rank_position} <strong>{a.subject_name}</strong> Â· {a.points} pts (G:{a.gold}{" "}
                    S:{a.silver} B:{a.bronze})
                  </div>
                ))}
              </div>
            )}
            {rankings.length === 0 ? (
              <p style={{ margin: 0, color: "#536060" }}>Rankings appear after final results.</p>
            ) : (
              rankings.map((rk) => (
                <div key={rk.ranking_id} style={{ fontSize: "0.86rem", marginTop: 4 }}>
                  #{rk.rank_position} <strong>{rk.subject_name}</strong> ({rk.category}) Â·{" "}
                  {rk.points} pts
                </div>
              ))
            )}
          </div>
        </div>

        <div style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>Certificate Authenticity Lookup</h2>
          <form onSubmit={handleVerifyCert} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 240px" }}>
              <label style={labelStyle} htmlFor="cert-code-input">
                Certificate Code
              </label>
              <input
                id="cert-code-input"
                required
                style={inputStyle}
                placeholder="e.g. IRSSPL-CERT-123456"
                value={certCode}
                onChange={(e) => setCertCode(e.target.value)}
              />
            </div>
            <div style={{ alignSelf: "flex-end" }}>
              <button type="submit" style={primaryBtnStyle}>
                Verify Certificate
              </button>
            </div>
          </form>
          {certError && <p style={{ color: "#F4510B", fontWeight: 700 }}>{certError}</p>}
          {certResult && (
            <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: "#F3F0E8" }}>
              <strong>{certResult.valid ? "VALID CERTIFICATE" : `INVALID (${certResult.status})`}</strong>{" "}
              Â· {certResult.athlete_name} ({certResult.athlete_code}) Â· {certResult.medal} â€”{" "}
              {certResult.category}
            </div>
          )}
        </div>

        {announcements.length > 0 && (
          <div style={cardStyle}>
            <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>Published Announcements</h2>
            {announcements.map((a) => (
              <div key={a.announcement_id} style={{ marginBottom: 12 }}>
                <strong>
                  [{a.category}] {a.title}
                </strong>
                <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "#536060" }}>
                  {a.summary}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </PublicRouteShell>
  );
}

