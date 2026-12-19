import { useId, useState } from "react";
import type { StudentAnalyticsData } from "@irsspl/shared";
import "./student-performance.css";

type Certificate = { certificate_id: string; certificate_code: string; category: string; medal: string; status: string };
type Mode = "training" | "competition" | "certificates";
type RecordRow = { id: string; label: string; group: string; detail: string; time: number; valid: boolean };

const options: { key: Mode; label: string }[] = [
  { key: "training", label: "Training" },
  { key: "competition", label: "Competition" },
  { key: "certificates", label: "Certificates" },
];
const validTime = (value: number) => Number.isFinite(value) && value > 0;
const seconds = (value: number) => validTime(value) ? (value / 1000).toFixed(2) + " s" : "—";
const titleCase = (value: string) => value.toLowerCase().replace(/[_-]+/g, " ").replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
const unavailableResult = /^(DNF|DNS|DQ|DSQ|INVALID|VOID|REVOKED|DISQUALIFIED|DID_NOT_FINISH|DID_NOT_START)$/i;
const date = new Intl.DateTimeFormat("en-IN", { day:"numeric",month:"short",year:"numeric",timeZone:"UTC" });

function RaceLines({ points, group }: { points: number[]; group: string }) {
  const id = useId();
  const min = Math.min(...points), max = Math.max(...points), span = Math.max(max - min, 100);
  const bottom = min + span;
  const xy = points.map((value, i) => [points.length === 1 ? 240 : 45 + i * 400 / (points.length - 1), 21 + (value - min) * 119 / span]);
  return (
    <svg className="irsspl-performance-plot" viewBox="0 0 468 174" role="img" aria-labelledby={id}>
      <title id={id}>{group + " times, oldest to latest. Fastest: " + seconds(min) + "."}</title>
      {[21, 61, 101, 141].map(y => <path key={y} d={"M45 " + y + "H445"} stroke="#567074" strokeOpacity=".59" vectorEffect="non-scaling-stroke" />)}
      <text x="40" y="25" textAnchor="end">{(min / 1000).toFixed(2)}s</text>
      <text x="40" y="145" textAnchor="end">{(bottom / 1000).toFixed(2)}s</text>
      {points.length > 1 && <polyline points={xy.map(pt => pt.join(",")).join(" ")} fill="none" stroke="#FF8C46" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
      {xy.map(([x,y],i) => <circle key={i} cx={x} cy={y} r="4.5" fill="#FCE8DD" stroke="#C65325" strokeWidth="1.4" />)}
      <text x="45" y="165">{points.length > 1 ? "Older" : ""}</text><text x="445" y="165" textAnchor="end">Latest</text>
    </svg>
  );
}

export function StudentPerformance({ analytics, certificates, loading, onDownload }: {
  analytics: StudentAnalyticsData | null; certificates: Certificate[]; loading: boolean;
  onDownload: (code: string) => Promise<void>;
}) {
  const id = useId();
  const [mode, setMode] = useState<Mode>("training");
  const [groupChoice, setGroupChoice] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);

  const training = (analytics?.training_timings ?? []).map<RecordRow>(row => {
    const stamp = new Date(row.recorded_at);
    return { id: row.timing_id, label: row.session_label, group: row.distance_m + " m", detail: Number.isNaN(stamp.getTime()) ? "" : date.format(stamp), time: row.elapsed_ms, valid: validTime(row.elapsed_ms) };
  });
  const official = (analytics?.official_results ?? []).map<RecordRow>(row => ({
    id: row.result_id, label: row.category, group: row.category, detail: [
      row.position > 0 ? "Place " + row.position : "", row.result_status ? titleCase(row.result_status) : "",
    ].filter(Boolean).join(" · "), time: row.official_time_ms, valid: validTime(row.official_time_ms) && !unavailableResult.test(row.result_status),
  }));
  const rows = mode === "competition" ? official : training;
  const groups = Array.from(new Set(rows.map(r => r.group)));
  const group = groups.includes(groupChoice) ? groupChoice : groups.find(g => rows.some(r => r.group === g && r.valid)) ?? groups[0];
  const visibleRows = rows.filter(r => r.group === group);
  const times = visibleRows.filter(r => r.valid).map(r => r.time);
  const recent = times.slice(0, 12).reverse();
  const fast = times.length ? times.reduce((best, value) => Math.min(best, value), Infinity) : null;
  const empty = loading ? "Loading timing records…" : !analytics ? "Timing records are unavailable. Select Refresh to try again." : mode === "competition" ? "Verified competition times will appear here." : "Recorded stopwatch sessions will appear here.";
  const counts = { training: training.length, competition: official.length, certificates: certificates.length };

  async function download(code: string) {
    if (downloading) return;
    setDownloading(code);
    try { await onDownload(code); }
    finally { setDownloading(null); }
  }

  return (
    <section className="irsspl-performance" aria-label="Performance results board" aria-busy={loading}>
      <div className="irsspl-performance-mode" role="group" aria-label="Performance view">
        {options.map(option => (
          <button key={option.key} type="button" aria-pressed={mode === option.key} onClick={() => { setMode(option.key); setGroupChoice(""); }}>
            {option.label} <span>{loading && !counts[option.key] ? "…" : counts[option.key]}</span>
          </button>
        ))}
      </div>
      {mode === "certificates" ? (
        <div className="irsspl-performance-ledger" aria-labelledby={id + "-certs"}>
          <h3 id={id + "-certs"}>Official certificates</h3>
          {certificates.length ? (
            <ul>
              {certificates.map(cert => <li key={cert.certificate_id}>
                <div><strong>{cert.category}</strong><p>{cert.certificate_code} · {titleCase(cert.medal)} · {titleCase(cert.status)}</p></div>
                <button type="button" className="irsspl-performance-download" disabled={downloading !== null} onClick={() => void download(cert.certificate_code)}>
                  {downloading === cert.certificate_code ? "Downloading…" : "Download PDF"}
                </button>
              </li>)}
            </ul>
          ) : <p>{loading ? "Loading certificates…" : "Certificates appear after final competition results are verified."}</p>}
        </div>
      ) : (
        <>
          <div className="irsspl-performance-stage">
            <div className="irsspl-performance-head">
              <div>
                <p>{mode === "training" ? "Training personal best" : "Competition personal best"}</p>
                <strong>{fast === null ? "—" : seconds(fast)}</strong>
                <span>{group ? group + " · " + visibleRows.length + (visibleRows.length === 1 ? " record" : " records") : "No timings to compare yet"}</span>
              </div>
              {groups.length > 1 && <label className="irsspl-performance-filter">
                <span>{mode === "training" ? "Distance" : "Category"}</span>
                <select value={group} onChange={event => setGroupChoice(event.target.value)}>
                  {groups.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>}
            </div>
            {recent.length ? <><RaceLines points={recent} group={group} /><p className="irsspl-performance-mobile-plot-note" aria-hidden="true">{recent.length > 1 ? "Older to latest · Faster times are higher" : "One time recorded so far"}</p></> : <div className="irsspl-performance-empty">
              <svg width="34" height="34" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 23V9m0 14h21M10 19l6-6 5 3 6-7m-5 0h5v5" />
              </svg>
              <p>{visibleRows.length ? "No comparable times in these records." : empty}</p>
            </div>}
          </div>
          <div className="irsspl-performance-ledger" aria-labelledby={id + "-records"}>
            <h3 id={id + "-records"}>{mode === "training" ? "Stopwatch records" : "Official results"}</h3>
            {visibleRows.length ? <ul>{visibleRows.map(row => <li key={row.id}>
              <div><strong>{row.label}</strong><p>{row.detail}</p></div>
              <span className="irsspl-performance-time">{row.valid ? seconds(row.time) : "—"}</span>
            </li>)}</ul> : <p>{loading ? "Loading…" : "No records to show."}</p>}
          </div>
        </>
      )}
    </section>
  );
}
