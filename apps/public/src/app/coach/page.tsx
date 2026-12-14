"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  bilFinSpnApi,
  coachApi,
  comPrvOffApi,
  membershipApi,
  offlineCacheStore,
  offlineQueueStore,
  safeLeaApi,
  type AuthUser,
  type CoachAssessmentItem,
  type CoachAttendanceItem,
  type CoachBatchItem,
  type CoachByocItem,
  type CoachOverview,
  type CoachTimingItem,
  type LeagueTeamItem,
  type MedicalProfileData,
  type OfflineQueuedOp,
  type SafetyChecklistItem,
  type StudentMembershipDetail,
} from "@irsspl/shared";
import {
  AccountSecurityPanel,
  DigitalIdCardView,
  PerformanceTrendChart,
  ProtectedPortalGate,
  SupportTicketPanel,
} from "@irsspl/ui";

type TabKey =
  | "overview"
  | "membership"
  | "attendance"
  | "stopwatch"
  | "assessments"
  | "safety"
  | "league"
  | "byoc"
  | "offline"
  | "support"
  | "security";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Dashboard & Assigned Batches" },
  { key: "membership", label: "Membership & Digital ID" },
  { key: "attendance", label: "Batch Attendance & Leave" },
  { key: "stopwatch", label: "Multi-athlete Stopwatch & Laps" },
  { key: "assessments", label: "Performance, Analytics & Export" },
  { key: "safety", label: "Safety & Checklists" },
  { key: "league", label: "Trials & League Nominations" },
  { key: "byoc", label: "BYOC & Event Coaching" },
  { key: "offline", label: "Offline Sync & Own Payments" },
  { key: "support", label: "Help & Support" },
  { key: "security", label: "Account Security & Sessions" },
];

const EXTERNAL_RESTRICTED_TABS: TabKey[] = ["overview", "byoc", "support", "security"];

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 11px",
  borderRadius: 10,
  border: "1px solid #DDDCD5",
  background: "#F3F0E8",
  color: "#303B3B",
  fontSize: "0.9rem",
  boxSizing: "border-box",
};

