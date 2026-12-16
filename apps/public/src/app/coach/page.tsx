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
  type CoachAssignedStudentItem,
  type CoachAttendanceItem,
  type CoachBatchItem,
  type CoachOverview,
  type CoachTimingItem,
  type CoachWinsResponse,
  type InvoiceItem,
  type LeagueTeamItem,
  type MedicalProfileData,
  type OfflineQueuedOp,
  type SafetyChecklistItem,
  type StudentMembershipDetail,
  type TeamRosterItem,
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
  | "assessments"
  | "safety"
  | "league"
  | "offline"
  | "support"
  | "security";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Dashboard & Assigned Batches" },
  { key: "membership", label: "Membership & Digital ID" },
  { key: "attendance", label: "Batch Attendance & Leave" },
  { key: "assessments", label: "Performance, Analytics & Export" },
  { key: "safety", label: "Safety & Checklists" },
  { key: "league", label: "Trials & League Nominations" },
  { key: "offline", label: "Pay" },
  { key: "support", label: "Help & Support" },
  { key: "security", label: "Account Security & Sessions" },
];

const EXTERNAL_RESTRICTED_TABS: TabKey[] = ["overview", "support", "security"];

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
  const [assignedStudents, setAssignedStudents] = useState<CoachAssignedStudentItem[]>([]);
  const [winsData, setWinsData] = useState<CoachWinsResponse | null>(null);
  const [perfBatchFilter, setPerfBatchFilter] = useState("");
  const [perfMode, setPerfMode] = useState<"training" | "win">("training");
  const [historyYear, setHistoryYear] = useState("");
  const [historyMonth, setHistoryMonth] = useState("");
  const [historyStudent, setHistoryStudent] = useState("");
  const [nomCompetitionId, setNomCompetitionId] = useState("");
  const [manualTimingForm, setManualTimingForm] = useState({
    athlete_user_code: "",
    session_label: "",
    distance_m: 300,
    elapsed_sec: "",
  });
  const [winForm, setWinForm] = useState({
    athlete_user_code: "",
    event_id: "",
    category: "",
    position: 1,
    time_sec: "",
    points: 100,
  });
  const [attendance, setAttendance] = useState<CoachAttendanceItem[]>([]);
  const [timings, setTimings] = useState<CoachTimingItem[]>([]);
  const [assessments, setAssessments] = useState<CoachAssessmentItem[]>([]);
  const [coachMembership, setCoachMembership] = useState<StudentMembershipDetail | null>(null);
  const [checklists, setChecklists] = useState<SafetyChecklistItem[]>([]);
  const [teams, setTeams] = useState<LeagueTeamItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [activeGatewayOrder, setActiveGatewayOrder] = useState<{
    transaction_ref: string;
    invoice_id: string;
    provider: string;
    order_id?: string | null;
    key_id?: string;
    upi_uri?: string;
    amount_minor: number;
    currency: string;
  } | null>(null);

  const loadRazorpayScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  const [teamRosters, setTeamRosters] = useState<Record<string, TeamRosterItem[]>>({});
  const [leagueHistYear, setLeagueHistYear] = useState("");
  const [leagueHistMonth, setLeagueHistMonth] = useState("");
  const [leagueHistBatch, setLeagueHistBatch] = useState("");
  const [leagueHistStudent, setLeagueHistStudent] = useState("");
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
        return;
      }
      const [ba, studs, at, tm, asmt, winsRes, mems, chks, tms, earn, invs] = await Promise.all([
        coachApi.listBatches(token).catch(() => []),
        coachApi.listStudents(token).catch(() => []),
        coachApi.listAttendance(token).catch(() => []),
        coachApi.listTimings(token).catch(() => []),
        coachApi.listAssessments(token).catch(() => []),
        coachApi.listWins(token).catch(() => null),
        membershipApi.listMemberships(token).catch(() => []),
        safeLeaApi.listChecklists(token).catch(() => []),
        safeLeaApi.listTeams(token).catch(() => []),
        bilFinSpnApi.coachEarnings(token).catch(() => []),
        coachApi.listInvoices(token).catch(() => []),
      ]);
      setBatches(ba);
      setAssignedStudents(studs);
      setAttendance(at);
      setTimings(tm);
      setAssessments(asmt);
      setWinsData(winsRes);
      if (winsRes && winsRes.competitions.length > 0 && !winForm.event_id) {
        setWinForm((prev) => ({ ...prev, event_id: winsRes.competitions[0].event_id }));
      }
      if (winsRes && winsRes.competitions.length > 0 && !nomCompetitionId) {
        setNomCompetitionId(winsRes.competitions[0].event_id);
      }
      setCoachMembership(mems[0] || null);
      setChecklists(chks);
      setTeams(tms);
      const rosterEntries = await Promise.all(
        tms.map(async (tm) => [
          tm.team_id,
          await safeLeaApi.listTeamRosters(token, tm.team_id).catch(() => []),
        ] as const)
      );
      setTeamRosters(Object.fromEntries(rosterEntries));
      setEarnings(earn);
      setInvoices(invs);
      if (ba.length > 0 && !attForm.batch_name) {
        setAttForm((prev) => ({ ...prev, batch_name: ba[0].name }));
      }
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

      {tab === "overview" && (() => {
        const memActive = coachMembership?.status === "ACTIVE";
        const accountReviewed = user.status === "ACTIVE" || memActive;
        const formatStatus = (s: string | undefined | null) =>
          String(s || "PENDING")
            .toLowerCase()
            .split("_")
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ");
        const rawMembershipStatus = coachMembership?.status ?? overview?.account_status ?? "PENDING_PAYMENT";
        const onboardingStages: Array<{
          label: string;
          done: boolean;
          statusText: string;
          targetTab: TabKey;
        }> = [
          {
            label: "Registration Completed",
            done: true,
            statusText: "Completed",
            targetTab: "overview",
          },
          {
            label: "Membership Payment",
            done: memActive,
            statusText: memActive ? "Paid" : "Payment Due",
            targetTab: "offline",
          },
          {
            label: "Payment Verification",
            done: memActive,
            statusText: memActive ? "Verified" : "Awaiting Verification",
            targetTab: "offline",
          },
          {
            label: "Account Review",
            done: accountReviewed,
            statusText: accountReviewed ? "Approved" : "Pending Review",
            targetTab: "overview",
          },
          {
            label: "Membership Activated",
            done: memActive,
            statusText: memActive ? "Active" : formatStatus(rawMembershipStatus),
            targetTab: "membership",
          },
        ];
        const showOnboardingTracker = !memActive || user.status === "ACTIVE_LIMITED";
        const attCount = attendance.length;
        const attPresent = attendance.filter((a) => a.status === "PRESENT" || a.status === "LATE").length;
        const attPct = attCount > 0 ? Math.round((attPresent / attCount) * 100) : 0;
        const checklistCount = checklists.length;
        const checklistPct = checklistCount > 0 ? Math.min(100, checklistCount * 25) : 0;
        const assessCount = overview?.assessments_count ?? assessments.length;
        const assessPct = assessCount > 0 ? Math.min(100, assessCount * 20) : 0;

        return (
        <div style={{ display: "grid", gap: 20 }}>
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
              associations. Internal academy batches and memberships are hidden.
            </div>
          )}

          {showOnboardingTracker && (
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 20,
                padding: "16px 20px",
                border: "1px solid #E2E5E7",
                boxShadow: "0 4px 12px rgba(16,24,32,0.05)",
                display: "grid",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <strong style={{ fontSize: "1rem", color: "#101820" }}>
                  Onboarding Progress Tracker
                </strong>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(140px, 1fr))",
                  gap: 8,
                  overflowX: "auto",
                  alignItems: "center",
                }}
              >
                {onboardingStages.map((st, idx) => (
                  <button
                    key={st.label}
                    type="button"
                    title={`Status: ${st.statusText}`}
                    onClick={() => {
                      setNotice(`${idx + 1}. ${st.label}: ${st.statusText}`);
                      onSwitchTab(st.targetTab);
                    }}
                    style={{
                      whiteSpace: "nowrap",
                      textAlign: "center",
                      padding: "8px 10px",
                      borderRadius: 999,
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      background: st.done ? "#DCFCE7" : "#F3F0E8",
                      color: st.done ? "#166534" : "#526060",
                      border: st.done ? "1px solid #86EFAC" : "1px solid #E2E5E7",
                      cursor: "pointer",
                    }}
                  >
                    {idx + 1}. {st.label} {st.done ? "✓" : ""}
                  </button>
                ))}
              </div>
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

                {/* B. Dark Sports Card: Membership */}
                <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                    <path d="M 110 120 Q 150 55 210 25" fill="none" stroke="#F4510B" strokeWidth="2.5" />
                  </svg>
                  <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#14282E", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.8rem" }}>
                    ID
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.35rem", fontWeight: 700, lineHeight: 1.15 }}>
                      {formatStatus(rawMembershipStatus)}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.76rem", color: "#C5CECA", fontWeight: 600 }}>
                      <span>Membership</span>
                      <span>{coachMembership?.card_number || user.user_code}</span>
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
                      <span>{timings.length} laps</span>
                    </div>
                  </div>
                </div>

                {/* B. Dark Sports Card: Training Laps */}
                <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                    <path d="M 105 120 Q 145 55 205 22" fill="none" stroke="#F4510B" strokeWidth="2.5" />
                  </svg>
                  <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#14282E", display: "grid", placeItems: "center" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="13" r="8" />
                      <path d="M12 9v4l2.5 2.5M9 2h6" />
                    </svg>
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                      {timings.length}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#C5CECA", fontWeight: 600 }}>
                      <span>Training Laps</span>
                      <span>{teams.length} teams</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Card: Clean White Progress Overview (matching Student Dashboard) */}
              <div
                className="irsspl-card-clean"
                style={{
                  padding: 22,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#101820" }}>
                    Progress Overview
                  </strong>
                  <button
                    type="button"
                    onClick={() => onSwitchTab("assessments")}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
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
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M18 20V10M12 20V4M6 20v-6" />
                    </svg>
                    View Analytics
                  </button>
                </div>

                <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-evenly", gap: 14 }}>
                  {[
                    { label: "Batch Attendance Logged", pct: attPct, emptyNote: attCount === 0 ? "No sessions yet" : undefined },
                    { label: "Safety Checklists Logged", pct: checklistPct },
                    { label: "Assessments & Logs", pct: assessPct },
                  ].map((bar) => (
                    <div key={bar.label} style={{ display: "grid", gap: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "#526060", fontWeight: 600 }}>
                        <span>{bar.label}</span>
                        <span style={{ color: "#101820", fontWeight: 700 }}>
                          {bar.emptyNote ? `${bar.pct}% · ${bar.emptyNote}` : `${bar.pct}%`}
                        </span>
                      </div>
                      <div style={{ height: 16, borderRadius: 9999, background: "#E2E5E7", overflow: "hidden" }}>
                        {bar.pct > 0 && (
                          <div
                            className="irsspl-progress-fill"
                            style={{
                              width: `${Math.min(100, bar.pct)}%`,
                              height: "100%",
                              borderRadius: 9999,
                              background: "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)",
                            }}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Row: Assigned Batches & Schedule + Quick Overview (matching Student Dashboard) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))",
              gap: 18,
              alignItems: "stretch",
            }}
          >
            <div
              className="irsspl-card-clean"
              style={{
                padding: 22,
                display: "grid",
                gap: 14,
                alignContent: "space-between",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#101820" }}>
                  Assigned Batches
                </strong>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 12px",
                    borderRadius: 9999,
                    background: "#FFF0E1",
                    color: "#B73700",
                    fontSize: "0.78rem",
                    fontWeight: 700,
                  }}
                >
                  {batches.length} assigned
                </span>
              </div>

              {overview?.restricted_mode || user.restricted_mode ? (
                <p style={{ margin: 0, fontSize: "0.86rem", color: "#526060" }}>
                  External Coach mode: contact Admin 2 for competition-scoped athlete assignments.
                </p>
              ) : batches.length === 0 ? (
                <div
                  style={{
                    display: "grid",
                    justifyItems: "center",
                    textAlign: "center",
                    padding: "16px 12px 12px",
                    gap: 8,
                  }}
                >
                  <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                    <circle cx="32" cy="32" r="28" fill="#FFF0E1" />
                    <path d="M22 18h20v11a10 10 0 0 1-20 0V18z" fill="#E2E5E7" stroke="#526060" strokeWidth="2" />
                    <path d="M22 21h-5v4a5 5 0 0 0 5 5M42 21h5v4a5 5 0 0 1-5 5M32 39v8M24 47h16" stroke="#F4510B" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                  <div style={{ fontWeight: 800, fontSize: "1rem", color: "#101820" }}>
                    Your coaching roster starts here.
                  </div>
                  <p style={{ margin: 0, fontSize: "0.84rem", color: "#526060", maxWidth: 320 }}>
                    {overview?.account_status !== "ACTIVE"
                      ? "Pending Admin verification: assigned batches unlock once approved."
                      : "Assigned batches and session schedules will appear here."}
                  </p>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {batches.map((b) => (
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
                  ))}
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
                      gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                      gap: 10,
                      background: "#FAF9F7",
                      border: "1px solid #E2E5E7",
                      padding: 12,
                      borderRadius: 14,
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
                      placeholder="Reason / new timing"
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
                </div>
              )}
            </div>

            <div
              className="irsspl-card-clean"
              style={{
                padding: 22,
                display: "grid",
                gap: 14,
                alignContent: "space-between",
              }}
            >
              <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#101820" }}>
                Quick Overview
              </strong>
              <div style={{ display: "grid", gap: 12 }}>
                <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                    Membership: {formatStatus(rawMembershipStatus)}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#526060" }}>
                    {coachMembership?.card_number || "Digital ID activates after verification"}
                  </div>
                </div>
                <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                    Assigned Batches: {overview?.assigned_batches ?? batches.length}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#526060" }}>
                    Manage attendance, training logs, and leave reviews
                  </div>
                </div>
                <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                    Assessments & Laps: {assessCount} · {timings.length} laps
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#526060" }}>
                    Track athlete skill ratings and stopwatch splits
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => onSwitchTab("membership")}
                  style={{
                    border: "none",
                    borderRadius: 9999,
                    background: "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)",
                    color: "#FFFFFF",
                    padding: "9px 16px",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Digital ID
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchTab("attendance")}
                  style={{
                    border: "1px solid #F4510B",
                    borderRadius: 9999,
                    background: "#FFFFFF",
                    color: "#B73700",
                    padding: "9px 16px",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Attendance
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchTab("assessments")}
                  style={{
                    border: "1px solid #F4510B",
                    borderRadius: 9999,
                    background: "#FFFFFF",
                    color: "#B73700",
                    padding: "9px 16px",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Assessments
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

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
            <select
              required
              style={inputStyle}
              value={attForm.batch_name}
              onChange={(e) =>
                setAttForm({ ...attForm, batch_name: e.target.value, user_code: "" })
              }
            >
              <option value="">
                {batches.length === 0
                  ? "No batches assigned by Admin 1 yet"
                  : "1. Select Assigned Batch"}
              </option>
              {batches.map((b) => (
                <option key={b.batch_id} value={b.name}>
                  {b.name} ({b.category})
                </option>
              ))}
            </select>
            <select
              required
              style={inputStyle}
              value={attForm.user_code}
              onChange={(e) => setAttForm({ ...attForm, user_code: e.target.value })}
            >
              {(() => {
                const filtered = attForm.batch_name
                  ? assignedStudents.filter(
                      (s) => !s.batch_names?.length || s.batch_names.includes(attForm.batch_name)
                    )
                  : assignedStudents;
                return (
                  <>
                    <option value="">
                      {filtered.length === 0
                        ? "No students in this batch yet"
                        : "2. Select Assigned Student"}
                    </option>
                    {filtered.map((s) => (
                      <option key={s.user_code} value={s.user_code}>
                        {s.full_name} ({s.user_code})
                      </option>
                    ))}
                  </>
                );
              })()}
            </select>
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

      {tab === "assessments" && (() => {
        const filteredPerfStudents = perfBatchFilter
          ? assignedStudents.filter(
              (s) => !s.batch_names?.length || s.batch_names.includes(perfBatchFilter)
            )
          : assignedStudents;
        const selectPerfStudent = (code: string) => {
          setManualTimingForm((prev) => ({ ...prev, athlete_user_code: code }));
          setWinForm((prev) => ({ ...prev, athlete_user_code: code }));
          setAssessForm((prev) => ({ ...prev, athlete_user_code: code }));
        };

        return (
        <div style={{ display: "grid", gap: 18 }}>
          {/* Top Mode Toggle: Training or Win */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setPerfMode("training")}
              style={{
                borderRadius: 9999,
                padding: "10px 20px",
                fontSize: "0.86rem",
                fontWeight: 700,
                cursor: "pointer",
                border: perfMode === "training" ? "none" : "1px solid #E2E5E7",
                background:
                  perfMode === "training"
                    ? "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)"
                    : "#FFFFFF",
                color: perfMode === "training" ? "#FFFFFF" : "#303B3B",
              }}
            >
              Training
            </button>
            <button
              type="button"
              onClick={() => setPerfMode("win")}
              style={{
                borderRadius: 9999,
                padding: "10px 20px",
                fontSize: "0.86rem",
                fontWeight: 700,
                cursor: "pointer",
                border: perfMode === "win" ? "none" : "1px solid #E2E5E7",
                background:
                  perfMode === "win"
                    ? "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)"
                    : "#FFFFFF",
                color: perfMode === "win" ? "#FFFFFF" : "#303B3B",
              }}
            >
              Win
            </button>
          </div>

          {perfMode === "training" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const secs = Number(manualTimingForm.elapsed_sec);
                if (!manualTimingForm.athlete_user_code || !Number.isFinite(secs) || secs <= 0) {
                  setError("Select a student and enter a valid time in seconds.");
                  return;
                }
                setError(null);
                setNotice(null);
                const distM = Number(manualTimingForm.distance_m) || 300;
                const elapsedMs = Math.round(secs * 1000);
                void coachApi
                  .recordTiming(token, {
                    athlete_user_code: manualTimingForm.athlete_user_code,
                    session_label: manualTimingForm.session_label.trim(),
                    distance_m: distM,
                    elapsed_ms: elapsedMs,
                    laps: [{ lap_number: 1, duration_ms: elapsedMs, distance_m: distM }],
                  })
                  .then(() => {
                    setNotice("Training timing saved to athlete profile.");
                    setManualTimingForm((prev) => ({ ...prev, session_label: "", elapsed_sec: "" }));
                    return refreshAll();
                  })
                  .catch((err) =>
                    setError(err instanceof Error ? err.message : "Failed to save training data.")
                  );
              }}
              style={{
                display: "grid",
                gap: 10,
                background: "#FFFFFF",
                border: "1px solid #E2E5E7",
                padding: 18,
                borderRadius: 18,
                alignContent: "start",
              }}
            >
              <strong style={{ fontSize: "1rem", color: "#101820" }}>Add Training Data</strong>
              <select
                required
                style={inputStyle}
                value={perfBatchFilter}
                onChange={(e) => {
                  setPerfBatchFilter(e.target.value);
                  setManualTimingForm((prev) => ({ ...prev, athlete_user_code: "" }));
                }}
              >
                <option value="">
                  {batches.length === 0
                    ? "No batches assigned by Admin 1 yet"
                    : "1. Select Assigned Batch"}
                </option>
                {batches.map((b) => (
                  <option key={b.batch_id} value={b.name}>
                    {b.name} ({b.category})
                  </option>
                ))}
              </select>
              <select
                required
                style={inputStyle}
                value={manualTimingForm.athlete_user_code}
                onChange={(e) =>
                  setManualTimingForm({ ...manualTimingForm, athlete_user_code: e.target.value })
                }
              >
                <option value="">
                  {filteredPerfStudents.length === 0
                    ? "No students in this batch yet"
                    : "2. Select Assigned Student"}
                </option>
                {filteredPerfStudents.map((s) => (
                  <option key={s.user_code} value={s.user_code}>
                    {s.full_name} ({s.user_code})
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Session Label (e.g. 500m Time Trial)"
                style={inputStyle}
                value={manualTimingForm.session_label}
                onChange={(e) =>
                  setManualTimingForm({ ...manualTimingForm, session_label: e.target.value })
                }
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <input
                  type="number"
                  min={50}
                  required
                  placeholder="Distance (m)"
                  style={inputStyle}
                  value={manualTimingForm.distance_m}
                  onChange={(e) =>
                    setManualTimingForm({
                      ...manualTimingForm,
                      distance_m: Number(e.target.value) || 300,
                    })
                  }
                />
                <input
                  type="number"
                  step="0.01"
                  min={0.1}
                  required
                  placeholder="Time (seconds, e.g. 28.45)"
                  style={inputStyle}
                  value={manualTimingForm.elapsed_sec}
                  onChange={(e) =>
                    setManualTimingForm({ ...manualTimingForm, elapsed_sec: e.target.value })
                  }
                />
              </div>
              <button type="submit" style={btnStyle}>
                Save Training Data
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const secs = Number(winForm.time_sec);
                if (!winForm.athlete_user_code || !winForm.event_id || !Number.isFinite(secs) || secs <= 0) {
                  setError("Select a student, competition, and enter a valid race time.");
                  return;
                }
                setError(null);
                setNotice(null);
                void coachApi
                  .recordWin(token, {
                    athlete_user_code: winForm.athlete_user_code,
                    event_id: winForm.event_id,
                    category: winForm.category.trim(),
                    position: Number(winForm.position) || 1,
                    official_time_ms: Math.round(secs * 1000),
                    points: Number(winForm.points) || 0,
                  })
                  .then(() => {
                    setNotice("Winning / result record saved to athlete dashboard.");
                    setWinForm((prev) => ({ ...prev, category: "", time_sec: "" }));
                    return refreshAll();
                  })
                  .catch((err) =>
                    setError(err instanceof Error ? err.message : "Failed to save winning data.")
                  );
              }}
              style={{
                display: "grid",
                gap: 10,
                background: "#FFFFFF",
                border: "1px solid #E2E5E7",
                padding: 18,
                borderRadius: 18,
                alignContent: "start",
              }}
            >
              <strong style={{ fontSize: "1rem", color: "#101820" }}>Add Winning / Result Data</strong>
              <select
                required
                style={inputStyle}
                value={perfBatchFilter}
                onChange={(e) => {
                  setPerfBatchFilter(e.target.value);
                  setWinForm((prev) => ({ ...prev, athlete_user_code: "" }));
                }}
              >
                <option value="">
                  {batches.length === 0
                    ? "No batches assigned by Admin 1 yet"
                    : "1. Select Assigned Batch"}
                </option>
                {batches.map((b) => (
                  <option key={b.batch_id} value={b.name}>
                    {b.name} ({b.category})
                  </option>
                ))}
              </select>
              <select
                required
                style={inputStyle}
                value={winForm.athlete_user_code}
                onChange={(e) => setWinForm({ ...winForm, athlete_user_code: e.target.value })}
              >
                <option value="">
                  {filteredPerfStudents.length === 0
                    ? "No students in this batch yet"
                    : "2. Select Assigned Student"}
                </option>
                {filteredPerfStudents.map((s) => (
                  <option key={s.user_code} value={s.user_code}>
                    {s.full_name} ({s.user_code})
                  </option>
                ))}
              </select>
              <select
                required
                style={inputStyle}
                value={winForm.event_id}
                onChange={(e) => setWinForm({ ...winForm, event_id: e.target.value })}
              >
                <option value="">Select Competition</option>
                {(winsData?.competitions ?? []).map((c) => (
                  <option key={c.event_id} value={c.event_id}>
                    {c.event_code} — {c.title}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Category (e.g. 500m Rink Race)"
                style={inputStyle}
                value={winForm.category}
                onChange={(e) => setWinForm({ ...winForm, category: e.target.value })}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Rank (1)"
                  title="Position / Rank"
                  style={inputStyle}
                  value={winForm.position}
                  onChange={(e) =>
                    setWinForm({ ...winForm, position: Number(e.target.value) || 1 })
                  }
                />
                <input
                  type="number"
                  step="0.01"
                  min={0.1}
                  required
                  placeholder="Time (s)"
                  style={inputStyle}
                  value={winForm.time_sec}
                  onChange={(e) => setWinForm({ ...winForm, time_sec: e.target.value })}
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Points"
                  style={inputStyle}
                  value={winForm.points}
                  onChange={(e) =>
                    setWinForm({ ...winForm, points: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <button type="submit" style={btnStyle}>
                Save Win / Result
              </button>
            </form>
          )}

          {/* History by Year & Month for Each Student & Batch */}
          {(() => {
            const studentMap = new Map(assignedStudents.map((s) => [s.user_code, s]));
            const monthNames = [
              "January", "February", "March", "April", "May", "June",
              "July", "August", "September", "October", "November", "December",
            ];
            type HistoryEntry = {
              id: string;
              kind: "TRAINING" | "WIN";
              athlete_code: string;
              athlete_name: string;
              batches: string[];
              dateIso: string;
              year: string;
              month: string;
              title: string;
              detail: string;
            };
            const allEntries: HistoryEntry[] = [];
            for (const t of timings) {
              const dt = new Date(t.recorded_at);
              const valid = !Number.isNaN(dt.getTime());
              const y = valid ? String(dt.getFullYear()) : "Unknown";
              const m = valid ? String(dt.getMonth() + 1).padStart(2, "0") : "00";
              const st = studentMap.get(t.user_code);
              allEntries.push({
                id: `t-${t.timing_id}`,
                kind: "TRAINING",
                athlete_code: t.user_code,
                athlete_name: st?.full_name || t.user_code,
                batches: st?.batch_names || [],
                dateIso: t.recorded_at,
                year: y,
                month: m,
                title: `${t.session_label} (${t.distance_m}m)`,
                detail: `${(t.elapsed_ms / 1000).toFixed(2)}s`,
              });
            }
            for (const w of winsData?.wins ?? []) {
              const rawDate = w.created_at || new Date().toISOString();
              const dt = new Date(rawDate);
              const valid = !Number.isNaN(dt.getTime());
              const y = valid ? String(dt.getFullYear()) : "Unknown";
              const m = valid ? String(dt.getMonth() + 1).padStart(2, "0") : "00";
              const st = studentMap.get(w.athlete_code);
              allEntries.push({
                id: `w-${w.result_id}`,
                kind: "WIN",
                athlete_code: w.athlete_code,
                athlete_name: w.athlete_name || st?.full_name || w.athlete_code,
                batches: st?.batch_names || [],
                dateIso: rawDate,
                year: y,
                month: m,
                title: `#${w.position} · ${w.event_code} (${w.category})`,
                detail: `${(w.official_time_ms / 1000).toFixed(2)}s · ${w.points} pts`,
              });
            }

            const years = Array.from(new Set(allEntries.map((e) => e.year)))
              .filter((y) => y !== "Unknown")
              .sort((a, b) => b.localeCompare(a));

            const filtered = allEntries
              .filter((e) => {
                if (historyYear && e.year !== historyYear) return false;
                if (historyMonth && e.month !== historyMonth) return false;
                if (perfBatchFilter && e.batches.length > 0 && !e.batches.includes(perfBatchFilter))
                  return false;
                if (historyStudent && e.athlete_code !== historyStudent) return false;
                return true;
              })
              .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

            const grouped = new Map<string, HistoryEntry[]>();
            for (const item of filtered) {
              const mIdx = Number(item.month) - 1;
              const label =
                item.year !== "Unknown" && mIdx >= 0 && mIdx < 12
                  ? `${item.year} · ${monthNames[mIdx]}`
                  : "Other";
              const list = grouped.get(label) ?? [];
              list.push(item);
              grouped.set(label, list);
            }

            return (
              <div
                className="irsspl-card-clean"
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E2E5E7",
                  borderRadius: 18,
                  padding: 18,
                  display: "grid",
                  gap: 14,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <strong style={{ fontSize: "1rem", color: "#101820" }}>
                    History by Year & Month ({filtered.length})
                  </strong>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                  <select
                    style={inputStyle}
                    value={historyYear}
                    onChange={(e) => setHistoryYear(e.target.value)}
                  >
                    <option value="">All Years</option>
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <select
                    style={inputStyle}
                    value={historyMonth}
                    onChange={(e) => setHistoryMonth(e.target.value)}
                  >
                    <option value="">All Months</option>
                    {monthNames.map((name, idx) => (
                      <option key={name} value={String(idx + 1).padStart(2, "0")}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    style={inputStyle}
                    value={perfBatchFilter}
                    onChange={(e) => {
                      setPerfBatchFilter(e.target.value);
                      setHistoryStudent("");
                    }}
                  >
                    <option value="">All Batches</option>
                    {batches.map((b) => (
                      <option key={b.batch_id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <select
                    style={inputStyle}
                    value={historyStudent}
                    onChange={(e) => setHistoryStudent(e.target.value)}
                  >
                    <option value="">All Students</option>
                    {filteredPerfStudents.map((s) => (
                      <option key={s.user_code} value={s.user_code}>
                        {s.full_name} ({s.user_code})
                      </option>
                    ))}
                  </select>
                </div>

                {filtered.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "0.86rem", color: "#526060" }}>
                    No training or winning history found for the selected filters.
                  </p>
                ) : (
                  <div style={{ display: "grid", gap: 14 }}>
                    {Array.from(grouped.entries()).map(([groupLabel, items]) => (
                      <div key={groupLabel} style={{ display: "grid", gap: 8 }}>
                        <strong style={{ fontSize: "0.88rem", color: "#B73700" }}>{groupLabel}</strong>
                        {items.map((item) => (
                          <div
                            key={item.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 8,
                              padding: "10px 14px",
                              borderRadius: 12,
                              background: "#F3F0E8",
                              fontSize: "0.85rem",
                            }}
                          >
                            <div>
                              <span
                                style={{
                                  display: "inline-block",
                                  marginRight: 8,
                                  padding: "2px 8px",
                                  borderRadius: 9999,
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  background: item.kind === "WIN" ? "#DCFCE7" : "#FFF0E1",
                                  color: item.kind === "WIN" ? "#166534" : "#B73700",
                                }}
                              >
                                {item.kind}
                              </span>
                              <strong>
                                {item.athlete_name} ({item.athlete_code})
                              </strong>{" "}
                              — {item.title}
                              {item.batches.length > 0 ? ` · ${item.batches.join(", ")}` : ""}
                            </div>
                            <div style={{ fontWeight: 700, color: "#101820" }}>
                              {item.detail} ·{" "}
                              <span style={{ fontWeight: 500, color: "#526060" }}>
                                {new Date(item.dateIso).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
        );
      })()}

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
                    style={{ ...btnStyle, background: "#303B3B", color: "#FFFFFF" }}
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
              const selectedComp = (winsData?.competitions ?? []).find(
                (c) => c.event_id === nomCompetitionId
              );
              const rationaleText = [
                selectedComp ? `Competition: ${selectedComp.event_code} (${selectedComp.title})` : "",
                nomForm.selection_rationale.trim(),
              ]
                .filter(Boolean)
                .join(" · ");
              void safeLeaApi
                .nominateRoster(token, nomForm.team_id, {
                  athlete_user_code: nomForm.athlete_user_code,
                  roster_role: nomForm.roster_role,
                  trial_score: nomForm.trial_score,
                  selection_rationale: rationaleText || undefined,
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
              value={nomCompetitionId}
              onChange={(e) => setNomCompetitionId(e.target.value)}
            >
              <option value="">
                {(winsData?.competitions?.length ?? 0) === 0
                  ? "No competitions available"
                  : "Select Competition"}
              </option>
              {(winsData?.competitions ?? []).map((c) => (
                <option key={c.event_id} value={c.event_id}>
                  {c.event_code} — {c.title}
                </option>
              ))}
            </select>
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
            <select
              required
              style={inputStyle}
              value={nomForm.athlete_user_code}
              onChange={(e) => setNomForm({ ...nomForm, athlete_user_code: e.target.value })}
            >
              <option value="">
                {assignedStudents.length === 0
                  ? "No students assigned by Admin 1 yet"
                  : "Select Assigned Student"}
              </option>
              {assignedStudents.map((s) => (
                <option key={s.user_code} value={s.user_code}>
                  {s.full_name} ({s.user_code})
                </option>
              ))}
            </select>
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

          {(() => {
            const studentMap = new Map(assignedStudents.map((s) => [s.user_code, s]));
            const teamMap = new Map(teams.map((t) => [t.team_id, t]));
            const monthNames = [
              "January", "February", "March", "April", "May", "June",
              "July", "August", "September", "October", "November", "December",
            ];
            const allNoms = Object.entries(teamRosters).flatMap(([tid, list]) => {
              const tm = teamMap.get(tid);
              return list.map((r) => {
                const rawDate = r.created_at || new Date().toISOString();
                const dt = new Date(rawDate);
                const valid = !Number.isNaN(dt.getTime());
                const y = valid ? String(dt.getFullYear()) : "Unknown";
                const m = valid ? String(dt.getMonth() + 1).padStart(2, "0") : "00";
                const st = studentMap.get(r.athlete_user_code);
                return {
                  ...r,
                  teamName: tm ? `${tm.name} (${tm.category})` : tid,
                  athleteName: st?.full_name || r.athlete_user_code,
                  batches: st?.batch_names || [],
                  dateIso: rawDate,
                  year: y,
                  month: m,
                };
              });
            });

            const years = Array.from(new Set(allNoms.map((n) => n.year)))
              .filter((y) => y !== "Unknown")
              .sort((a, b) => b.localeCompare(a));

            const filteredStudentsForLeague = leagueHistBatch
              ? assignedStudents.filter(
                  (s) => !s.batch_names?.length || s.batch_names.includes(leagueHistBatch)
                )
              : assignedStudents;

            const filteredNoms = allNoms
              .filter((n) => {
                if (leagueHistYear && n.year !== leagueHistYear) return false;
                if (leagueHistMonth && n.month !== leagueHistMonth) return false;
                if (leagueHistBatch && n.batches.length > 0 && !n.batches.includes(leagueHistBatch))
                  return false;
                if (leagueHistStudent && n.athlete_user_code !== leagueHistStudent) return false;
                return true;
              })
              .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

            const grouped = new Map<string, typeof filteredNoms>();
            for (const item of filteredNoms) {
              const mIdx = Number(item.month) - 1;
              const label =
                item.year !== "Unknown" && mIdx >= 0 && mIdx < 12
                  ? `${item.year} · ${monthNames[mIdx]}`
                  : "Other";
              const bucket = grouped.get(label) ?? [];
              bucket.push(item);
              grouped.set(label, bucket);
            }

            return (
              <div
                className="irsspl-card-clean"
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E2E5E7",
                  borderRadius: 18,
                  padding: 18,
                  display: "grid",
                  gap: 14,
                }}
              >
                <strong style={{ fontSize: "1rem", color: "#101820" }}>
                  Nomination History by Year & Month ({filteredNoms.length})
                </strong>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                  <select
                    style={inputStyle}
                    value={leagueHistYear}
                    onChange={(e) => setLeagueHistYear(e.target.value)}
                  >
                    <option value="">All Years</option>
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <select
                    style={inputStyle}
                    value={leagueHistMonth}
                    onChange={(e) => setLeagueHistMonth(e.target.value)}
                  >
                    <option value="">All Months</option>
                    {monthNames.map((name, idx) => (
                      <option key={name} value={String(idx + 1).padStart(2, "0")}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    style={inputStyle}
                    value={leagueHistBatch}
                    onChange={(e) => {
                      setLeagueHistBatch(e.target.value);
                      setLeagueHistStudent("");
                    }}
                  >
                    <option value="">All Batches</option>
                    {batches.map((b) => (
                      <option key={b.batch_id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <select
                    style={inputStyle}
                    value={leagueHistStudent}
                    onChange={(e) => setLeagueHistStudent(e.target.value)}
                  >
                    <option value="">All Students</option>
                    {filteredStudentsForLeague.map((s) => (
                      <option key={s.user_code} value={s.user_code}>
                        {s.full_name} ({s.user_code})
                      </option>
                    ))}
                  </select>
                </div>

                {filteredNoms.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "0.86rem", color: "#526060" }}>
                    No nominations found for the selected filters.
                  </p>
                ) : (
                  <div style={{ display: "grid", gap: 14 }}>
                    {Array.from(grouped.entries()).map(([groupLabel, items]) => (
                      <div key={groupLabel} style={{ display: "grid", gap: 8 }}>
                        <strong style={{ fontSize: "0.88rem", color: "#B73700" }}>{groupLabel}</strong>
                        {items.map((n) => (
                          <div
                            key={n.roster_id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 8,
                              padding: "10px 14px",
                              borderRadius: 12,
                              background: "#F3F0E8",
                              fontSize: "0.85rem",
                            }}
                          >
                            <div>
                              <strong>
                                {n.athleteName} ({n.athlete_user_code})
                              </strong>{" "}
                              — {n.teamName} · Role: <strong>{n.roster_role}</strong>
                              {n.batches.length > 0 ? ` · ${n.batches.join(", ")}` : ""}
                              {n.selection_rationale ? ` · ${n.selection_rationale}` : ""}
                            </div>
                            <div style={{ fontWeight: 700, color: "#101820" }}>
                              {n.status} ·{" "}
                              <span style={{ fontWeight: 500, color: "#526060" }}>
                                {new Date(n.dateIso).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {tab === "offline" && (() => {
        const pendingInvoices = invoices.filter((i) => i.status === "PENDING");
        const historyInvoices = invoices.filter((i) => i.status !== "PENDING");

        return (
        <div style={{ display: "grid", gap: 18 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: 18,
              alignItems: "start",
            }}
          >
            {/* Left Side: Pay Box (matching Student Payment Page) */}
            <div
              className="irsspl-card-clean"
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E5E7",
                borderRadius: 18,
                padding: 20,
                display: "grid",
                gap: 14,
              }}
            >
              <strong style={{ fontSize: "1.08rem", color: "#101820" }}>Pay</strong>

              {pendingInvoices.length === 0 ? (
                coachMembership?.status !== "ACTIVE" ? (
                  <div
                    style={{
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "#F3F0E8",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    <div>
                      <strong>Annual IRSSPL Coach Membership</strong>
                      <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                        Membership Status: <strong>{coachMembership?.status ?? "PENDING_PAYMENT"}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={payingInvoiceId === "initiate"}
                      style={{
                        ...btnStyle,
                        opacity: payingInvoiceId === "initiate" ? 0.7 : 1,
                      }}
                      onClick={() => {
                        setError(null);
                        setPayingInvoiceId("initiate");
                        void membershipApi
                          .initiateMembership(token, {})
                          .then(async (initRes) => {
                            await refreshAll();
                            const res = await bilFinSpnApi.createPaymentIntent(token, {
                              invoice_id: initRes.invoice_id,
                              method: "UPI",
                              idempotency_key: `rzp-coach-${initRes.invoice_id}-${Date.now()}`,
                            });
                            const gw = res.gateway_order;
                            if (gw?.provider === "razorpay" && gw.key_id && gw.order_id) {
                              const loaded = await loadRazorpayScript();
                              const RazorpayCtor = (
                                window as unknown as {
                                  Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
                                }
                              ).Razorpay;
                              if (loaded && RazorpayCtor) {
                                const rzp = new RazorpayCtor({
                                  key: gw.key_id,
                                  amount: gw.amount_minor ?? initRes.amount_minor,
                                  currency: gw.currency ?? initRes.currency,
                                  name: "IRSSPL",
                                  description: `Coach Membership (${initRes.invoice_number})`,
                                  order_id: gw.order_id,
                                  prefill: {
                                    name: user.full_name,
                                    email: user.email ?? undefined,
                                  },
                                  theme: { color: "#F4510B" },
                                  handler: (response: {
                                    razorpay_order_id: string;
                                    razorpay_payment_id: string;
                                    razorpay_signature: string;
                                  }) => {
                                    void bilFinSpnApi
                                      .verifyRazorpayPayment(token, {
                                        transaction_ref: res.transaction_ref,
                                        razorpay_order_id: response.razorpay_order_id,
                                        razorpay_payment_id: response.razorpay_payment_id,
                                        razorpay_signature: response.razorpay_signature,
                                      })
                                      .then(() => {
                                        setActiveGatewayOrder(null);
                                        setNotice("Payment verified! Your membership & invoice are now updated.");
                                        return refreshAll();
                                      })
                                      .catch((err) =>
                                        setError(
                                          err instanceof Error
                                            ? err.message
                                            : "Payment verification failed."
                                        )
                                      );
                                  },
                                });
                                rzp.open();
                                return;
                              }
                            }
                            setActiveGatewayOrder({
                              transaction_ref: res.transaction_ref,
                              invoice_id: initRes.invoice_id,
                              provider: gw?.provider ?? "upi-sandbox",
                              order_id: gw?.order_id,
                              key_id: gw?.key_id,
                              upi_uri: gw?.upi_uri,
                              amount_minor: gw?.amount_minor ?? initRes.amount_minor,
                              currency: gw?.currency ?? initRes.currency,
                            });
                            setNotice(
                              gw?.provider === "razorpay"
                                ? `Razorpay Order created (${res.transaction_ref}).`
                                : `Invoice ${initRes.invoice_number} & Sandbox Order created (${res.transaction_ref}). Configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET to launch Razorpay Checkout.`
                            );
                          })
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Payment initiation failed.")
                          )
                          .finally(() => setPayingInvoiceId(null));
                      }}
                    >
                      {payingInvoiceId === "initiate" ? "Opening Checkout..." : "Pay with Razorpay"}
                    </button>
                  </div>
                ) : (
                  <p style={{ margin: 0, color: "#536060", fontSize: "0.9rem" }}>
                    No pending dues to pay.
                  </p>
                )
              ) : (
                pendingInvoices.map((inv) => (
                  <div
                    key={inv.invoice_id}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "#F3F0E8",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    <div>
                      <strong>
                        {inv.invoice_number} — {inv.description}
                      </strong>
                      <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                        {inv.currency} {(inv.amount_minor / 100).toFixed(2)} ·{" "}
                        <strong>{inv.status}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={payingInvoiceId === inv.invoice_id}
                      style={{
                        ...btnStyle,
                        opacity: payingInvoiceId === inv.invoice_id ? 0.7 : 1,
                      }}
                      onClick={() => {
                        setError(null);
                        setPayingInvoiceId(inv.invoice_id);
                        void bilFinSpnApi
                          .createPaymentIntent(token, {
                            invoice_id: inv.invoice_id,
                            method: "UPI",
                            idempotency_key: `rzp-coach-${inv.invoice_id}-${Date.now()}`,
                          })
                          .then(async (res) => {
                            const gw = res.gateway_order;
                            if (gw?.provider === "razorpay" && gw.key_id && gw.order_id) {
                              const loaded = await loadRazorpayScript();
                              const RazorpayCtor = (
                                window as unknown as {
                                  Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
                                }
                              ).Razorpay;
                              if (loaded && RazorpayCtor) {
                                const rzp = new RazorpayCtor({
                                  key: gw.key_id,
                                  amount: gw.amount_minor ?? inv.amount_minor,
                                  currency: gw.currency ?? inv.currency,
                                  name: "IRSSPL",
                                  description: inv.description || inv.invoice_number,
                                  order_id: gw.order_id,
                                  prefill: {
                                    name: user.full_name,
                                    email: user.email ?? undefined,
                                  },
                                  theme: { color: "#F4510B" },
                                  handler: (response: {
                                    razorpay_order_id: string;
                                    razorpay_payment_id: string;
                                    razorpay_signature: string;
                                  }) => {
                                    void bilFinSpnApi
                                      .verifyRazorpayPayment(token, {
                                        transaction_ref: res.transaction_ref,
                                        razorpay_order_id: response.razorpay_order_id,
                                        razorpay_payment_id: response.razorpay_payment_id,
                                        razorpay_signature: response.razorpay_signature,
                                      })
                                      .then(() => {
                                        setActiveGatewayOrder(null);
                                        setNotice("Payment verified! Your membership & invoice are now updated.");
                                        return refreshAll();
                                      })
                                      .catch((err) =>
                                        setError(
                                          err instanceof Error
                                            ? err.message
                                            : "Payment verification failed."
                                        )
                                      );
                                  },
                                });
                                rzp.open();
                                return;
                              }
                            }

                            setActiveGatewayOrder({
                              transaction_ref: res.transaction_ref,
                              invoice_id: inv.invoice_id,
                              provider: gw?.provider ?? "upi-sandbox",
                              order_id: gw?.order_id,
                              key_id: gw?.key_id,
                              upi_uri: gw?.upi_uri,
                              amount_minor: gw?.amount_minor ?? inv.amount_minor,
                              currency: gw?.currency ?? inv.currency,
                            });
                            setNotice(
                              gw?.provider === "razorpay"
                                ? `Razorpay Order created (${res.transaction_ref}).`
                                : `Sandbox order created (${res.transaction_ref}). Configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET to launch Razorpay Checkout.`
                            );
                          })
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Payment intent failed.")
                          )
                          .finally(() => setPayingInvoiceId(null));
                      }}
                    >
                      {payingInvoiceId === inv.invoice_id ? "Opening Checkout..." : "Pay with Razorpay"}
                    </button>
                  </div>
                ))
              )}

              {activeGatewayOrder && (
                <div
                  style={{
                    background: "#FFF0E1",
                    border: "1px solid rgba(244, 81, 11, 0.35)",
                    borderRadius: 12,
                    padding: 16,
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <strong>
                      Checkout Order · {activeGatewayOrder.currency}{" "}
                      {(activeGatewayOrder.amount_minor / 100).toFixed(2)}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setActiveGatewayOrder(null)}
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "#B73700",
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                    >
                      Dismiss
                    </button>
                  </div>
                  <div style={{ fontSize: "0.84rem", color: "#303B3B" }}>
                    Provider: <strong>{activeGatewayOrder.provider}</strong> · Ref:{" "}
                    <code>{activeGatewayOrder.transaction_ref}</code>
                    {activeGatewayOrder.order_id ? (
                      <>
                        {" "}
                        · Order ID: <code>{activeGatewayOrder.order_id}</code>
                      </>
                    ) : null}
                  </div>
                  {activeGatewayOrder.upi_uri ? (
                    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                      <a
                        href={activeGatewayOrder.upi_uri}
                        style={{
                          ...btnStyle,
                          textDecoration: "none",
                          display: "inline-block",
                        }}
                      >
                        Open UPI App to Pay
                      </a>
                      <code style={{ fontSize: "0.78rem", color: "#303B3B", wordBreak: "break-all" }}>
                        {activeGatewayOrder.upi_uri}
                      </code>
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.82rem", color: "#303B3B" }}>
                      Razorpay Order ID <code>{activeGatewayOrder.order_id}</code> ready (Key:{" "}
                      <code>{activeGatewayOrder.key_id ?? "configured"}</code>). Once paid, webhook
                      settlement activates your membership automatically.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Side: Payment History & Commissions (matching Student Payment Page) */}
            <div
              className="irsspl-card-clean"
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E5E7",
                borderRadius: 18,
                padding: 20,
                display: "grid",
                gap: 12,
              }}
            >
              <strong style={{ fontSize: "1.08rem", color: "#101820" }}>
                Payment History ({historyInvoices.length})
              </strong>
              {historyInvoices.length === 0 ? (
                <p style={{ margin: 0, color: "#536060", fontSize: "0.9rem" }}>
                  No completed payments yet.
                </p>
              ) : (
                <div style={{ display: "grid", gap: 8 }}>
                  {historyInvoices.map((inv) => (
                    <div
                      key={inv.invoice_id}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 12,
                        background: "#F3F0E8",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                      }}
                    >
                      <div>
                        <strong>
                          {inv.invoice_number} — {inv.description}
                        </strong>
                        <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                          {inv.currency} {(inv.amount_minor / 100).toFixed(2)}
                          {inv.payment_ref ? ` · Ref: ${inv.payment_ref}` : ""}
                        </div>
                      </div>
                      <span
                        style={{
                          padding: "4px 10px",
                          borderRadius: 9999,
                          fontSize: "0.76rem",
                          fontWeight: 700,
                          background: inv.status === "PAID" ? "#DCFCE7" : "#FFF0E1",
                          color: inv.status === "PAID" ? "#166534" : "#B73700",
                        }}
                      >
                        {inv.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {earnings.length > 0 && (
                <div style={{ display: "grid", gap: 8, marginTop: 6 }}>
                  <strong style={{ fontSize: "0.94rem", color: "#101820" }}>
                    My Compensation & Commissions ({earnings.length})
                  </strong>
                  {earnings.map((er) => (
                    <div
                      key={er.expense_id}
                      style={{ padding: "8px 12px", borderRadius: 10, background: "#FAF9F7", border: "1px solid #E2E5E7", fontSize: "0.84rem" }}
                    >
                      [{er.period_code}] {er.category} · INR {(er.amount_minor / 100).toFixed(2)} ·{" "}
                      {er.description} ({er.status})
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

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

