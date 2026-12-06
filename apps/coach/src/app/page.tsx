"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  coachApi,
  type AuthUser,
  type CoachAssessmentItem,
  type CoachAttendanceItem,
  type CoachBatchItem,
  type CoachByocItem,
  type CoachOverview,
  type CoachTimingItem,
} from "@irsspl/shared";
import { ProtectedPortalGate } from "@irsspl/ui";

type TabKey = "overview" | "attendance" | "stopwatch" | "assessments" | "byoc";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview & Batches" },
  { key: "attendance", label: "Batch Attendance" },
  { key: "stopwatch", label: "Stopwatch & Laps" },
  { key: "assessments", label: "Assessments" },
  { key: "byoc", label: "BYOC & Event Coaching" },
];

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 11px",
  borderRadius: 10,
  border: "1px solid rgba(74, 20, 34, 0.24)",
  background: "#FAF6F0",
  color: "#4A1422",
  fontSize: "0.9rem",
  boxSizing: "border-box",
};

const btnStyle: React.CSSProperties = {
  padding: "9px 15px",
  borderRadius: 999,
  border: "none",
  background: "#5C1E2E",
  color: "#EFE6D8",
  fontWeight: 700,
  fontSize: "0.84rem",
  cursor: "pointer",
};

function formatCentiseconds(ms: number): string {
  const totalCs = Math.floor(ms / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs).padStart(
    2,
    "0"
  )}`;
}

function CoachWorkspace({ user, token }: { user: AuthUser; token: string }) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<CoachOverview | null>(null);
  const [batches, setBatches] = useState<CoachBatchItem[]>([]);
  const [attendance, setAttendance] = useState<CoachAttendanceItem[]>([]);
  const [timings, setTimings] = useState<CoachTimingItem[]>([]);
  const [assessments, setAssessments] = useState<CoachAssessmentItem[]>([]);
  const [byocList, setByocList] = useState<CoachByocItem[]>([]);

  const [attForm, setAttForm] = useState({
    user_code: "",
    batch_name: "",
    session_date: new Date().toISOString().slice(0, 10),
    status: "PRESENT" as "PRESENT" | "ABSENT" | "LATE",
    notes: "",
  });

  // Monotonic stopwatch state (FR-PER-01)
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<Array<{ lap_number: number; duration_ms: number }>>([]);
  const startRef = useRef<number | null>(null);
  const baseElapsedRef = useRef<number>(0);
  const lastLapMarkRef = useRef<number>(0);

  const [timingMeta, setTimingMeta] = useState({
    athlete_user_code: "",
    session_label: "Track Interval",
    distance_m: 300,
    lap_distance_m: 100,
  });

  const [assessForm, setAssessForm] = useState({
    athlete_user_code: "",
    goal: "",
    feedback: "",
    rating: 8,
  });

  useEffect(() => {
    if (!running) return;
    startRef.current = performance.now();
    const id = window.setInterval(() => {
      if (startRef.current !== null) {
        setElapsedMs(baseElapsedRef.current + (performance.now() - startRef.current));
      }
    }, 30);
    return () => window.clearInterval(id);
  }, [running]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, ba, at, tm, asmt, byoc] = await Promise.all([
        coachApi.overview(token),
        coachApi.listBatches(token),
        coachApi.listAttendance(token),
        coachApi.listTimings(token),
        coachApi.listAssessments(token),
        coachApi.listByoc(token),
      ]);
      setOverview(ov);
      setBatches(ba);
      setAttendance(at);
      setTimings(tm);
      setAssessments(asmt);
      setByocList(byoc);
      if (ba.length > 0 && !attForm.batch_name) {
        setAttForm((prev) => ({ ...prev, batch_name: ba[0].name }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Coach Portal.");
    } finally {
      setLoading(false);
    }
  }, [token, attForm.batch_name]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  function handleStartStop() {
    if (running) {
      if (startRef.current !== null) {
        const total = baseElapsedRef.current + (performance.now() - startRef.current);
        baseElapsedRef.current = total;
        setElapsedMs(total);
      }
      setRunning(false);
    } else {
      setRunning(true);
    }
  }

  function handleLap() {
    const current =
      running && startRef.current !== null
        ? baseElapsedRef.current + (performance.now() - startRef.current)
        : elapsedMs;
    const duration = Math.max(10, Math.round(current - lastLapMarkRef.current));
    lastLapMarkRef.current = current;
    setLaps((prev) => [...prev, { lap_number: prev.length + 1, duration_ms: duration }]);
  }

  function handleResetWatch() {
    setRunning(false);
    baseElapsedRef.current = 0;
    lastLapMarkRef.current = 0;
    startRef.current = null;
    setElapsedMs(0);
    setLaps([]);
  }

  async function handleSaveTiming(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const totalMs = Math.max(10, Math.round(elapsedMs));
    try {
      await coachApi.recordTiming(token, {
        athlete_user_code: timingMeta.athlete_user_code,
        session_label: timingMeta.session_label,
        distance_m: timingMeta.distance_m,
        elapsed_ms: totalMs,
        laps: laps.map((l) => ({ ...l, distance_m: timingMeta.lap_distance_m })),
      });
      setNotice(`Saved training time ${formatCentiseconds(totalMs)} for ${timingMeta.athlete_user_code}.`);
      handleResetWatch();
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save timing.");
    }
  }

  async function handleMarkAttendance(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await coachApi.markAttendance(token, {
        ...attForm,
        notes: attForm.notes.trim() || undefined,
      });
      setNotice(`Attendance marked for ${attForm.user_code}.`);
      setAttForm((prev) => ({ ...prev, user_code: "", notes: "" }));
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark attendance.");
    }
  }

  async function handleCreateAssessment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await coachApi.createAssessment(token, assessForm);
      setNotice(`Assessment saved for ${assessForm.athlete_user_code}.`);
      setAssessForm({ athlete_user_code: "", goal: "", feedback: "", rating: 8 });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save assessment.");
    }
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>Coach Workspace · {user.full_name}</h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "#6B2D3D" }}>
            User ID: <strong>{user.user_code}</strong> · Verification:{" "}
            <strong>{overview?.verification_status || user.status}</strong>
          </p>
        </div>
        <button type="button" onClick={() => void refreshAll()} style={btnStyle}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            style={{
              padding: "8px 14px",
              borderRadius: 999,
              border: "1.5px solid #5C1E2E",
              background: tab === t.key ? "#5C1E2E" : "#FAF6F0",
              color: tab === t.key ? "#EFE6D8" : "#4A1422",
              fontWeight: 700,
              fontSize: "0.82rem",
              cursor: "pointer",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          style={{
            background: "#FDECEC",
            color: "#7A1C24",
            padding: "10px 14px",
            borderRadius: 10,
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          style={{
            background: "#E6F4EA",
            color: "#1E6B3A",
            padding: "10px 14px",
            borderRadius: 10,
            fontWeight: 600,
          }}
        >
          {notice}
        </div>
      )}

      {tab === "overview" && (
        <div style={{ display: "grid", gap: 16 }}>
          {overview && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                gap: 12,
              }}
            >
              {[
                ["Assigned Batches", String(overview.assigned_batches)],
                ["Pending BYOC", String(overview.pending_byoc)],
                ["Assessments Logged", String(overview.assessments_count)],
                ["Verification", overview.verification_status],
              ].map(([k, v]) => (
                <div
                  key={k}
                  style={{
                    background: "#FAF6F0",
                    border: "1px solid rgba(74, 20, 34, 0.16)",
                    borderRadius: 14,
                    padding: 14,
                  }}
                >
                  <div style={{ fontSize: "0.78rem", color: "#6B2D3D", fontWeight: 600 }}>{k}</div>
                  <div style={{ fontSize: "1.35rem", fontWeight: 800, marginTop: 4 }}>{v}</div>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: "grid", gap: 8 }}>
            <h3 style={{ margin: "4px 0", fontSize: "1rem" }}>Assigned Batches</h3>
            {batches.length === 0 ? (
              <p style={{ margin: 0, color: "#6B2D3D" }}>No batches assigned yet.</p>
            ) : (
              batches.map((b) => (
                <div
                  key={b.batch_id}
                  style={{ padding: "12px 14px", borderRadius: 12, background: "#FAF6F0" }}
                >
                  <strong>
                    {b.name} ({b.category})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                    {b.schedule_summary} · Capacity {b.capacity}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "attendance" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleMarkAttendance}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 10,
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Athlete User ID (IRSSPL-ST-...)"
              style={inputStyle}
              value={attForm.user_code}
              onChange={(e) => setAttForm({ ...attForm, user_code: e.target.value })}
            />
            <input
              required
              placeholder="Batch Name"
              style={inputStyle}
              value={attForm.batch_name}
              onChange={(e) => setAttForm({ ...attForm, batch_name: e.target.value })}
            />
            <input
              type="date"
              required
              style={inputStyle}
              value={attForm.session_date}
              onChange={(e) => setAttForm({ ...attForm, session_date: e.target.value })}
            />
            <select
              style={inputStyle}
              value={attForm.status}
              onChange={(e) =>
                setAttForm({
                  ...attForm,
                  status: e.target.value as "PRESENT" | "ABSENT" | "LATE",
                })
              }
            >
              <option value="PRESENT">PRESENT</option>
              <option value="LATE">LATE</option>
              <option value="ABSENT">ABSENT</option>
            </select>
            <button type="submit" style={btnStyle}>
              Mark Attendance
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {attendance.map((a) => (
              <div
                key={a.attendance_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0" }}
              >
                <strong>{a.user_code}</strong> · {a.batch_name} · {a.session_date} ·{" "}
                <strong>{a.status}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "stopwatch" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div
            style={{
              background: "#5C1E2E",
              color: "#EFE6D8",
              padding: 20,
              borderRadius: 16,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ fontSize: "0.78rem", letterSpacing: "0.08em", opacity: 0.85 }}>
              MONOTONIC TRAINING STOPWATCH (CENTISECOND)
            </div>
            <div style={{ fontFamily: "monospace", fontSize: "2.4rem", fontWeight: 800 }}>
              {formatCentiseconds(elapsedMs)}
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleStartStop}
                style={{ ...btnStyle, background: "#EFE6D8", color: "#4A1422" }}
              >
                {running ? "Pause" : "Start"}
              </button>
              <button
                type="button"
                onClick={handleLap}
                style={{ ...btnStyle, background: "#9EA9A0", color: "#4A1422" }}
              >
                Record Lap
              </button>
              <button
                type="button"
                onClick={handleResetWatch}
                style={{
                  ...btnStyle,
                  background: "transparent",
                  border: "1.5px solid #EFE6D8",
                }}
              >
                Reset
              </button>
            </div>
            {laps.length > 0 && (
              <div style={{ fontSize: "0.86rem" }}>
                Laps:{" "}
                {laps.map((l) => `#${l.lap_number}: ${formatCentiseconds(l.duration_ms)}`).join(" | ")}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveTiming}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 10,
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Athlete User ID (IRSSPL-ST-...)"
              style={inputStyle}
              value={timingMeta.athlete_user_code}
              onChange={(e) =>
                setTimingMeta({ ...timingMeta, athlete_user_code: e.target.value })
              }
            />
            <input
              required
              placeholder="Session Label"
              style={inputStyle}
              value={timingMeta.session_label}
              onChange={(e) => setTimingMeta({ ...timingMeta, session_label: e.target.value })}
            />
            <input
              type="number"
              min={10}
              required
              placeholder="Total Distance (m)"
              style={inputStyle}
              value={timingMeta.distance_m}
              onChange={(e) =>
                setTimingMeta({ ...timingMeta, distance_m: Number(e.target.value) || 300 })
              }
            />
            <button type="submit" style={btnStyle}>
              Save Training Time
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {timings.map((t) => (
              <div
                key={t.timing_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0" }}
              >
                <strong>{t.user_code}</strong> · {t.session_label} ({t.distance_m}m) ·{" "}
                <strong>{formatCentiseconds(t.elapsed_ms)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "assessments" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleCreateAssessment}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 10,
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Athlete User ID"
              style={inputStyle}
              value={assessForm.athlete_user_code}
              onChange={(e) =>
                setAssessForm({ ...assessForm, athlete_user_code: e.target.value })
              }
            />
            <input
              required
              placeholder="Training Goal"
              style={inputStyle}
              value={assessForm.goal}
              onChange={(e) => setAssessForm({ ...assessForm, goal: e.target.value })}
            />
            <input
              required
              placeholder="Feedback"
              style={inputStyle}
              value={assessForm.feedback}
              onChange={(e) => setAssessForm({ ...assessForm, feedback: e.target.value })}
            />
            <input
              type="number"
              min={1}
              max={10}
              required
              style={inputStyle}
              value={assessForm.rating}
              onChange={(e) =>
                setAssessForm({ ...assessForm, rating: Number(e.target.value) || 7 })
              }
            />
            <button type="submit" style={btnStyle}>
              Save Assessment
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {assessments.map((a) => (
              <div
                key={a.assessment_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0" }}
              >
                <strong>
                  {a.athlete_user_code} — {a.goal} ({a.rating}/10)
                </strong>
                <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>{a.feedback}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "byoc" && (
        <div style={{ display: "grid", gap: 8 }}>
          {byocList.length === 0 ? (
            <p style={{ margin: 0, color: "#6B2D3D" }}>No BYOC requests assigned to you yet.</p>
          ) : (
            byocList.map((b) => (
              <div
                key={b.entry_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#FAF6F0",
                }}
              >
                <div>
                  <strong>
                    {b.event_code} · {b.athlete_user_code} ({b.category})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                    BYOC Status: <strong>{b.byoc_status}</strong>
                  </div>
                </div>
                {b.byoc_status === "PENDING_COACH" && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void coachApi
                          .respondByoc(token, b.entry_id, "COACH_CONFIRMED")
                          .then(() => refreshAll())
                      }
                    >
                      Confirm BYOC
                    </button>
                    <button
                      type="button"
                      style={{ ...btnStyle, background: "#7A1C24" }}
                      onClick={() =>
                        void coachApi
                          .respondByoc(token, b.entry_id, "DECLINED")
                          .then(() => refreshAll())
                      }
                    >
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function CoachPortalPage() {
  return (
    <ProtectedPortalGate
      portalName="IRSSPL Coach Portal"
      roleLabel="COACH / EXTERNAL COACH"
      expectedRole="COACH"
      subtitle="Sign in with your permanent IRSSPL Coach User ID and password."
    >
      {(user, token) => <CoachWorkspace user={user} token={token} />}
    </ProtectedPortalGate>
  );
}