const btnStyle: React.CSSProperties = {
  padding: "9px 15px",
  borderRadius: 999,
  border: "none",
  background: "#F4510B", color: "#000000",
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

function CoachWorkspace({
  user,
  token,
  activeTab,
  onSwitchTab,
}: {
  user: AuthUser;
  token: string;
  activeTab: TabKey;
  onSwitchTab: (next: TabKey) => void;
}) {
  const tab = activeTab;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<CoachOverview | null>(null);
  const [batches, setBatches] = useState<CoachBatchItem[]>([]);
  const [attendance, setAttendance] = useState<CoachAttendanceItem[]>([]);
  const [timings, setTimings] = useState<CoachTimingItem[]>([]);
  const [assessments, setAssessments] = useState<CoachAssessmentItem[]>([]);
  const [byocList, setByocList] = useState<CoachByocItem[]>([]);
  const [coachMembership, setCoachMembership] = useState<StudentMembershipDetail | null>(null);
  const [checklists, setChecklists] = useState<SafetyChecklistItem[]>([]);
  const [teams, setTeams] = useState<LeagueTeamItem[]>([]);
  const [earnings, setEarnings] = useState<
    Array<{
      expense_id: string;
      category: string;
      period_code: string;
      amount_minor: number;
      description: string;
      status: string;
    }>
  >([]);
  const [medQueryCode, setMedQueryCode] = useState("");
  const [medResult, setMedResult] = useState<{
    athlete_user_code: string;
    blood_group: string | null;
    allergies: string | null;
    emergency_contact_name: string;
    emergency_contact_phone: string;
    fitness_declared: boolean;
    clearance_status: string;
    active_restriction_reason?: string | null;
  } | null>(null);
  const [scheduleNoticeForm, setScheduleNoticeForm] = useState({
    batch_id: "",
    notice_type: "RESCHEDULE" as "RESCHEDULE" | "CANCEL" | "SUBSTITUTE_REQUEST",
    session_date: new Date().toISOString().slice(0, 10),
    details: "",
  });
  const [checklistRef, setChecklistRef] = useState("");
  const [nomForm, setNomForm] = useState({
    team_id: "",
    athlete_user_code: "",
    roster_role: "MAIN" as "CAPTAIN" | "MAIN" | "RESERVE",
    trial_score: 90,
    selection_rationale: "",
  });
  const [offlinePending, setOfflinePending] = useState<OfflineQueuedOp[]>([]);
  const [offlineCacheSummary, setOfflineCacheSummary] = useState<string | null>(null);

  const [attForm, setAttForm] = useState({
    user_code: "",
    batch_name: "",
    session_date: new Date().toISOString().slice(0, 10),
    status: "PRESENT" as "PRESENT" | "ABSENT" | "LATE",
    notes: "",
  });

  // Monotonic + crash-recoverable multi-athlete stopwatch state (FR-PER-01)
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<Array<{ lap_number: number; duration_ms: number }>>([]);
  const [laneInput, setLaneInput] = useState("");
  const [lanes, setLanes] = useState<
    Array<{ athlete_user_code: string; finish_ms: number | null; saved: boolean }>
  >([]);
  const startRef = useRef<number | null>(null);
  const baseElapsedRef = useRef<number>(0);
  const lastLapMarkRef = useRef<number>(0);
  const startedEpochRef = useRef<number | null>(null);
  const recoveryKey = `irsspl_stopwatch_recovery_${user.user_code}`;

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
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(recoveryKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        running?: boolean;
        startedAtEpochMs?: number | null;
        accumulatedMs?: number;
        laps?: Array<{ lap_number: number; duration_ms: number }>;
        lanes?: Array<{ athlete_user_code: string; finish_ms: number | null; saved: boolean }>;
      };
      const base = saved.accumulatedMs || 0;
      baseElapsedRef.current = base;
      if (Array.isArray(saved.laps)) {
        setLaps(saved.laps);
        lastLapMarkRef.current = saved.laps.reduce((acc, l) => acc + l.duration_ms, 0);
      }
      if (Array.isArray(saved.lanes)) setLanes(saved.lanes);
      if (saved.running && saved.startedAtEpochMs) {
        const recovered = Math.max(base, base + (Date.now() - saved.startedAtEpochMs));
        baseElapsedRef.current = recovered;
        startedEpochRef.current = Date.now();
        setElapsedMs(recovered);
        setRunning(true);
      } else if (base > 0) {
        setElapsedMs(base);
      }
    } catch {
      // ignore corrupted local recovery state
    }
  }, [recoveryKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        recoveryKey,
        JSON.stringify({
          running,
          startedAtEpochMs: startedEpochRef.current,
          accumulatedMs: baseElapsedRef.current,
          laps,
          lanes,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [recoveryKey, running, laps, lanes]);

  useEffect(() => {
    if (!running) return;
    startRef.current = performance.now();
    startedEpochRef.current = Date.now();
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
      const ov = await coachApi.overview(token);
      setOverview(ov);
      if (ov.restricted_mode || user.restricted_mode) {
        const byoc = await coachApi.listByoc(token).catch(() => []);
        setByocList(byoc);
        return;
      }
      const [ba, at, tm, asmt, byoc, mems, chks, tms, earn] = await Promise.all([
        coachApi.listBatches(token).catch(() => []),
        coachApi.listAttendance(token).catch(() => []),
        coachApi.listTimings(token).catch(() => []),
        coachApi.listAssessments(token).catch(() => []),
        coachApi.listByoc(token).catch(() => []),
        membershipApi.listMemberships(token).catch(() => []),
        safeLeaApi.listChecklists(token).catch(() => []),
        safeLeaApi.listTeams(token).catch(() => []),
        bilFinSpnApi.coachEarnings(token).catch(() => []),
      ]);
      setBatches(ba);
      setAttendance(at);
      setTimings(tm);
      setAssessments(asmt);
      setByocList(byoc);
      setCoachMembership(mems[0] || null);
      setChecklists(chks);
      setTeams(tms);
      setEarnings(earn);
      if (tms.length > 0 && !nomForm.team_id) {
        setNomForm((prev) => ({ ...prev, team_id: tms[0].team_id }));
      }
      if (ba.length > 0 && !checklistRef) {
        setChecklistRef(ba[0].name);
      }
      if (ba.length > 0 && !attForm.batch_name) {
        setAttForm((prev) => ({ ...prev, batch_name: ba[0].name }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Coach Portal.");
    } finally {
      setLoading(false);
    }
  }, [token, attForm.batch_name, nomForm.team_id, checklistRef, user.restricted_mode]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    void offlineQueueStore.list(user.user_code).then((items) => setOfflinePending(items));
    void offlineCacheStore
      .get<{ batches: unknown[]; competitions: unknown[] }>(`bootstrap:${user.user_code}`)
      .then((cached) => {
        if (cached) {
          setOfflineCacheSummary(
            `${cached.value.batches.length} batches & ${cached.value.competitions.length} events cached (${cached.updated_at})`
          );
        }
      });
  }, [user.user_code]);

  function handleStartStop() {
    if (running) {
      if (startRef.current !== null) {
        const total = baseElapsedRef.current + (performance.now() - startRef.current);
        baseElapsedRef.current = total;
        setElapsedMs(total);
      }
      startedEpochRef.current = null;
      setRunning(false);
    } else {
      startedEpochRef.current = Date.now();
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
    startedEpochRef.current = null;
    setElapsedMs(0);
    setLaps([]);
    setLanes([]);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(recoveryKey);
    }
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
          <h2
            style={{
              margin: 0,
              fontFamily: "'Manrope', 'Inter', sans-serif",
              fontSize: "clamp(1.75rem, 2.5vw, 2.2rem)",
              fontWeight: 800,
              letterSpacing: "-0.02em",
              color: "#101820",
            }}
          >
            {user.full_name}
          </h2>
          <p style={{ margin: "4px 0 8px", fontSize: "0.88rem", color: "#526060" }}>
            Coach ID: <strong style={{ color: "#101820" }}>{user.user_code}</strong> · Verification:{" "}
            <strong style={{ color: "#101820" }}>
              {String(overview?.verification_status || user.status)
                .toLowerCase()
                .split("_")
                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(" ")}
            </strong>
          </p>
          <div
            aria-hidden="true"
            style={{
              width: 56,
              height: 4,
              borderRadius: 9999,
              background: "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)",
            }}
          />
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          className="irsspl-btn"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            borderRadius: 9999,
            border: "none",
            background: "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)",
            color: "#FFFFFF",
            padding: "10px 18px",
            fontSize: "0.86rem",
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: "0 8px 24px rgba(244, 81, 11, 0.22)",
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            background: "#fef2f2",
            color: "#F4510B",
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
          {(overview?.restricted_mode || user.restricted_mode) && (
            <div
              style={{
                background: "#FFF4E5",
                color: "#7A4B00",
                padding: "12px 16px",
                borderRadius: 14,
                fontSize: "0.86rem",
                fontWeight: 600,
              }}
            >
              External Coach Restricted Mode (PRD 7.17): Access is scoped to your verified competition
              BYOC confirmations and associated athletes. Internal academy batches and memberships are
              hidden.
            </div>
          )}
          {overview && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))",
                gap: 18,
                alignItems: "stretch",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gridAutoRows: "1fr",
                  gap: 14,
                  height: "100%",
                }}
              >
                {/* A. Orange Performance Card: Assigned Batches */}
                <div className="irsspl-kpi-card irsspl-card-orange" style={{ color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#F4510B", display: "grid", placeItems: "center" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3L2 8l10 5 10-5-10-5z" />
                      <path d="M6 10.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                      {overview.assigned_batches}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#FFF0E1", fontWeight: 600 }}>
                      <span>Assigned Batches</span>
                      <span>Active</span>
                    </div>
                  </div>
                </div>

                {/* B. Dark Sports Card: Verification */}
                <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                    <path d="M 110 120 Q 150 55 210 25" fill="none" stroke="#F4510B" strokeWidth="2.5" />
                  </svg>
                  <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#14282E", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.8rem" }}>
                    ID
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.35rem", fontWeight: 700, lineHeight: 1.15 }}>
                      {String(overview.verification_status).toLowerCase().split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.76rem", color: "#C5CECA", fontWeight: 600 }}>
                      <span>Verification</span>
                      <span>{user.user_code}</span>
                    </div>
                  </div>
                </div>

                {/* C. Clean White Card: Assessments Logged */}
                <div className="irsspl-kpi-card irsspl-card-clean" style={{ position: "relative", overflow: "hidden", color: "#101820", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#FFF0E1", color: "#F4510B", display: "grid", placeItems: "center" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                      {overview.assessments_count}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#526060", fontWeight: 600 }}>
                      <span>Assessments Logged</span>
                      <span>Total</span>
                    </div>
                  </div>
                </div>

                {/* B. Dark Sports Card: Pending BYOC */}
                <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                    <path d="M 105 120 Q 145 55 205 22" fill="none" stroke="#F4510B" strokeWidth="2.5" />
                  </svg>
                  <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#14282E", display: "grid", placeItems: "center" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M8 4h8v5a4 4 0 0 1-8 0V4z" />
                      <path d="M12 13v5M8 20h8" />
                    </svg>
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                      {overview.pending_byoc}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#C5CECA", fontWeight: 600 }}>
                      <span>Pending BYOC</span>
                      <span>Requests</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Card: Coach Operations Overview */}
              <div className="irsspl-card-clean" style={{ padding: 22, display: "grid", gap: 14, alignContent: "space-between" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#101820" }}>
                    Coaching Overview
                  </strong>
                  <button
                    type="button"
                    onClick={() => onSwitchTab("stopwatch")}
                    style={{
                      border: "none",
                      background: "linear-gradient(145deg, #303B3B 0%, #14282E 100%)",
                      color: "#FFFFFF",
                      borderRadius: 10,
                      padding: "8px 14px",
                      fontSize: "0.8rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Open Stopwatch
                  </button>
                </div>
                <div style={{ display: "grid", gap: 12 }}>
                  <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                      Assigned Batches: {overview.assigned_batches}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#526060" }}>
                      Manage attendance, training logs, and leave reviews
                    </div>
                  </div>
                  <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                      BYOC Confirmations: {overview.pending_byoc} pending
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#526060" }}>
                      Event-scoped athlete coaching associations
                    </div>
                  </div>
                </div>
                <div style={{ padding: "12px 14px", borderRadius: 12, background: "#FFF0E1", border: "1px solid rgba(244, 81, 11, 0.22)", fontSize: "0.82rem", color: "#526060" }}>
                  <strong style={{ color: "#B73700" }}>Live Coaching Tip:</strong> Record multi-athlete stopwatch laps and submit skill assessments directly from your assigned batch view.
                </div>
              </div>
            </div>
          )}

          {!overview?.restricted_mode && !user.restricted_mode && (
            <div style={{ display: "grid", gap: 8 }}>
              <h3 style={{ margin: "4px 0", fontSize: "1rem" }}>Assigned Batches</h3>
              {batches.length === 0 ? (
                <p style={{ margin: 0, color: "#536060" }}>
                  {overview?.account_status !== "ACTIVE"
                    ? "Pending Admin verification: internal batch operations unlock once approved."
                    : "No batches assigned yet."}
                </p>
              ) : (
                batches.map((b) => (
                  <div
                    key={b.batch_id}
                    style={{ padding: "12px 14px", borderRadius: 12, background: "#F3F0E8" }}
                  >
                    <strong>
                      {b.name} ({b.category})
                    </strong>
                    <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                      {b.schedule_summary} · Capacity {b.capacity}
                    </div>
                  </div>
                ))
              )}

              {batches.length > 0 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const targetBatchId = scheduleNoticeForm.batch_id || batches[0]?.batch_id;
                    if (!targetBatchId) return;
                    setError(null);
                    setNotice(null);
                    void coachApi
                      .sendBatchScheduleNotice(token, targetBatchId, {
                        notice_type: scheduleNoticeForm.notice_type,
                        session_date: scheduleNoticeForm.session_date,
                        details: scheduleNoticeForm.details,
                      })
                      .then((res) => {
                        setNotice(
                          `Schedule notice (${res.notice_type}) sent to ${res.notified_athletes_count} enrolled athlete(s) in ${res.batch_name}.`
                        );
                        setScheduleNoticeForm((prev) => ({ ...prev, details: "" }));
                      })
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : "Failed to notify batch.")
                      );
                  }}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
                    gap: 10,
                    background: "#F3F0E8",
                    padding: 14,
                    borderRadius: 14,
                    marginTop: 6,
                  }}
                >
                  <select
                    style={inputStyle}
                    value={scheduleNoticeForm.batch_id || batches[0]?.batch_id || ""}
                    onChange={(e) =>
                      setScheduleNoticeForm({ ...scheduleNoticeForm, batch_id: e.target.value })
                    }
                  >
                    {batches.map((b) => (
                      <option key={b.batch_id} value={b.batch_id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <select
                    style={inputStyle}
                    value={scheduleNoticeForm.notice_type}
                    onChange={(e) =>
                      setScheduleNoticeForm({
                        ...scheduleNoticeForm,
                        notice_type: e.target.value as
                          | "RESCHEDULE"
                          | "CANCEL"
                          | "SUBSTITUTE_REQUEST",
                      })
                    }
                  >
                    <option value="RESCHEDULE">Reschedule Session</option>
                    <option value="CANCEL">Cancel Session</option>
                    <option value="SUBSTITUTE_REQUEST">Substitute Coach Request</option>
                  </select>
                  <input
                    type="date"
                    required
                    style={inputStyle}
                    value={scheduleNoticeForm.session_date}
                    onChange={(e) =>
                      setScheduleNoticeForm({ ...scheduleNoticeForm, session_date: e.target.value })
                    }
                  />
                  <input
                    required
                    minLength={3}
                    placeholder="Reason / new timing (e.g. Track wet - moved to 18:00)"
                    style={inputStyle}
                    value={scheduleNoticeForm.details}
                    onChange={(e) =>
                      setScheduleNoticeForm({ ...scheduleNoticeForm, details: e.target.value })
                    }
                  />
                  <button type="submit" style={btnStyle}>
                    Send Session Notice
                  </button>
                </form>
              )}
            </div>
          )}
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
              background: "#F3F0E8",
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
                style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8" }}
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
              background: "#F4510B", color: "#000000",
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
                style={{ ...btnStyle, background: "#F3F0E8", color: "#303B3B" }}
              >
                {running ? "Pause" : "Start"}
              </button>
              <button
                type="button"
                onClick={handleLap}
                style={{ ...btnStyle, background: "#F3F0E8", color: "#303B3B" }}
              >
                Record Lap
              </button>
              <button
                type="button"
                onClick={handleResetWatch}
                style={{
                  ...btnStyle,
                  background: "transparent",
                  border: "1.5px solid #F3F0E8",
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

          <div
            style={{
              background: "#F3F0E8",
              padding: 16,
              borderRadius: 14,
              display: "grid",
              gap: 10,
            }}
          >
            <strong>Simultaneous Multi-Athlete Lanes (Crash-Recovered)</strong>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                placeholder="Add Athlete User ID (e.g. IRSSPL-ST-000001)"
                style={{ ...inputStyle, flex: "1 1 220px" }}
                value={laneInput}
                onChange={(e) => setLaneInput(e.target.value)}
              />
              <button
                type="button"
                style={btnStyle}
                onClick={() => {
                  const code = laneInput.trim();
                  if (!code || lanes.some((l) => l.athlete_user_code === code)) return;
                  setLanes((prev) => [...prev, { athlete_user_code: code, finish_ms: null, saved: false }]);
                  setLaneInput("");
                }}
              >
                + Add Lane
              </button>
            </div>
            {lanes.map((lane) => (
              <div
                key={lane.athlete_user_code}
                style={{
                  background: "#FFFFFF",
                  padding: "10px 12px",
                  borderRadius: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{lane.athlete_user_code}</strong>{" "}
                  {lane.finish_ms !== null ? `· ${formatCentiseconds(lane.finish_ms)}` : "· Running/Ready"}
                  {lane.saved ? " (Saved)" : ""}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() => {
                      const snap = Math.max(10, Math.round(elapsedMs));
                      setLanes((prev) =>
                        prev.map((l) =>
                          l.athlete_user_code === lane.athlete_user_code
                            ? { ...l, finish_ms: snap }
                            : l
                        )
                      );
                    }}
                  >
                    Mark Split
                  </button>
                  {lane.finish_ms !== null && !lane.saved && (
                    <button
                      type="button"
                      style={{ ...btnStyle, background: "#22543D" }}
                      onClick={() => {
                        const fin = lane.finish_ms || 1000;
                        void coachApi
                          .recordTiming(token, {
                            athlete_user_code: lane.athlete_user_code,
                            session_label: timingMeta.session_label,
                            distance_m: timingMeta.distance_m,
                            elapsed_ms: fin,
                            laps: laps.map((l) => ({ ...l, distance_m: timingMeta.lap_distance_m })),
                          })
                          .then(() => {
                            setLanes((prev) =>
                              prev.map((l) =>
                                l.athlete_user_code === lane.athlete_user_code
                                  ? { ...l, saved: true }
                                  : l
                              )
                            );
                            setNotice(`Saved lane time for ${lane.athlete_user_code}.`);
                            return refreshAll();
                          })
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Failed to save lane time.")
                          );
                      }}
                    >
                      Save Athlete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSaveTiming}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 10,
              background: "#F3F0E8",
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
                style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8" }}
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
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <strong>Batch Timing Analytics & Reports</strong>
            <button
              type="button"
              style={btnStyle}
              onClick={() => {
                const header = "AthleteCode,SessionLabel,DistanceM,ElapsedMs,RecordedAt\n";
                const csv =
                  header +
                  timings
                    .map(
                      (t) =>
                        `${t.user_code},"${t.session_label.replaceAll('"', '""')}",${t.distance_m},${t.elapsed_ms},${t.recorded_at}`
                    )
                    .join("\n");
                const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "irsspl-coach-timings.csv";
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              Export CSV Report
            </button>
          </div>
          <PerformanceTrendChart
            title="Athlete Training Timing Trend"
            unit="ms"
            points={timings.slice(0, 10).map((t) => ({
              label: t.user_code.slice(-6),
              value: t.elapsed_ms,
              subtitle: `${t.session_label} (${t.distance_m}m)`,
            }))}
          />
          <form
            onSubmit={handleCreateAssessment}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 10,
              background: "#F3F0E8",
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
                style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8" }}
              >
                <strong>
                  {a.athlete_user_code} — {a.goal} ({a.rating}/10)
                </strong>
                <div style={{ fontSize: "0.82rem", color: "#536060" }}>{a.feedback}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "membership" && (
        <div style={{ display: "grid", gap: 16 }}>
          {coachMembership ? (
            <DigitalIdCardView
              membership={coachMembership}
              token={token}
              onError={(msg) => setError(msg)}
            />
          ) : (
            <div style={{ background: "#F3F0E8", padding: 16, borderRadius: 14 }}>
              <strong>No Coach Membership Initiated Yet</strong>
              <p style={{ margin: "6px 0 0", fontSize: "0.86rem", color: "#536060" }}>
                Annual IRSSPL coach membership is activated only after verified payment.
              </p>
            </div>
          )}

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {(!coachMembership || coachMembership.status !== "ACTIVE") && (
              <>
                <button
                  type="button"
                  style={btnStyle}
                  onClick={() =>
                    void membershipApi
                      .initiateMembership(token, {})
                      .then((res) => {
                        setNotice(
                          `Coach membership invoice ${res.invoice_number} created (${res.currency} ${(
                            res.amount_minor / 100
                          ).toFixed(2)}). Pending payment verification.`
                        );
                        return refreshAll();
                      })
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : "Failed to initiate membership.")
                      )
                  }
                >
                  Purchase Annual Coach Membership
                </button>
                {coachMembership?.membership_id && (
                  <button
                    type="button"
                    style={{ ...btnStyle, background: "#8B5E34" }}
                    onClick={() =>
                      void membershipApi
                        .activateMembership(token, coachMembership.membership_id!)
                        .then(() => {
                          setNotice("Coach membership activated and Digital ID issued.");
                          return refreshAll();
                        })
                        .catch((err) =>
                          setError(err instanceof Error ? err.message : "Activation blocked.")
                        )
                    }
                  >
                    Activate After Payment
                  </button>
                )}
              </>
            )}
            {coachMembership?.membership_id && coachMembership.status === "ACTIVE" && (
              <button
                type="button"
                style={btnStyle}
                onClick={() =>
                  void membershipApi
                    .renewMembership(token, coachMembership.membership_id!, {})
                    .then((res) => {
                      setNotice(`Renewal invoice ${res.invoice_number} created.`);
                      return refreshAll();
                    })
                    .catch((err) =>
                      setError(err instanceof Error ? err.message : "Renewal failed.")
                    )
                }
              >
                Renew Coach Membership
              </button>
            )}
          </div>
        </div>
      )}

      {tab === "safety" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void safeLeaApi
                .createChecklist(token, {
                  scope_type: "TRAINING_SESSION",
                  scope_ref: checklistRef || "Default Batch",
                  helmet_ok: true,
                  guards_ok: true,
                  skates_ok: true,
                  track_surface_ok: true,
                  first_aid_kit_ready: true,
                })
                .then(() => {
                  setNotice("Pre-session safety & equipment checklist passed.");
                  return refreshAll();
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Checklist failed."));
            }}
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              background: "#F3F0E8",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Batch or Event Code"
              style={{ ...inputStyle, flex: "1 1 220px" }}
              value={checklistRef}
              onChange={(e) => setChecklistRef(e.target.value)}
            />
            <button type="submit" style={btnStyle}>
              Submit Passed Equipment & Track Checklist
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              void coachApi
                .getEmergencyMedical(token, medQueryCode.trim())
                .then(setMedResult)
                .catch((err) => {
                  setMedResult(null);
                  setError(err instanceof Error ? err.message : "Need-to-know medical lookup denied.");
                });
            }}
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              background: "#F3F0E8",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Assigned Athlete User ID (Need-to-Know Medical Lookup)"
              style={{ ...inputStyle, flex: "1 1 240px" }}
              value={medQueryCode}
              onChange={(e) => setMedQueryCode(e.target.value)}
            />
            <button type="submit" style={btnStyle}>
              View Emergency Medical Info
            </button>
          </form>

          {medResult && (
            <div style={{ padding: 14, borderRadius: 12, background: "#F3F0E8", fontSize: "0.86rem" }}>
              <strong>{medResult.athlete_user_code}</strong> · Clearance:{" "}
              <strong>{medResult.clearance_status}</strong> · Blood Group:{" "}
              <strong>{medResult.blood_group || "N/A"}</strong> · Emergency:{" "}
              <strong>
                {medResult.emergency_contact_name} ({medResult.emergency_contact_phone})
              </strong>
              {medResult.allergies ? ` · Allergies: ${medResult.allergies}` : ""}
              {medResult.active_restriction_reason
                ? ` · Active Restriction: ${medResult.active_restriction_reason}`
                : ""}
            </div>
          )}

          {checklists.map((c) => (
            <div
              key={c.checklist_id}
              style={{ padding: "8px 12px", borderRadius: 10, background: "#F3F0E8", fontSize: "0.84rem" }}
            >
              <strong>{c.scope_ref}</strong> ({c.scope_type}) ·{" "}
              <strong>{c.passed ? "PASSED" : "FAILED"}</strong> · by {c.inspector_user_code}
            </div>
          ))}
        </div>
      )}

      {tab === "league" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!nomForm.team_id) return;
              void safeLeaApi
                .nominateRoster(token, nomForm.team_id, {
                  athlete_user_code: nomForm.athlete_user_code,
                  roster_role: nomForm.roster_role,
                  trial_score: nomForm.trial_score,
                  selection_rationale: nomForm.selection_rationale || undefined,
                })
                .then(() => {
                  setNotice("Athlete nominated for team roster (awaiting guardian confirmation).");
                  setNomForm((prev) => ({ ...prev, athlete_user_code: "", selection_rationale: "" }));
                  return refreshAll();
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Nomination failed."));
            }}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 10,
              background: "#F3F0E8",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <select
              required
              style={inputStyle}
              value={nomForm.team_id}
              onChange={(e) => setNomForm({ ...nomForm, team_id: e.target.value })}
            >
              <option value="">Select Academy Team</option>
              {teams.map((tm) => (
                <option key={tm.team_id} value={tm.team_id}>
                  {tm.name} ({tm.category}) — {tm.status}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Athlete User ID (IRSSPL-ST-...)"
              style={inputStyle}
              value={nomForm.athlete_user_code}
              onChange={(e) => setNomForm({ ...nomForm, athlete_user_code: e.target.value })}
            />
            <select
              style={inputStyle}
              value={nomForm.roster_role}
              onChange={(e) =>
                setNomForm({ ...nomForm, roster_role: e.target.value as "CAPTAIN" | "MAIN" | "RESERVE" })
              }
            >
              <option value="MAIN">MAIN</option>
              <option value="CAPTAIN">CAPTAIN</option>
              <option value="RESERVE">RESERVE</option>
            </select>
            <input
              placeholder="Trial score / rationale"
              style={inputStyle}
              value={nomForm.selection_rationale}
              onChange={(e) => setNomForm({ ...nomForm, selection_rationale: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Nominate for Team
            </button>
          </form>
        </div>
      )}

      {tab === "offline" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ background: "#F3F0E8", padding: 16, borderRadius: 14, display: "grid", gap: 10 }}>
            <strong>Offline IndexedDB Sync Queue ({offlinePending.length} pending — survives reload)</strong>
            {offlineCacheSummary && (
              <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                Cached Offline Snapshot: {offlineCacheSummary}
              </div>
            )}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                style={btnStyle}
                onClick={() => {
                  const item: OfflineQueuedOp = {
                    idempotency_key: `off-${Date.now()}`,
                    entity_type: "TIMING_SESSION",
                    payload: {
                      athlete_user_code: timingMeta.athlete_user_code || "IRSSPL-ST-000001",
                      session_label: timingMeta.session_label,
                      distance_m: timingMeta.distance_m,
                      elapsed_ms: Math.max(1000, Math.round(elapsedMs) || 28500),
                    },
                  };
                  void offlineQueueStore.enqueue(user.user_code, item).then(() => {
                    setOfflinePending((prev) => [...prev, item]);
                    setNotice("Queued timing in IndexedDB for offline reload & sync.");
                  });
                }}
              >
                Queue Current Timing Offline
              </button>
              <button
                type="button"
                style={{ ...btnStyle, background: "#8B5E34" }}
                onClick={() => {
                  void Promise.all(
                    offlinePending.map((op) =>
                      comPrvOffApi
                        .submitSyncOperation(token, {
                          device_id: "coach-pwa-browser",
                          ...op,
                        })
                        .then(() => offlineQueueStore.remove(user.user_code, op.idempotency_key))
                    )
                  )
                    .then(() => {
                      setOfflinePending([]);
                      setNotice("Offline IndexedDB queue synced with server.");
                      return refreshAll();
                    })
                    .catch((err) => setError(err instanceof Error ? err.message : "Sync failed."));
                }}
              >
                Flush Offline Queue to Server
              </button>
              <button
                type="button"
                style={{ ...btnStyle, background: "#000000" }}
                onClick={() =>
                  void comPrvOffApi.syncBootstrap(token).then(async (b) => {
                    await offlineCacheStore.put(`bootstrap:${user.user_code}`, b);
                    const msg = `${b.batches.length} batches & ${b.competitions.length} events cached offline`;
                    setOfflineCacheSummary(msg);
                    setNotice(`Bootstrapped ${msg}.`);
                  })
                }
              >
                Refresh Offline Roster Cache
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <strong>My Compensation & Coaching Commissions ({earnings.length})</strong>
            {earnings.map((er) => (
              <div
                key={er.expense_id}
                style={{ padding: "8px 12px", borderRadius: 10, background: "#F3F0E8", fontSize: "0.84rem" }}
              >
                [{er.period_code}] {er.category} · INR {(er.amount_minor / 100).toFixed(2)} ·{" "}
                {er.description} ({er.status})
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "byoc" && (
        <div style={{ display: "grid", gap: 8 }}>
          {byocList.length === 0 ? (
            <p style={{ margin: 0, color: "#536060" }}>No BYOC requests assigned to you yet.</p>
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
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>
                    {b.event_code} · {b.athlete_user_code} ({b.category})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#536060" }}>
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
                      style={{ ...btnStyle, background: "#F4510B" }}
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
      {tab === "support" && <SupportTicketPanel token={token} role={user.role} />}
      {tab === "security" && <AccountSecurityPanel user={user} token={token} />}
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
      navItems={TABS}
      getNavItems={(me) =>
        me.restricted_mode
          ? TABS.filter((t) => EXTERNAL_RESTRICTED_TABS.includes(t.key))
          : TABS
      }
      defaultNavKey="overview"
    >
      {(user, token, activeTab, setActiveNavKey) => (
        <CoachWorkspace user={user} token={token} activeTab={activeTab as TabKey} onSwitchTab={(next) => setActiveNavKey(next)} />
      )}
    </ProtectedPortalGate>
  );
}

