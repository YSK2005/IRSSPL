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

  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    const missing: string[] = [];
    function load<T>(request: Promise<T[]>, section: string) {
      return request.catch(() => {
        missing.push(section);
        return [] as T[];
      });
    }
    void Promise.all([
      load(publicContentApi.listCompetitions(), "competitions"),
      load(publicContentApi.listFinalResults(), "results"),
      load(publicContentApi.listRankings("INDIVIDUAL"), "rankings"),
      load(publicContentApi.listRankings("ACADEMY"), "academy standings"),
      load(publicContentApi.listAnnouncements(), "announcements"),
    ]).then(([c, r, rk, ac, an]) => {
      if (!active) return;
      setCompetitions(c);
      setResults(r);
      setRankings(rk);
      setAcademyStandings(ac);
      setAnnouncements(an);
      setFailed(missing);
    });
    return () => { active = false; };
  }, [attempt]);

  function emptyMessage(section: string, message: string) {
    if (!failed) return "Loading...";
    return failed.includes(section) ? "Temporarily unavailable." : message;
  }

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
      eyebrow="Race calendar"
      title="Competitions, Official Results & Rankings"
      subtitle="Members can enter events through the student portal. Visiting athletes can scan the QR code at the venue."
    >
      <div style={{ display: "grid", gap: 20 }}>
        {!!failed?.length && (
          <div role="status" style={{ ...cardStyle, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
            <span>We couldn’t load {failed.join(", ")}.</span>
            <button style={primaryBtnStyle} onClick={() => { setFailed(null); setAttempt(n => n + 1); }}>Try again</button>
          </div>
        )}
        <div style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Upcoming & Published Competitions</h2>
            <div style={{ display: "flex", gap: 10 }}>
              <a
                href={getPortalUrl("student")}
                style={{ ...primaryBtnStyle, textDecoration: "none", fontSize: "0.82rem", padding: "8px 14px" }}
              >
                Member Entry (Student Portal) →
              </a>
              <Link
                href="/login"
                style={{
                  padding: "8px 14px",
                  borderRadius: 999,
                  border: "1.5px solid #E66B35",
                  color: "#5F1D00",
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
              <p style={{ margin: 0, color: "#785747" }}>{emptyMessage("competitions", "No published competitions yet.")}</p>
            ) : (
              competitions.map((c) => (
                <div
                  key={c.event_id}
                  style={{ padding: "10px 14px", borderRadius: 12, background: "#FCF8F5" }}
                >
                  <strong>
                    {c.event_code} — {c.title}
                  </strong>
                  <div style={{ fontSize: "0.84rem", color: "#785747" }}>
                    {c.venue} · Tier: {c.event_tier} · Status: <strong>{c.status}</strong>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
            gap: 20,
          }}
        >
          <div style={cardStyle}>
            <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>Verified Final Results</h2>
            {results.length === 0 ? (
              <p style={{ margin: 0, color: "#785747" }}>{emptyMessage("results", "No finalized results published yet.")}</p>
            ) : (
              results.map((r) => (
                <div
                  key={r.result_id}
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#FCF8F5", marginBottom: 8 }}
                >
                  <strong>
                    #{r.position} {r.athlete_name} ({r.athlete_code})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#785747" }}>
                    {r.category} · {(r.official_time_ms / 1000).toFixed(2)}s · {r.points} pts
                  </div>
                </div>
              ))
            )}
          </div>

          <div style={cardStyle}>
            <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>Academy & Individual Standings</h2>
            {academyStandings.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <strong style={{ fontSize: "0.84rem", color: "#785747" }}>Academy Standings</strong>
                {academyStandings.map((a) => (
                  <div key={a.ranking_id} style={{ fontSize: "0.86rem", marginTop: 4 }}>
                    #{a.rank_position} <strong>{a.subject_name}</strong> · {a.points} pts (G:{a.gold}{" "}
                    S:{a.silver} B:{a.bronze})
                  </div>
                ))}
              </div>
            )}
            {rankings.length === 0 ? (
              <p style={{ margin: 0, color: "#785747" }}>{emptyMessage("rankings", "Rankings appear after final results.")}</p>
            ) : (
              rankings.map((rk) => (
                <div key={rk.ranking_id} style={{ fontSize: "0.86rem", marginTop: 4 }}>
                  #{rk.rank_position} <strong>{rk.subject_name}</strong> ({rk.category}) ·{" "}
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
          {certError && <p style={{ color: "#E66B35", fontWeight: 700 }}>{certError}</p>}
          {certResult && (
            <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: "#FCF8F5" }}>
              <strong>{certResult.valid ? "VALID CERTIFICATE" : `INVALID (${certResult.status})`}</strong>{" "}
              · {certResult.athlete_name} ({certResult.athlete_code}) · {certResult.medal} —{" "}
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
                <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "#785747" }}>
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

