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
  MemberSecurityPanel,
  DigitalIdCardView,
  PerformanceTrendChart,
  ProtectedPortalGate,
  MemberSupportInbox,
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
  border: "1px solid var(--border-control)",
  background: "#FFFFFF",
  color: "#5F1D00",
  fontSize: "0.9rem",
  boxSizing: "border-box",
};

const btnStyle: React.CSSProperties = {
  padding: "9px 15px",
  borderRadius: 999,
  border: "none",
  background: "var(--brand-orange)", color: "var(--black)",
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

const COACH_SAFETY_CHECKS = [
  { key: "helmet_ok", label: "Helmets checked" },
  { key: "guards_ok", label: "Protective guards checked" },
  { key: "skates_ok", label: "Skates checked" },
  { key: "track_surface_ok", label: "Track surface checked" },
  { key: "first_aid_kit_ready", label: "First-aid kit ready" },
] as const;
type CoachSafetyCheck = (typeof COACH_SAFETY_CHECKS)[number]["key"];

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
  const [supportRefresh, setSupportRefresh] = useState(0);
  const [securityRefresh, setSecurityRefresh] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<CoachOverview | null>(null);
  const [batches, setBatches] = useState<CoachBatchItem[]>([]);
  const [assignedStudents, setAssignedStudents] = useState<CoachAssignedStudentItem[]>([]);
  const [winsData, setWinsData] = useState<CoachWinsResponse | null>(null);
  const [perfBatchFilter, setPerfBatchFilter] = useState("");
  const [perfHistoryBatch, setPerfHistoryBatch] = useState("");
  const [savingPerformance, setSavingPerformance] = useState(false);
  const savingPerformanceRef = useRef(false);
  const [perfMode, setPerfMode] = useState<"training" | "win">("training");
  const [historyYear, setHistoryYear] = useState("");
  const [historyMonth, setHistoryMonth] = useState("");
  const [historyStudent, setHistoryStudent] = useState("");
  const [nomCompetitionId, setNomCompetitionId] = useState("");
  const [savingNomination, setSavingNomination] = useState(false);
  const nominationPending = useRef(false);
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
  const [attendanceRosterFailed, setAttendanceRosterFailed] = useState(false);
  const [attendanceHistoryFailed, setAttendanceHistoryFailed] = useState(false);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const savingAttendanceRef = useRef(false);
  const [timings, setTimings] = useState<CoachTimingItem[]>([]);
  const [assessments, setAssessments] = useState<CoachAssessmentItem[]>([]);
  const [coachMembership, setCoachMembership] = useState<StudentMembershipDetail | null>(null);
  const [checklists, setChecklists] = useState<SafetyChecklistItem[]>([]);
  const [teams, setTeams] = useState<LeagueTeamItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [invoiceLoadFailed, setInvoiceLoadFailed] = useState(false);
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
  const [safetyChecks, setSafetyChecks] = useState<Partial<Record<CoachSafetyCheck, boolean>>>({});
  const [savingChecklist, setSavingChecklist] = useState(false);
  const checklistPending = useRef(false);
  const [medicalOpen, setMedicalOpen] = useState(false);
  const [medicalLoading, setMedicalLoading] = useState(false);
  const [medicalError, setMedicalError] = useState<string | null>(null);
  const lookupVersion = useRef(0);
  const [checklistHistoryFailed, setChecklistHistoryFailed] = useState(false);

  const clearMedicalLookup = useCallback(() => {
    lookupVersion.current += 1;
    setMedQueryCode("");
    setMedResult(null);
    setMedicalError(null);
    setMedicalLoading(false);
  }, []);

  useEffect(() => {
    if (tab !== "safety") {
      clearMedicalLookup();
      setMedicalOpen(false);
      setSafetyChecks({});
    }
    return () => { lookupVersion.current += 1; };
  }, [tab, clearMedicalLookup]);

  const [nomForm, setNomForm] = useState({
    team_id: "",
    athlete_user_code: "",
    roster_role: "MAIN" as "CAPTAIN" | "MAIN" | "RESERVE",
    trial_score: "",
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
  const [attSchedDays, setAttSchedDays] = useState<string[]>(["Mon", "Wed", "Fri"]);
  const [attSchedStart, setAttSchedStart] = useState("17:00");
  const [attSchedEnd, setAttSchedEnd] = useState("18:30");
  const [attCustomSchedule, setAttCustomSchedule] = useState(false);
  const [attCustomScheduleText, setAttCustomScheduleText] = useState("");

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
        coachApi.listBatches(token).catch(() => null),
        coachApi.listStudents(token).catch(() => null),
        coachApi.listAttendance(token).catch(() => null),
        coachApi.listTimings(token).catch(() => []),
        coachApi.listAssessments(token).catch(() => []),
        coachApi.listWins(token).catch(() => null),
        membershipApi.listMemberships(token).catch(() => []),
        safeLeaApi.listChecklists(token).catch(() => null),
        safeLeaApi.listTeams(token).catch(() => []),
        bilFinSpnApi.coachEarnings(token).catch(() => []),
        coachApi.listInvoices(token).catch(() => null),
      ]);
      setBatches(ba ?? []);
      setAssignedStudents(studs ?? []);
      setAttendance(at ?? []);
      setAttendanceRosterFailed(ba === null || studs === null);
      setAttendanceHistoryFailed(at === null);
      if (ba !== null) {
        setAttForm((prev) => ba.some((batch) => batch.name === prev.batch_name)
          ? prev : { ...prev, batch_name: ba[0]?.name ?? "", user_code: "" });
      }
      setTimings(tm);
      setAssessments(asmt);
      setWinsData(winsRes);
      if (winsRes && winsRes.competitions.length > 0 && !winForm.event_id) {
        setWinForm((prev) => ({ ...prev, event_id: winsRes.competitions[0].event_id }));
      }
      if (winsRes) {
        setNomCompetitionId((previous) => winsRes.competitions.some((item) => item.event_id === previous)
          ? previous : winsRes.competitions[0]?.event_id ?? "");
      }
      setCoachMembership(mems[0] || null);
      setChecklists(chks ?? []);
      setChecklistHistoryFailed(chks === null);
      setTeams(tms);
      const rosterEntries = await Promise.all(
        tms.map(async (tm) => [
          tm.team_id,
          await safeLeaApi.listTeamRosters(token, tm.team_id).catch(() => []),
        ] as const)
      );
      setTeamRosters(Object.fromEntries(rosterEntries));
      setEarnings(earn);
      setInvoices(invs ?? []);
      setInvoiceLoadFailed(invs === null);
      setNomForm((prev) => tms.some((team) => team.team_id === prev.team_id)
        ? prev : { ...prev, team_id: tms[0]?.team_id ?? "" });
      if (ba?.length) {
        setChecklistRef((previous) => previous || ba[0].name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Coach Portal.");
    } finally {
      setLoading(false);
    }
  }, [token, user.restricted_mode]);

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

  const attendanceBatch = batches.find((batch) => batch.name === attForm.batch_name);
  const attendanceStudents = attendanceBatch
    ? assignedStudents.filter((student) => !student.batch_names?.length || student.batch_names.includes(attendanceBatch.name))
    : [];
  const attendanceHint = loading
    ? { title: "Loading batch roster", body: "Attendance will be available once the roster loads." }
    : attendanceRosterFailed
      ? { title: "Batch roster unavailable", body: "Use Refresh to try loading your batches and students again." }
      : !batches.length
        ? { title: "No batches assigned", body: "Attendance opens once Admin 1 assigns you a batch." }
        : !attendanceBatch
          ? { title: "Choose a batch", body: "Select a batch above to see the students you can mark." }
          : !attendanceStudents.length
            ? { title: "No students in this batch yet", body: "Choose another batch, or check with Admin 1 about student assignments." }
            : null;
  const canMarkAttendance = !attendanceHint && Boolean(attForm.session_date)
    && attendanceStudents.some((student) => student.user_code === attForm.user_code);

  async function handleMarkAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!canMarkAttendance || savingAttendanceRef.current) return;
    savingAttendanceRef.current = true;
    setSavingAttendance(true);
    setError(null);
    setNotice(null);
    try {
      const orderedDays = (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const).filter((d) =>
        attSchedDays.includes(d)
      );
      const scheduleLabel = attCustomSchedule
        ? attCustomScheduleText.trim()
        : orderedDays.length && attSchedStart && attSchedEnd && attSchedStart < attSchedEnd
          ? `${orderedDays.join("/")} ${attSchedStart}-${attSchedEnd}`
          : "";
      const noteParts = [scheduleLabel ? `Schedule: ${scheduleLabel}` : "", attForm.notes.trim()].filter(Boolean);
      await coachApi.markAttendance(token, {
        ...attForm,
        notes: noteParts.join(" · ") || undefined,
      });
      setNotice(`Attendance marked for ${attForm.user_code}.`);
      setAttForm((prev) => ({ ...prev, user_code: "", notes: "" }));
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark attendance.");
    } finally {
      savingAttendanceRef.current = false;
      setSavingAttendance(false);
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
              color: "#5F1D00",
            }}
          >
            {user.full_name}
          </h2>
          <p style={{ margin: "4px 0 8px", fontSize: "0.88rem", color: "#785747" }}>
            Coach ID: <strong style={{ color: "#5F1D00" }}>{user.user_code}</strong> · Verification:{" "}
            <strong style={{ color: "#5F1D00" }}>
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
              background: "var(--gradient-orange)",
            }}
          />
        </div>
        <button
          type="button"
          onClick={() => { if (tab === "support") setSupportRefresh((current) => current + 1); if (tab === "security") setSecurityRefresh((current) => current + 1); void refreshAll(); }}
          className="irsspl-btn"
          disabled={loading}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            borderRadius: 9999,
            border: "none",
            background: "var(--gradient-orange)",
            color: "var(--text-on-primary)",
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
            color: "#982016",
            padding: "10px 14px",
            borderRadius: 10,
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div role="status"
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
                border: "1px solid #E7D9D0",
                boxShadow: "0 4px 12px rgba(16,24,32,0.05)",
                display: "grid",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <strong style={{ fontSize: "1rem", color: "#5F1D00" }}>
                  Onboarding Progress Tracker
                </strong>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 140px), 1fr))",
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
                      background: st.done ? "#DCFCE7" : "#FCF8F5",
                      color: st.done ? "#166534" : "#785747",
                      border: st.done ? "1px solid #86EFAC" : "1px solid #E7D9D0",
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
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 330px), 1fr))",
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
                  <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#E66B35", display: "grid", placeItems: "center" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3L2 8l10 5 10-5-10-5z" />
                      <path d="M6 10.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                      {overview.assigned_batches}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#FCE8DD", fontWeight: 600 }}>
                      <span>Assigned Batches</span>
                      <span>Active</span>
                    </div>
                  </div>
                </div>

                {/* B. Dark Sports Card: Membership */}
                <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                    <path d="M 110 120 Q 150 55 210 25" fill="none" stroke="#E66B35" strokeWidth="2.5" />
                  </svg>
                  <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#5F1D00", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.8rem" }}>
                    ID
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.35rem", fontWeight: 700, lineHeight: 1.15 }}>
                      {formatStatus(rawMembershipStatus)}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.76rem", color: "#F4A27F", fontWeight: 600 }}>
                      <span>Membership</span>
                      <span>{coachMembership?.card_number || user.user_code}</span>
                    </div>
                  </div>
                </div>

                {/* C. Clean White Card: Assessments Logged */}
                <div className="irsspl-kpi-card irsspl-card-clean" style={{ position: "relative", overflow: "hidden", color: "#5F1D00", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#FCE8DD", color: "#E66B35", display: "grid", placeItems: "center" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                      {overview.assessments_count}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#785747", fontWeight: 600 }}>
                      <span>Assessments Logged</span>
                      <span>{timings.length} laps</span>
                    </div>
                  </div>
                </div>

                {/* B. Dark Sports Card: Training Laps */}
                <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                  <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                    <path d="M 105 120 Q 145 55 205 22" fill="none" stroke="#E66B35" strokeWidth="2.5" />
                  </svg>
                  <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#5F1D00", display: "grid", placeItems: "center" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="13" r="8" />
                      <path d="M12 9v4l2.5 2.5M9 2h6" />
                    </svg>
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                      {timings.length}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#F4A27F", fontWeight: 600 }}>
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
                  <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#5F1D00" }}>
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
                      background: "var(--gradient-dark)",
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
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "#785747", fontWeight: 600 }}>
                        <span>{bar.label}</span>
                        <span style={{ color: "#5F1D00", fontWeight: 700 }}>
                          {bar.emptyNote ? `${bar.pct}% · ${bar.emptyNote}` : `${bar.pct}%`}
                        </span>
                      </div>
                      <div style={{ height: 16, borderRadius: 9999, background: "#E7D9D0", overflow: "hidden" }}>
                        {bar.pct > 0 && (
                          <div
                            className="irsspl-progress-fill"
                            style={{
                              width: `${Math.min(100, bar.pct)}%`,
                              height: "100%",
                              borderRadius: 9999,
                              background: "var(--gradient-orange)",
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
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 330px), 1fr))",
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
                <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#5F1D00" }}>
                  Assigned Batches
                </strong>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 12px",
                    borderRadius: 9999,
                    background: "#FCE8DD",
                    color: "#5F1D00",
                    fontSize: "0.78rem",
                    fontWeight: 700,
                  }}
                >
                  {batches.length} assigned
                </span>
              </div>

              {overview?.restricted_mode || user.restricted_mode ? (
                <p style={{ margin: 0, fontSize: "0.86rem", color: "#785747" }}>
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
                    <circle cx="32" cy="32" r="28" fill="#FCE8DD" />
                    <path d="M22 18h20v11a10 10 0 0 1-20 0V18z" fill="#E7D9D0" stroke="#785747" strokeWidth="2" />
                    <path d="M22 21h-5v4a5 5 0 0 0 5 5M42 21h5v4a5 5 0 0 1-5 5M32 39v8M24 47h16" stroke="#E66B35" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                  <div style={{ fontWeight: 800, fontSize: "1rem", color: "#5F1D00" }}>
                    Your coaching roster starts here.
                  </div>
                  <p style={{ margin: 0, fontSize: "0.84rem", color: "#785747", maxWidth: 320 }}>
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
                      style={{ padding: "12px 14px", borderRadius: 12, background: "#FCF8F5" }}
                    >
                      <strong>
                        {b.name} ({b.category})
                      </strong>
                      <div style={{ fontSize: "0.82rem", color: "#785747" }}>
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
                      gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))",
                      gap: 10,
                      background: "#FCF8F5",
                      border: "1px solid #E7D9D0",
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
              <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#5F1D00" }}>
                Quick Overview
              </strong>
              <div style={{ display: "grid", gap: 12 }}>
                <div style={{ borderLeft: "3px solid #E66B35", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#5F1D00" }}>
                    Membership: {formatStatus(rawMembershipStatus)}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#785747" }}>
                    {coachMembership?.card_number || "Digital ID activates after verification"}
                  </div>
                </div>
                <div style={{ borderLeft: "3px solid #E66B35", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#5F1D00" }}>
                    Assigned Batches: {overview?.assigned_batches ?? batches.length}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#785747" }}>
                    Manage attendance, training logs, and leave reviews
                  </div>
                </div>
                <div style={{ borderLeft: "3px solid #E66B35", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#5F1D00" }}>
                    Assessments & Laps: {assessCount} · {timings.length} laps
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#785747" }}>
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
                    background: "var(--gradient-orange)",
                    color: "var(--text-on-primary)",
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
                    border: "1px solid #E66B35",
                    borderRadius: 9999,
                    background: "#FFFFFF",
                    color: "#5F1D00",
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
                    border: "1px solid #E66B35",
                    borderRadius: 9999,
                    background: "#FFFFFF",
                    color: "#5F1D00",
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
        <section className="coach-rollcall" aria-labelledby="coach-rollcall-title">
          <header className="coach-rollcall-heading">
            <h2 id="coach-rollcall-title">Take attendance</h2>
            <p>Choose a batch and student, then record their status for the session.</p>
          </header>
          <form onSubmit={handleMarkAttendance} className="coach-rollcall-form">
            <label className="coach-rollcall-field coach-rollcall-batch">
              Batch
              <select required value={attForm.batch_name} disabled={loading || savingAttendance || !batches.length}
                onChange={(e) => setAttForm((prev) => ({ ...prev, batch_name: e.target.value, user_code: "" }))}>
                <option value="">{loading ? "Loading batches..." : "Choose a batch"}</option>
                {batches.map((b) => (
                  <option key={b.batch_id} value={b.name}>{b.name} ({b.category})</option>
                ))}
              </select>
              {attendanceBatch && <small>{attendanceBatch.name} ({attendanceBatch.category})</small>}
            </label>
            <label className="coach-rollcall-field">
              Session date
              <input required type="date" value={attForm.session_date} disabled={savingAttendance}
                onChange={(e) => setAttForm((prev) => ({ ...prev, session_date: e.target.value }))} />
            </label>
            <fieldset className="coach-rollcall-schedule" disabled={savingAttendance}>
              <legend>Schedule</legend>
              <label className="admin-batch-custom">
                <input
                  type="checkbox"
                  checked={attCustomSchedule}
                  onChange={(e) => setAttCustomSchedule(e.target.checked)}
                />{" "}
                Use a custom schedule
              </label>
              {attCustomSchedule ? (
                <label className="coach-rollcall-field">
                  Schedule description
                  <input
                    type="text"
                    value={attCustomScheduleText}
                    placeholder="e.g. Alternate Sundays, 08:00-09:00"
                    onChange={(e) => setAttCustomScheduleText(e.target.value)}
                  />
                </label>
              ) : (
                <>
                  <div className="admin-batch-days" role="group" aria-label="Training days">
                    {(
                      [
                        ["Mon", "Monday"],
                        ["Tue", "Tuesday"],
                        ["Wed", "Wednesday"],
                        ["Thu", "Thursday"],
                        ["Fri", "Friday"],
                        ["Sat", "Saturday"],
                        ["Sun", "Sunday"],
                      ] as const
                    ).map(([day, fullName]) => {
                      const pressed = attSchedDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          aria-label={fullName}
                          aria-pressed={pressed}
                          onClick={() =>
                            setAttSchedDays((prev) =>
                              prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day]
                            )
                          }
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                  <div className="admin-batch-grid admin-batch-times">
                    <label className="coach-rollcall-field">
                      Start time
                      <input
                        type="time"
                        value={attSchedStart}
                        onChange={(e) => setAttSchedStart(e.target.value)}
                      />
                    </label>
                    <label className="coach-rollcall-field">
                      End time
                      <input
                        type="time"
                        value={attSchedEnd}
                        onChange={(e) => setAttSchedEnd(e.target.value)}
                      />
                    </label>
                  </div>
                </>
              )}
            </fieldset>
            {attendanceHint ? (
              <div className="coach-rollcall-empty" role="status"><strong>{attendanceHint.title}</strong><p>{attendanceHint.body}</p></div>
            ) : (
              <>
                <label className="coach-rollcall-field">
                  Student
                  <select required value={attForm.user_code} disabled={savingAttendance}
                    onChange={(e) => setAttForm((prev) => ({ ...prev, user_code: e.target.value }))}>
                    <option value="">Choose a student</option>
                    {attendanceStudents.map((student) => (
                      <option key={student.user_code} value={student.user_code}>{student.full_name} ({student.user_code})</option>
                    ))}
                  </select>
                </label>
                <label className="coach-rollcall-field">
                  Status
                  <select value={attForm.status} disabled={savingAttendance}
                    onChange={(e) => setAttForm((prev) => ({ ...prev, status: e.target.value as typeof attForm.status }))}>
                    <option value="PRESENT">Present</option>
                    <option value="LATE">Late</option>
                    <option value="ABSENT">Absent</option>
                  </select>
                </label>
              </>
            )}
            <div className="coach-rollcall-actions">
              <button type="submit" disabled={!canMarkAttendance || savingAttendance}>
                {savingAttendance ? "Saving..." : "Mark attendance"}
              </button>
            </div>
          </form>

          <section className="coach-rollcall-history" aria-labelledby="coach-attendance-history">
            <h3 id="coach-attendance-history">Attendance history <span>{attendance.length}</span></h3>
            {attendance.length ? (
              <ul>
                {attendance.map((record) => (
                  <li key={record.attendance_id}>
                    <div><strong>{record.user_code}</strong><small>{record.batch_name}</small></div>
                    <time dateTime={record.session_date}>{record.session_date}</time>
                    <span className="coach-rollcall-status" data-status={record.status}>{record.status.toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            ) : <p>{loading ? "Loading attendance..." : attendanceHistoryFailed ? "Attendance history could not be loaded. Use Refresh to try again." : "No attendance has been recorded yet."}</p>}
          </section>
        </section>
      )}

      {tab === "assessments" && (() => {
        const training = perfMode === "training";
        const selectedBatch = batches.find((batch) => batch.name === perfBatchFilter);
        const roster = selectedBatch ? assignedStudents.filter((student) =>
          !student.batch_names?.length || student.batch_names.includes(selectedBatch.name)) : [];
        const historyStudents = assignedStudents.filter((student) =>
          !perfHistoryBatch || !student.batch_names?.length || student.batch_names.includes(perfHistoryBatch));
        const athleteCode = training ? manualTimingForm.athlete_user_code : winForm.athlete_user_code;
        const competitions = winsData?.competitions ?? [];
        const timingSeconds = Number(training ? manualTimingForm.elapsed_sec : winForm.time_sec);
        const canSave = !loading && !attendanceRosterFailed && roster.some((s) => s.user_code === athleteCode)
          && Number.isFinite(timingSeconds) && timingSeconds >= 0.1
          && (training
            ? Boolean(manualTimingForm.session_label.trim()) && manualTimingForm.distance_m >= 50
            : competitions.some((event) => event.event_id === winForm.event_id) && Boolean(winForm.category.trim()));
        const rosterHint = loading ? "Loading assigned batches and students..."
          : attendanceRosterFailed ? "The roster could not be loaded. Use Refresh to try again."
          : !batches.length ? "No batches assigned yet. Ask Admin 1 about batch assignments."
          : !selectedBatch ? "Choose a batch to see its students."
          : !roster.length ? "No students in this batch yet. Choose another batch or check the assignments with Admin 1." : "";
        const entryHint = rosterHint || (!training && !competitions.length ? "No competitions are available for result entry." : "");
        const changeStudent = (code: string) => {
          setManualTimingForm((prev) => ({ ...prev, athlete_user_code: code }));
          setWinForm((prev) => ({ ...prev, athlete_user_code: code }));
        };
        const savePerformance = async (e: React.FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          if (!canSave || savingPerformanceRef.current) return;
          savingPerformanceRef.current = true;
          setSavingPerformance(true);
          setError(null);
          setNotice(null);
          try {
            if (training) {
              const distM = manualTimingForm.distance_m;
              const elapsedMs = Math.round(timingSeconds * 1000);
              await coachApi.recordTiming(token, {
                athlete_user_code: athleteCode,
                session_label: manualTimingForm.session_label.trim(),
                distance_m: distM,
                elapsed_ms: elapsedMs,
                laps: [{ lap_number: 1, duration_ms: elapsedMs, distance_m: distM }],
              });
              setNotice("Training timing saved to athlete profile.");
              setManualTimingForm((prev) => ({ ...prev, session_label: "", elapsed_sec: "" }));
            } else {
              await coachApi.recordWin(token, {
                athlete_user_code: athleteCode,
                event_id: winForm.event_id,
                category: winForm.category.trim(),
                position: Number(winForm.position) || 1,
                official_time_ms: Math.round(timingSeconds * 1000),
                points: Number(winForm.points) || 0,
              });
              setNotice("Competition result saved to athlete dashboard.");
              setWinForm((prev) => ({ ...prev, category: "", time_sec: "" }));
            }
            await refreshAll();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to save the performance record.");
          } finally {
            savingPerformanceRef.current = false;
            setSavingPerformance(false);
          }
        };

        return (
          <section className="coach-perf" aria-labelledby="coach-perf-title">
            <div className="coach-perf-entry">
              <header className="coach-perf-entry-heading">
                <div><h2 id="coach-perf-title">Record performance</h2><p>Save a practice time or an official competition result.</p></div>
                <div className="coach-perf-switch" role="group" aria-label="Record type">
                  <button type="button" disabled={savingPerformance} aria-pressed={training} onClick={() => setPerfMode("training")}>Training</button>
                  <button type="button" disabled={savingPerformance} aria-pressed={!training} onClick={() => setPerfMode("win")}>Competition result</button>
                </div>
              </header>
              <form aria-label={training ? "Training entry" : "Competition result entry"} aria-busy={savingPerformance} onSubmit={savePerformance}>
                <fieldset disabled={savingPerformance}>
                  <legend>Choose a student</legend>
                  <div className="coach-perf-grid">
                    <label>Batch
                      <select required value={perfBatchFilter} disabled={loading || !batches.length} onChange={(e) => {
                        setPerfBatchFilter(e.target.value);
                        changeStudent("");
                      }}>
                        <option value="">Choose a batch</option>
                        {batches.map((batch) => <option key={batch.batch_id} value={batch.name}>{batch.name} ({batch.category})</option>)}
                      </select>
                      {selectedBatch && <small>{selectedBatch.name} ({selectedBatch.category})</small>}
                    </label>
                    <label>Student
                      <select required value={athleteCode} disabled={Boolean(rosterHint)} onChange={(e) => changeStudent(e.target.value)}>
                        <option value="">Choose a student</option>
                        {roster.map((student) => <option key={student.user_code} value={student.user_code}>{student.full_name} ({student.user_code})</option>)}
                      </select>
                    </label>
                  </div>
                </fieldset>
                {entryHint ? <p className="coach-perf-empty" role="status">{entryHint}</p> : (
                  <fieldset disabled={savingPerformance}>
                    <legend>{training ? "Training details" : "Competition details"}</legend>
                    {training ? <div className="coach-perf-grid">
                      <label className="coach-perf-wide">Session name
                        <input required value={manualTimingForm.session_label} placeholder="e.g. 300m time trial"
                          onChange={(e) => setManualTimingForm((prev) => ({ ...prev, session_label: e.target.value }))} />
                      </label>
                      <label>Distance (m)
                        <input type="number" min={50} required value={manualTimingForm.distance_m || ""}
                          onChange={(e) => setManualTimingForm((prev) => ({ ...prev, distance_m: e.target.valueAsNumber }))} />
                      </label>
                      <label>Time (seconds)
                        <input type="number" min={0.1} step="0.01" required value={manualTimingForm.elapsed_sec} placeholder="e.g. 28.45"
                          onChange={(e) => setManualTimingForm((prev) => ({ ...prev, elapsed_sec: e.target.value }))} />
                      </label>
                    </div> : <div className="coach-perf-grid">
                      <label>Competition
                        <select required value={winForm.event_id} onChange={(e) => setWinForm((prev) => ({ ...prev, event_id: e.target.value }))}>
                          <option value="">Choose a competition</option>
                          {competitions.map((event) => <option key={event.event_id} value={event.event_id}>{event.event_code} - {event.title}</option>)}
                        </select>
                      </label>
                      <label>Category
                        <input required value={winForm.category} placeholder="e.g. 500m rink race"
                          onChange={(e) => setWinForm((prev) => ({ ...prev, category: e.target.value }))} />
                      </label>
                      <label>Position
                        <input type="number" min={1} required value={winForm.position || ""}
                          onChange={(e) => setWinForm((prev) => ({ ...prev, position: e.target.valueAsNumber }))} />
                      </label>
                      <label>Official time (seconds)
                        <input type="number" min={0.1} step="0.01" required value={winForm.time_sec}
                          onChange={(e) => setWinForm((prev) => ({ ...prev, time_sec: e.target.value }))} />
                      </label>
                      <label>Points
                        <input type="number" min={0} value={Number.isNaN(winForm.points) ? "" : winForm.points}
                          onChange={(e) => setWinForm((prev) => ({ ...prev, points: e.target.valueAsNumber }))} />
                      </label>
                    </div>}
                  </fieldset>
                )}
                <footer className="coach-perf-actions">
                  <button type="submit" disabled={!canSave || savingPerformance}>
                    {savingPerformance ? "Saving..." : training ? "Save training time" : "Save competition result"}
                  </button>
                </footer>
              </form>
            </div>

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
                if (perfHistoryBatch && e.batches.length > 0 && !e.batches.includes(perfHistoryBatch))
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

            const filtersActive = Boolean(historyYear || historyMonth || perfHistoryBatch || historyStudent);
            return (
              <section className="coach-perf-history" aria-labelledby="coach-perf-history-title">
                <header>
                  <div><h3 id="coach-perf-history-title">Performance history</h3><p>Training times and competition results, grouped by month.</p></div>
                  <span className="coach-perf-count" role="status">{filtered.length} {filtered.length === 1 ? "record" : "records"}</span>
                </header>
                <div className="coach-perf-filters">
                  <label>Year
                    <select value={historyYear} onChange={(e) => setHistoryYear(e.target.value)}>
                      <option value="">All years</option>
                      {years.map((year) => <option key={year} value={year}>{year}</option>)}
                    </select>
                  </label>
                  <label>Month
                    <select value={historyMonth} onChange={(e) => setHistoryMonth(e.target.value)}>
                      <option value="">All months</option>
                      {monthNames.map((name, idx) => <option key={name} value={String(idx + 1).padStart(2, "0")}>{name}</option>)}
                    </select>
                  </label>
                  <label>Batch
                    <select value={perfHistoryBatch} onChange={(e) => {
                      setPerfHistoryBatch(e.target.value);
                      setHistoryStudent("");
                    }}>
                      <option value="">All batches</option>
                      {batches.map((batch) => <option key={batch.batch_id} value={batch.name}>{batch.name}</option>)}
                    </select>
                  </label>
                  <label>Student
                    <select value={historyStudent} onChange={(e) => setHistoryStudent(e.target.value)}>
                      <option value="">All students</option>
                      {historyStudents.map((student) => <option key={student.user_code} value={student.user_code}>{student.full_name} ({student.user_code})</option>)}
                    </select>
                  </label>
                </div>
                {filtersActive && <button type="button" className="coach-perf-reset" onClick={() => {
                  setHistoryYear(""); setHistoryMonth(""); setPerfHistoryBatch(""); setHistoryStudent("");
                }}>Clear filters</button>}
                {!filtered.length ? <div className="coach-perf-empty">
                  <strong>{loading ? "Loading performance history..." : allEntries.length ? "No matching records" : "No performance records yet"}</strong>
                  <p>{loading ? "Records will appear once they load." : allEntries.length ? "Clear or change the filters to see more records." : "Saved training times and competition results will appear here."}</p>
                </div> : Array.from(grouped.entries()).map(([month, items]) => (
                  <div key={month} className="coach-perf-month">
                    <h4>{month}</h4>
                    <ul>
                      {items.map((item) => <li key={item.id}>
                        <div><span className="coach-perf-kind">{item.kind === "WIN" ? "Competition" : "Training"}</span><strong>{item.title}</strong>
                          <small>{item.athlete_name} ({item.athlete_code}){item.batches.length ? " | " + item.batches.join(", ") : ""}</small></div>
                        <div className="coach-perf-result"><strong>{item.detail}</strong><small>{new Date(item.dateIso).toLocaleDateString()}</small></div>
                      </li>)}
                    </ul>
                  </div>
                ))}
              </section>
            );
          })()}
        </section>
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
            <div style={{ background: "#FCF8F5", padding: 16, borderRadius: 14 }}>
              <strong>No Coach Membership Initiated Yet</strong>
              <p style={{ margin: "6px 0 0", fontSize: "0.86rem", color: "#785747" }}>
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
                    style={{ ...btnStyle, background: "#5F1D00", color: "#FFFFFF" }}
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

      {tab === "safety" && (() => {
        const selectedChecks = COACH_SAFETY_CHECKS.filter(({ key }) => safetyChecks[key]).length;
        const checklistReady = Boolean(checklistRef.trim()) && selectedChecks === COACH_SAFETY_CHECKS.length;
        const submitChecklist = async (e: React.FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          if (!checklistReady || checklistPending.current) return;
          checklistPending.current = true;
          setSavingChecklist(true);
          setError(null);
          setNotice(null);
          try {
            await safeLeaApi.createChecklist(token, {
              scope_type: "TRAINING_SESSION",
              scope_ref: checklistRef.trim(),
              helmet_ok: Boolean(safetyChecks.helmet_ok),
              guards_ok: Boolean(safetyChecks.guards_ok),
              skates_ok: Boolean(safetyChecks.skates_ok),
              track_surface_ok: Boolean(safetyChecks.track_surface_ok),
              first_aid_kit_ready: Boolean(safetyChecks.first_aid_kit_ready),
            });
            setSafetyChecks({});
            setNotice("Pre-session safety checklist recorded as passed.");
            await refreshAll();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not save the checklist.");
          } finally {
            checklistPending.current = false;
            setSavingChecklist(false);
          }
        };
        const lookupMedical = async (e: React.FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const code = medQueryCode.trim();
          if (!code || medicalLoading) return;
          const request = ++lookupVersion.current;
          setMedResult(null);
          setMedicalError(null);
          setMedicalLoading(true);
          try {
            const result = await coachApi.getEmergencyMedical(token, code);
            if (lookupVersion.current === request) setMedResult(result);
          } catch (err) {
            if (lookupVersion.current === request) {
              setMedicalError(err instanceof Error ? err.message : "Emergency lookup could not be completed.");
            }
          } finally {
            if (lookupVersion.current === request) setMedicalLoading(false);
          }
        };

        return (
          <div className="coach-safety">
            <section className="coach-safety-checklist" aria-labelledby="coach-safety-title">
              <header className="coach-safety-head">
                <div><h2 id="coach-safety-title">Pre-session checklist</h2><p>Confirm only the checks you've completed before recording a pass.</p></div>
                <span role="status">{selectedChecks} of {COACH_SAFETY_CHECKS.length} confirmed</span>
              </header>
              <form onSubmit={submitChecklist} aria-busy={savingChecklist}>
                <label className="coach-safety-field">
                  Batch or session reference
                  <input value={checklistRef} required disabled={savingChecklist} placeholder="Enter a batch or session reference"
                    onChange={(e) => {
                      setChecklistRef(e.target.value);
                      setSafetyChecks({});
                    }} />
                </label>
                <fieldset disabled={savingChecklist}>
                  <legend>Equipment, track and first aid</legend>
                  <div className="coach-safety-options">
                    {COACH_SAFETY_CHECKS.map(({ key, label }) => (
                      <label key={key}>
                        <input type="checkbox" required checked={Boolean(safetyChecks[key])}
                          onChange={(e) => setSafetyChecks((prev) => ({ ...prev, [key]: e.target.checked }))} />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="coach-safety-actions">
                  <small>{checklistReady ? "Ready to record." : "Enter a session reference and confirm all five checks."}</small>
                  <button type="submit" className="coach-safety-action" disabled={!checklistReady || savingChecklist}>
                    {savingChecklist ? "Recording..." : "Record passed checklist"}
                  </button>
                </div>
              </form>
            </section>

            <section className="coach-safety-lookup" aria-labelledby="coach-emergency-title">
              <header>
                <div><h3 id="coach-emergency-title">Emergency medical lookup</h3><p>For assigned athletes, on a need-to-know basis.</p></div>
                <button type="button" className="coach-safety-secondary" aria-expanded={medicalOpen}
                  aria-controls="coach-emergency-form" onClick={() => {
                    if (medicalOpen) clearMedicalLookup();
                    setMedicalOpen(!medicalOpen);
                  }}>{medicalOpen ? "Close lookup" : "Open lookup"}</button>
              </header>
              <div id="coach-emergency-form" hidden={!medicalOpen}>
                {medicalOpen && <>
                  <form onSubmit={lookupMedical} aria-busy={medicalLoading}>
                    <label className="coach-safety-field">
                      Assigned athlete user ID
                      <input required value={medQueryCode} autoComplete="off" spellCheck={false}
                        onChange={(e) => {
                          lookupVersion.current += 1;
                          setMedQueryCode(e.target.value);
                          setMedResult(null);
                          setMedicalError(null);
                          setMedicalLoading(false);
                        }} />
                    </label>
                    <button type="submit" className="coach-safety-action" disabled={!medQueryCode.trim() || medicalLoading}>
                      {medicalLoading ? "Looking up..." : "View emergency info"}
                    </button>
                  </form>
                  {medicalError && <p role="alert" className="coach-safety-error">{medicalError}</p>}
                  {medResult && <section className="coach-safety-med-result" aria-labelledby="coach-med-result-heading">
                    <h4 id="coach-med-result-heading">Emergency details for {medResult.athlete_user_code}</h4>
                    <dl>
                      <div><dt>Clearance status</dt><dd>{medResult.clearance_status}</dd></div>
                      <div><dt>Blood group</dt><dd>{medResult.blood_group || "Not recorded"}</dd></div>
                      <div><dt>Emergency contact</dt><dd>{[medResult.emergency_contact_name, medResult.emergency_contact_phone].filter(Boolean).join(" | ") || "Not recorded"}</dd></div>
                      {medResult.allergies && <div><dt>Allergies</dt><dd>{medResult.allergies}</dd></div>}
                      {medResult.active_restriction_reason && <div><dt>Active restriction</dt><dd>{medResult.active_restriction_reason}</dd></div>}
                    </dl>
                  </section>}
                </>}
              </div>
            </section>

            <section className="coach-safety-history" aria-labelledby="coach-check-history">
              <h3 id="coach-check-history">Checklist history <span>{checklists.length}</span></h3>
              {checklists.length ? <ul>
                {checklists.map((item) => {
                  const time = new Date(item.checked_at);
                  return <li key={item.checklist_id}>
                    <div><strong>{item.scope_ref}</strong><small>{item.scope_type.replace(/_/g, " ").toLowerCase()} | {item.inspector_user_code}</small></div>
                    <time dateTime={item.checked_at}>{Number.isNaN(time.getTime()) ? "Date unavailable" : time.toLocaleString()}</time>
                    <span className="coach-safety-status" data-passed={item.passed}>{item.passed ? "Passed" : "Failed"}</span>
                  </li>;
                })}
              </ul> : <p>{loading ? "Loading checklist history..." : checklistHistoryFailed ? "History could not be loaded. Use Refresh to try again." : "No checklists have been recorded yet."}</p>}
            </section>
          </div>
        );
      })()}

      {tab === "league" && (() => {
        const competitions = winsData?.competitions ?? [];
        const competition = competitions.find((item) => item.event_id === nomCompetitionId);
        const team = teams.find((item) => item.team_id === nomForm.team_id);
        const athlete = assignedStudents.find((item) => item.user_code === nomForm.athlete_user_code);
        const score = nomForm.trial_score.trim() ? Number(nomForm.trial_score) : undefined;
        const validScore = score === undefined || (Number.isInteger(score) && score >= 0 && score <= 1000);
        const missing = [
          !competitions.length ? "No competitions are available." : !competition ? "Choose a competition." : "",
          !teams.length ? "No academy teams are available." : !team ? "Choose a team." : "",
          attendanceRosterFailed ? "The athlete list could not be loaded. Try Refresh."
            : !assignedStudents.length ? "No athletes are assigned. Check with Admin 1."
            : !athlete ? "Choose an assigned athlete." : "",
          !validScore ? "Enter a whole-number trial score from 0 to 1,000, or leave it blank." : "",
        ].filter(Boolean);
        const canNominate = !loading && missing.length === 0 && Boolean(competition && team && athlete);
        const submitNomination = async (e: React.FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          if (!canNominate || !competition || !team || !athlete || nominationPending.current) return;
          nominationPending.current = true;
          setSavingNomination(true);
          setError(null);
          setNotice(null);
          try {
            const rationale = ["Competition: " + competition.event_code + " (" + competition.title + ")", nomForm.selection_rationale.trim()].filter(Boolean).join(" | ");
            await safeLeaApi.nominateRoster(token, team.team_id, {
              athlete_user_code: athlete.user_code,
              roster_role: nomForm.roster_role,
              trial_score: score,
              selection_rationale: rationale,
            });
            setNotice("Nomination saved and awaiting confirmation.");
            setNomForm((previous) => ({ ...previous, athlete_user_code: "", trial_score: "", selection_rationale: "" }));
            await refreshAll();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Nomination failed.");
          } finally {
            nominationPending.current = false;
            setSavingNomination(false);
          }
        };
        return (
        <section className="coach-nom" aria-labelledby="coach-nom-title">
          <div className="coach-nom-board">
            <header>
              <div><h2 id="coach-nom-title">Nominate an athlete</h2><p>Choose who should be considered for the academy team.</p></div>
              <ol aria-label="Nomination workflow">
                <li aria-current="step">Nominate</li><li>Confirm</li><li>Admin approval</li>
              </ol>
            </header>
            <form onSubmit={submitNomination} aria-busy={savingNomination}>
              <fieldset disabled={savingNomination}>
                <legend>Competition &amp; team</legend>
                <div className="coach-nom-grid">
                  <label>Competition
                    <select required value={nomCompetitionId} disabled={loading || !competitions.length} onChange={(e) => setNomCompetitionId(e.target.value)}>
                      <option value="">{competitions.length ? "Choose a competition" : "No competitions available"}</option>
                      {competitions.map((item) => <option key={item.event_id} value={item.event_id}>{item.event_code} - {item.title}</option>)}
                    </select>
                    {competition && <small>{competition.event_code} | {competition.title}</small>}
                  </label>
                  <label>Academy team
                    <select required value={nomForm.team_id} disabled={loading || !teams.length}
                      onChange={(e) => setNomForm((prev) => ({ ...prev, team_id: e.target.value }))}>
                      <option value="">{teams.length ? "Choose a team" : "No academy teams available"}</option>
                      {teams.map((item) => <option key={item.team_id} value={item.team_id}>{item.name} ({item.category}) - {item.status}</option>)}
                    </select>
                    {team && <small>{team.name} ({team.category})</small>}
                  </label>
                </div>
              </fieldset>
              <fieldset disabled={savingNomination}>
                <legend>Athlete &amp; trial details</legend>
                <div className="coach-nom-grid">
                  <label className="coach-nom-wide">Assigned athlete
                    <select required value={nomForm.athlete_user_code} disabled={loading || attendanceRosterFailed || !assignedStudents.length}
                      onChange={(e) => setNomForm((prev) => ({ ...prev, athlete_user_code: e.target.value }))}>
                      <option value="">{assignedStudents.length ? "Choose an athlete" : "No assigned athletes"}</option>
                      {assignedStudents.map((item) => <option key={item.user_code} value={item.user_code}>{item.full_name} ({item.user_code})</option>)}
                    </select>
                  </label>
                  <label>Roster role
                    <select value={nomForm.roster_role} onChange={(e) => setNomForm((prev) => ({ ...prev, roster_role: e.target.value as typeof prev.roster_role }))}>
                      <option value="MAIN">Main roster</option><option value="CAPTAIN">Captain</option><option value="RESERVE">Reserve</option>
                    </select>
                  </label>
                  <label>Trial score (optional)
                    <input type="number" min={0} max={1000} step={1} value={nomForm.trial_score} placeholder="Enter the measured score"
                      onChange={(e) => setNomForm((prev) => ({ ...prev, trial_score: e.target.value }))} />
                  </label>
                  <label className="coach-nom-wide">Selection rationale (optional)
                    <textarea rows={3} value={nomForm.selection_rationale} placeholder="Why are you recommending this athlete?"
                      onChange={(e) => setNomForm((prev) => ({ ...prev, selection_rationale: e.target.value }))} />
                  </label>
                </div>
              </fieldset>
              <footer className="coach-nom-actions">
                <div role="status">{loading ? "Loading competition, team, and athlete lists..." : missing.length
                  ? <ul>{missing.map((text) => <li key={text}>{text}</li>)}</ul>
                  : "The nomination still requires confirmation and admin approval."}</div>
                <button type="submit" disabled={!canNominate || savingNomination}>{savingNomination ? "Submitting..." : "Submit nomination"}</button>
              </footer>
            </form>
          </div>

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
                const rawDate = r.created_at || "";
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

            const filtering = Boolean(leagueHistYear || leagueHistMonth || leagueHistBatch || leagueHistStudent);
            return (
              <section className="coach-nom-history" aria-labelledby="coach-nom-history-title">
                <header><h3 id="coach-nom-history-title">Nomination history</h3><span className="coach-nom-badge" role="status">{filteredNoms.length} {filteredNoms.length === 1 ? "record" : "records"}</span></header>
                <div className="coach-nom-filters">
                  <label>Year<select value={leagueHistYear} onChange={(e) => setLeagueHistYear(e.target.value)}>
                    <option value="">All years</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}
                  </select></label>
                  <label>Month<select value={leagueHistMonth} onChange={(e) => setLeagueHistMonth(e.target.value)}>
                    <option value="">All months</option>{monthNames.map((name, idx) => <option key={name} value={String(idx + 1).padStart(2, "0")}>{name}</option>)}
                  </select></label>
                  <label>Batch<select value={leagueHistBatch} onChange={(e) => {setLeagueHistBatch(e.target.value); setLeagueHistStudent("");}}>
                    <option value="">All batches</option>{batches.map((batch) => <option key={batch.batch_id} value={batch.name}>{batch.name}</option>)}
                  </select></label>
                  <label>Athlete<select value={leagueHistStudent} onChange={(e) => setLeagueHistStudent(e.target.value)}>
                    <option value="">All athletes</option>
                    {filteredStudentsForLeague.map((student) => <option key={student.user_code} value={student.user_code}>{student.full_name} ({student.user_code})</option>)}
                  </select></label>
                </div>
                {filtering && <button className="coach-nom-clear" type="button" onClick={() => {
                  setLeagueHistYear(""); setLeagueHistMonth(""); setLeagueHistBatch(""); setLeagueHistStudent("");
                }}>Clear filters</button>}
                {!filteredNoms.length ? <p className="coach-nom-empty">{loading ? "Loading nominations..." : allNoms.length ? "No nominations match these filters." : "No nominations have been recorded yet."}</p>
                  : Array.from(grouped.entries()).map(([label, items]) => <div key={label}>
                    <h4>{label}</h4>
                    <ul>{items.map((item) => <li key={item.roster_id}>
                      <div><strong>{item.athleteName} ({item.athlete_user_code})</strong>
                        <small>{item.teamName} | {item.roster_role.toLowerCase()}{item.trial_score != null ? " | Score: " + item.trial_score : ""}</small>
                        {item.selection_rationale && <small>{item.selection_rationale}</small>}
                      </div>
                      <div><span className="coach-nom-badge" data-status={item.status}>{item.status.replace(/_/g, " ").toLowerCase()}</span>
                        <small>{item.year === "Unknown" ? "Date unavailable" : new Date(item.dateIso).toLocaleDateString()}</small></div>
                    </li>)}</ul>
                  </div>)}
              </section>
            );
          })()}
        </section>
        );
      })()}

      {tab === "offline" && (() => {
        const pendingInvoices = invoices.filter((invoice) => invoice.status === "PENDING");
        const historyInvoices = invoices.filter((invoice) => invoice.status !== "PENDING");
        const formatAmount = (amount: number, currency: string) => {
          const code = currency.toUpperCase();
          try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: code }).format(amount / 100); }
          catch { return code + " " + (amount / 100).toFixed(2); }
        };
        const totals = new Map<string, number>();
        for (const invoice of pendingInvoices) {
          const code = invoice.currency.toUpperCase();
          totals.set(code, (totals.get(code) ?? 0) + invoice.amount_minor);
        }
        const invoiceUnavailable = invoiceLoadFailed && !loading;

        return (
        <section className="coach-pay" aria-labelledby="coach-pay-title">
          <header className="coach-pay-summary">
            <div>
              <h2 id="coach-pay-title">Outstanding balance</h2>
              <div className="coach-pay-total">
                {loading ? <strong>Updating balance...</strong> : invoiceUnavailable ? <strong>Balance unavailable</strong>
                  : totals.size ? Array.from(totals.entries()).map(([code, amount]) => <strong key={code}>{formatAmount(amount, code)}</strong>)
                  : <strong>No open invoices</strong>}
              </div>
            </div>
            {!invoiceUnavailable && !loading && <span>{pendingInvoices.length} open {pendingInvoices.length === 1 ? "invoice" : "invoices"}</span>}
          </header>
          <section className="coach-pay-invoices" aria-labelledby="coach-pay-invoices">
            <h3 id="coach-pay-invoices">Invoices to pay</h3>
            {invoiceUnavailable ? <p role="status">Invoices couldn&apos;t be loaded. Use Refresh to try again.</p> : loading ? <p role="status">Loading invoices...</p> : (
              pendingInvoices.length === 0 ? (
                coachMembership?.status !== "ACTIVE" ? (
                  <article className="coach-pay-row">
                    <div>
                      <strong>Annual IRSSPL Coach Membership</strong>
                      <small>Membership status: {(coachMembership?.status ?? "PENDING_PAYMENT").replace(/_/g, " ").toLowerCase()}</small>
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
                                  theme: { color: "#E66B35" },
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
                  </article>
                ) : <p>No pending invoices to pay.</p>
              ) : pendingInvoices.map((inv) => (
                <article className="coach-pay-row" key={inv.invoice_id}>
                  <div>
                    <strong>{inv.description || inv.invoice_number}</strong>
                    <small>{inv.invoice_number}</small>
                  </div>
                  <div className="coach-pay-amount">
                    <strong>{formatAmount(inv.amount_minor, inv.currency)}</strong>
                    <span className="coach-pay-badge" data-status="PENDING">Pending</span>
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
                                  theme: { color: "#E66B35" },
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
                </article>
              ))
            )}
              {activeGatewayOrder && (
                <div
                  style={{
                    background: "#FCE8DD",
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
                        color: "#5F1D00",
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                    >
                      Dismiss
                    </button>
                  </div>
                  <div style={{ fontSize: "0.84rem", color: "#5F1D00" }}>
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
                      <code style={{ fontSize: "0.78rem", color: "#5F1D00", wordBreak: "break-all" }}>
                        {activeGatewayOrder.upi_uri}
                      </code>
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.82rem", color: "#5F1D00" }}>
                      Razorpay Order ID <code>{activeGatewayOrder.order_id}</code> ready (Key:{" "}
                      <code>{activeGatewayOrder.key_id ?? "configured"}</code>). Once paid, webhook
                      settlement activates your membership automatically.
                    </div>
                  )}
                </div>
              )}

          </section>

          <section className="coach-pay-history" aria-labelledby="coach-pay-history">
            <header><h3 id="coach-pay-history">Payment history</h3>{!invoiceUnavailable && <span className="coach-pay-badge">{historyInvoices.length} {historyInvoices.length === 1 ? "record" : "records"}</span>}</header>
            {loading ? <p>Loading payment history...</p> : invoiceUnavailable ? <p>Payment history isn&apos;t available right now.</p>
              : !historyInvoices.length ? <p>No completed or cancelled payments yet.</p>
              : <ul>{historyInvoices.map((invoice) => <li key={invoice.invoice_id}>
                <div><strong>{invoice.description || invoice.invoice_number}</strong><small>{invoice.invoice_number}{invoice.payment_ref ? " | " + invoice.payment_ref : ""}</small></div>
                <strong>{formatAmount(invoice.amount_minor, invoice.currency)}</strong>
                <span className="coach-pay-badge" data-status={invoice.status}>{invoice.status.toLowerCase()}</span>
              </li>)}</ul>}
          </section>

          {earnings.length > 0 && <section className="coach-pay-history" aria-labelledby="coach-pay-earnings">
            <header><h3 id="coach-pay-earnings">Compensation &amp; commissions</h3><span className="coach-pay-badge">{earnings.length}</span></header>
            <ul>{earnings.map((item) => <li key={item.expense_id}>
              <div><strong>{item.description || item.category}</strong><small>{item.category} | {item.period_code}</small></div>
              <strong>{formatAmount(item.amount_minor, "INR")}</strong>
              <span className="coach-pay-badge">{item.status.replace(/_/g, " ").toLowerCase()}</span>
            </li>)}</ul>
          </section>}
        </section>
        );
      })()}

      {tab === "support" && <section className="coach-support" aria-label="Coach Help and Support"><MemberSupportInbox token={token} refreshSignal={supportRefresh} /></section>}
      {tab === "security" && <section className="coach-security" aria-label="Coach account security"><MemberSecurityPanel user={user} token={token} refreshSignal={securityRefresh} showProvisioningUri /></section>}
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

