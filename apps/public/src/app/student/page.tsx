"use client";

import { useCallback, useEffect, useState } from "react";
import {
  bilFinSpnApi,
  comPrvOffApi,
  evtResApi,
  getApiBaseUrl,
  membershipApi,
  orgApi,
  publicCatalogApi,
  safeLeaApi,
  studentApi,
  uploadProfilePhoto,
  type AcademyTransferItem,
  type AuthUser,
  type EnrollmentItem,
  type InvoiceItem,
  type LeagueTeamItem,
  type MedicalProfileData,
  type MembershipPlanItem,
  type NotificationItem,
  type OrgAcademyItem,
  type OrgBatchItem,
  type PersonalCoachingItem,
  type PrivacyRequestItem,
  type ProtestItem,
  type RefundItem,
  type SafetyIncidentItem,
  type StudentAnalyticsData,
  type StudentCompetitionsData,
  type StudentConsentData,
  type StudentMembershipDetail,
  type StudentProfileDetail,
  type StudentProfileOption,
  type StudentTrainingSummary,
  type TeamRosterItem,
} from "@irsspl/shared";
import {
  StudentSecurity,
  DigitalIdCardView,
  PerformanceTrendChart,
  ProtectedPortalGate,
  StudentAssignments,
  StudentSafety,
  StudentTraining,
  StudentPerformance,
  StudentCompetitions,
  StudentSupport,
} from "@irsspl/ui";

type TabKey =
  | "overview"
  | "profile"
  | "membership"
  | "academy"
  | "safety"
  | "training"
  | "analytics"
  | "competitions"
  | "invoices"
  | "consent"
  | "support"
  | "security";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Dashboard Overview" },
  { key: "profile", label: "My Profile" },
  { key: "membership", label: "Membership & Digital ID" },
  { key: "academy", label: "Batch & Teams" },
  { key: "safety", label: "Safety & Medical" },
  { key: "training", label: "Training, Attendance & Leave" },
  { key: "analytics", label: "Performance & Personal Bests" },
  { key: "competitions", label: "Competitions & BYOC" },
  { key: "invoices", label: "Payments, Invoices & Refunds" },
  { key: "consent", label: "Notifications & Privacy" },
  { key: "support", label: "Help & Support" },
  { key: "security", label: "Account Security & Sessions" },
];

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
  background: "#E66B35", color: "#000000",
  fontWeight: 700,
  fontSize: "0.84rem",
  cursor: "pointer",
};

const EMPTY_MEDICAL_DRAFT = {
  blood_group: "",
  medical_details: "",
  allergies: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  fitness_declared: true,
};

function StudentWorkspace({
  user,
  token,
  activeTab,
  onSwitchTab,
  onAccountTypeChange,
}: {
  user: AuthUser;
  token: string;
  activeTab: TabKey;
  onSwitchTab: (tab: TabKey) => void;
  onAccountTypeChange?: (isParent: boolean) => void;
}) {
  const tab = activeTab;
  const redesignedTab = tab === "academy" || tab === "safety" || tab === "training" || tab === "analytics" || tab === "competitions" || tab === "invoices" || tab === "consent" || tab === "support" || tab === "security";
  const [profiles, setProfiles] = useState<StudentProfileOption[]>([]);
  const isParentAccount = profiles.some(
    (p) => p.relationship === "WARD" || p.account_type === "PARENT"
  );
  useEffect(() => {
    onAccountTypeChange?.(isParentAccount);
  }, [isParentAccount, onAccountTypeChange]);
  const [activeCode, setActiveCode] = useState<string>(user.user_code);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [privacyFeedback, setPrivacyFeedback] = useState<{ code: string; kind: "error" | "notice"; text: string } | null>(null);
  const [supportRefresh, setSupportRefresh] = useState(0);
  const [securityRefresh, setSecurityRefresh] = useState(0);

  const [profile, setProfile] = useState<StudentProfileDetail | null>(null);
  const [membership, setMembership] = useState<StudentMembershipDetail | null>(null);
  const [training, setTraining] = useState<StudentTrainingSummary | null>(null);
  const [trainingCode, setTrainingCode] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<StudentAnalyticsData | null>(null);
  const [analyticsCode, setAnalyticsCode] = useState<string | null>(null);
  const [competitions, setCompetitions] = useState<StudentCompetitionsData | null>(null);
  const [competitionsCode, setCompetitionsCode] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [invoicesCode, setInvoicesCode] = useState<string | null>(null);
  const [consent, setConsent] = useState<StudentConsentData | null>(null);
  const [consentCode, setConsentCode] = useState<string | null>(null);
  const [privacyBusy, setPrivacyBusy] = useState<"media_consent" | "marketing_consent" | "export" | "request" | null>(null);
  const [plans, setPlans] = useState<MembershipPlanItem[]>([]);
  const [academies, setAcademies] = useState<OrgAcademyItem[]>([]);
  const [batches, setBatches] = useState<OrgBatchItem[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);
  const [transfers, setTransfers] = useState<AcademyTransferItem[]>([]);
  const [personalCoaching, setPersonalCoaching] = useState<PersonalCoachingItem[]>([]);
  const [medical, setMedical] = useState<MedicalProfileData | null>(null);
  const [incidents, setIncidents] = useState<SafetyIncidentItem[]>([]);
  const [teams, setTeams] = useState<LeagueTeamItem[]>([]);
  const [teamRosters, setTeamRosters] = useState<Record<string, TeamRosterItem[]>>({});
  const [batchUnavailable, setBatchUnavailable] = useState(false);
  const [teamUnavailable, setTeamUnavailable] = useState(false);
  const [refunds, setRefunds] = useState<RefundItem[] | null>(null);
  const [protests, setProtests] = useState<ProtestItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [privacyReqs, setPrivacyReqs] = useState<PrivacyRequestItem[]>([]);
  const [certificates, setCertificates] = useState<
    Array<{
      certificate_id: string;
      certificate_code: string;
      event_id: string;
      athlete_code: string;
      athlete_name: string;
      category: string;
      medal: string;
      status: string;
      revoked_reason: string | null;
      issued_at: string;
      download_pdf_url: string;
    }>
  >([]);
  const [sseUnreadCount, setSseUnreadCount] = useState<number | null>(null);

  const [medForm, setMedForm] = useState(EMPTY_MEDICAL_DRAFT);
  const [medFormCode, setMedFormCode] = useState(activeCode);
  const activeMedForm = medFormCode === activeCode ? medForm : EMPTY_MEDICAL_DRAFT;
  const [incForm, setIncForm] = useState({
    scope_type: "TRAINING" as "TRAINING" | "COMPETITION" | "SAFEGUARDING",
    severity: "MEDIUM" as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
    is_safeguarding: false,
    description: "",
  });
  const [submittingOfflineProof, setSubmittingOfflineProof] = useState(false);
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
  const [privacyForm, setPrivacyForm] = useState({
    request_type: "DATA_EXPORT" as "DATA_EXPORT" | "CORRECTION" | "DELETION" | "CONSENT_WITHDRAWAL",
    details: "",
  });

  const [physicalCard, setPhysicalCard] = useState(false);
  const [enrollForm, setEnrollForm] = useState({
    batch_id: "",
    enrollment_type: "PRIMARY" as "PRIMARY" | "CROSS_ACADEMY_TRAINING",
  });
  const [transferForm, setTransferForm] = useState({
    to_academy_id: "",
    reason: "",
    effective_date: new Date().toISOString().slice(0, 10),
  });
  const [pcForm, setPcForm] = useState({
    academy_id: "",
    coach_user_code: "",
    schedule_notes: "",
  });

  const [leaveForm, setLeaveForm] = useState({
    from_date: "",
    to_date: "",
    reason: "",
  });

  const [entryForm, setEntryForm] = useState({
    event_id: "",
    category: "300m Time Trial",
    coach_user_code: "",
  });

  const [profileForm, setProfileForm] = useState({
    full_name: "",
    mobile: "",
    address: "",
    pin_code: "",
  });

  const [childForm, setChildForm] = useState({
    full_name: "",
    dob: "",
    gender: "Female",
    blood_group: "O+",
    relationship: "Parent",
    skate_type: "INLINE" as "QUAD" | "INLINE",
    skill_level: "BEGINNER",
    academy_preference: "",
    medical_notes: "",
    allergies: "",
    fitness_declared: true,
    guardian_consent_verified: true,
    media_consent: false,
  });

  const refreshData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        opts,
        prof,
        mem,
        trn,
        ana,
        cmp,
        inv,
        cns,
        plns,
        acads,
        btchs,
        enrs,
        trns,
        pcs,
        med,
        incs,
        tms,
        refs,
        prots,
        notifs,
        preqs,
        certs,
      ] = await Promise.all([
        studentApi.listProfiles(token),
        studentApi.profile(token, activeCode),
        studentApi.membership(token, activeCode),
        studentApi.training(token, activeCode),
        studentApi.analytics(token, activeCode),
        studentApi.competitions(token, activeCode),
        studentApi.invoices(token, activeCode),
        studentApi.consent(token, activeCode),
        membershipApi.listPlans().catch(() => []),
        orgApi.listAcademies(token).catch(() => []),
        orgApi.listBatches(token).catch(() => []),
        orgApi.listEnrollments(token, activeCode).catch(() => null),
        orgApi.listTransfers(token, activeCode).catch(() => []),
        orgApi.listPersonalCoaching(token, activeCode).catch(() => []),
        safeLeaApi.getMedical(token, activeCode).catch(() => null),
        safeLeaApi.listIncidents(token).catch(() => []),
        safeLeaApi.listTeams(token).catch(() => null),
        bilFinSpnApi.listRefunds(token).catch(() => null),
        evtResApi.listProtests(token).catch(() => []),
        comPrvOffApi.listNotifications(token).catch(() => []),
        comPrvOffApi.listPrivacyRequests(token).catch(() => []),
        evtResApi.listMyCertificates(token).catch(() => []),
      ]);
      setProfiles(opts);
      setProfile(prof);
      setProfileForm({
        full_name: prof.full_name || "",
        mobile: prof.mobile || "",
        address: prof.address || "",
        pin_code: prof.pin_code || "",
      });
      setMembership(mem);
      setTraining(trn);
      setTrainingCode(activeCode);
      setAnalytics(ana);
      setAnalyticsCode(activeCode);
      setCompetitions(cmp);
      setCompetitionsCode(activeCode);
      setInvoices(inv);
      setInvoicesCode(activeCode);
      setConsent(cns);
      setConsentCode(activeCode);
      setPlans(plns);
      setAcademies(acads);
      setBatches(btchs);
      setEnrollments(enrs ?? []);
      setBatchUnavailable(enrs === null);
      setTransfers(trns);
      setPersonalCoaching(pcs);
      setMedical(med);
      if (med) {
        setMedFormCode(activeCode);
        setMedForm({
          blood_group: med.blood_group || "",
          medical_details: med.medical_details || "",
          allergies: med.allergies || "",
          emergency_contact_name: med.emergency_contact_name || "",
          emergency_contact_phone: med.emergency_contact_phone || "",
          fitness_declared: med.fitness_declared,
        });
      }
      setIncidents(incs);
      setRefunds(refs);
      setProtests(prots);
      setNotifications(notifs);
      setPrivacyReqs(preqs);
      setCertificates(Array.isArray(certs) ? certs : []);
      let rosterUnavailable = tms === null;
      const rosterMap: Record<string, TeamRosterItem[]> = {};
      await Promise.all(
        (tms ?? []).map(async (tm) => {
          const result = await safeLeaApi.listTeamRosters(token, tm.team_id).catch(() => null);
          if (result === null) rosterUnavailable = true;
          rosterMap[tm.team_id] = result ?? [];
        })
      );
      setTeams(tms ?? []);
      setTeamRosters(rosterMap);
      setTeamUnavailable(rosterUnavailable);
      if (cmp.competitions.length > 0 && !entryForm.event_id) {
        setEntryForm((prev) => ({ ...prev, event_id: cmp.competitions[0].event_id }));
      }
      if (btchs.length > 0 && !enrollForm.batch_id) {
        setEnrollForm((prev) => ({ ...prev, batch_id: btchs[0].batch_id }));
      }
      if (acads.length > 0 && !transferForm.to_academy_id) {
        setTransferForm((prev) => ({ ...prev, to_academy_id: acads[0].academy_id }));
        setPcForm((prev) => ({ ...prev, academy_id: acads[0].academy_id }));
      }
    } catch (err) {
      setBatchUnavailable(true);
      setTeamUnavailable(true);
      setError(err instanceof Error ? err.message : "Failed to load student portal.");
    } finally {
      setLoading(false);
    }
  }, [token, activeCode, entryForm.event_id, enrollForm.batch_id, transferForm.to_academy_id]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  useEffect(() => {
    let active = true;
    void fetch(publicCatalogApi.streamEventsUrl(true), {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.text() : ""))
      .then((body) => {
        if (!active || !body) return;
        const match = body.match(/data:\s*(\{.*\})/);
        if (match) {
          const parsed = JSON.parse(match[1]) as { unread_count?: number };
          if (typeof parsed.unread_count === "number") {
            setSseUnreadCount(parsed.unread_count);
          }
        }
      })
      .catch(() => {
        // Real-time stream falls back gracefully to fetched notifications list.
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await studentApi.submitLeave(token, leaveForm, activeCode);
      setNotice("Leave request submitted.");
      setLeaveForm({ from_date: "", to_date: "", reason: "" });
      await refreshData();
      return null;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to submit leave request.";
      setError(message);
      return message;
    }
  }

  async function handleEnterCompetition(e: React.FormEvent) {
    e.preventDefault();
    if (!entryForm.event_id) return;
    setError(null);
    setNotice(null);
    try {
      const res = await studentApi.enterCompetition(
        token,
        entryForm.event_id,
        {
          category: entryForm.category,
          coach_user_code: entryForm.coach_user_code.trim() || undefined,
        },
        activeCode
      );
      setNotice(
        `Entered ${res.event_code}${res.byoc_status !== "NONE" ? ` (BYOC status: ${res.byoc_status})` : ""
        }.`
      );
      setEntryForm((prev) => ({ ...prev, coach_user_code: "" }));
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Competition entry failed.");
    }
  }

  return (
    <div className={redesignedTab ? "irsspl-assignment-page" : undefined} style={{ display: "grid", gap: 18 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div className={redesignedTab ? "irsspl-assignment-heading" : undefined}>
          <h2
            style={{
              margin: 0,
              fontFamily: "'Manrope', 'Inter', sans-serif",
              fontSize: "clamp(1.75rem, 2.5vw, 2.2rem)",
              fontWeight: 800,
              letterSpacing: "-0.02em",
              color: "#421500",
            }}
          >
            {tab === "security" ? "Account Security & Sessions" : tab === "support" ? "Help & Support" : tab === "consent" ? "Notifications & Privacy" : tab === "invoices" ? "Payments, Invoices & Refunds" : tab === "competitions" ? "Competitions & BYOC" : tab === "analytics" ? "Performance & Personal Bests" : tab === "training" ? "Training, Attendance & Leave" : tab === "safety" ? "Safety & Medical" : tab === "academy" ? "Batch & Teams" : (profile?.full_name || user.full_name)}
          </h2>
          {redesignedTab ? (
            <p className="irsspl-assignment-profile">
              <strong>{profile?.full_name || user.full_name}</strong>
              <span className="irsspl-assignment-id" aria-label={"Active User ID: " + activeCode}>{activeCode}</span>
            </p>
          ) : (
            <p style={{ margin: "4px 0 8px", fontSize: "0.88rem", color: "#785747" }}>
              Active User ID: <strong style={{ color: "#421500" }}>{activeCode}</strong>
            </p>
          )}
          <div
            aria-hidden="true"
            style={{
              width: 56,
              height: 4,
              borderRadius: 9999,
              background: "#E66B35",
            }}
          />
        </div>

        <div className={redesignedTab ? "irsspl-assignment-actions" : undefined} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {profiles.length > 1 && (
            <select
              aria-label="Switch athlete profile"
              style={{
                ...inputStyle,
                width: "auto",
                background: "#FFFFFF",
                border: "1px solid #E7D9D0",
                borderRadius: 12,
                color: "#421500",
                fontWeight: 600,
                boxShadow: "0 2px 8px rgba(16, 24, 32, 0.04)",
              }}
              value={activeCode}
              onChange={(e) => {
                const nextCode = e.target.value;
                if (nextCode === activeCode) return;
                setLoading(true);
                setActiveCode(nextCode);
                setIncForm((prev) => ({ ...prev, description: "" }));
                setLeaveForm({ from_date: "", to_date: "", reason: "" });
              }}
            >
              {profiles.map((p) => (
                <option key={p.user_code} value={p.user_code}>
                  {p.full_name} — {p.relationship === "SELF" ? (isParentAccount ? "Parent Account" : "Student Account") : "Child (< 18)"}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => { if (tab === "support") setSupportRefresh((count) => count + 1); else if (tab === "security") setSecurityRefresh((count) => count + 1); else void refreshData(); }}
            disabled={redesignedTab && loading && tab !== "support" && tab !== "security"}
            className={redesignedTab ? "irsspl-btn irsspl-assignment-refresh irsspl-student-refresh" : "irsspl-btn irsspl-student-refresh"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              borderRadius: 9999,
              border: "1px solid #947668",
              background: "#FFFFFF",
              color: "#421500",
              minHeight: redesignedTab ? 44 : undefined,
              padding: "10px 18px",
              fontSize: "0.86rem",
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: "none",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            background: "#fef2f2",
            color: redesignedTab ? "#89320F" : "#E66B35",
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
          role={tab === "safety" || tab === "training" || tab === "competitions" ? "status" : undefined}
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
        const formatStatus = (raw: string) =>
          raw
            .toLowerCase()
            .split("_")
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ");
        const medalRank: Record<string, number> = { GOLD: 1, SILVER: 2, BRONZE: 3, PARTICIPATION: 4 };
        const activeCerts = certificates.filter((c) => c.status === "ACTIVE");
        const sortedCerts = [...activeCerts].sort(
          (a, b) => (medalRank[a.medal] ?? 9) - (medalRank[b.medal] ?? 9)
        );
        const podiumResults = (analytics?.official_results ?? [])
          .filter((r) => r.position > 0)
          .sort((a, b) => a.position - b.position);
        const topWinLabel =
          sortedCerts.length > 0
            ? `${sortedCerts[0].medal} · ${sortedCerts[0].category}`
            : podiumResults.length > 0
              ? `#${podiumResults[0].position} · ${podiumResults[0].category}`
              : "No wins yet";
        const sessionCount = training?.attendance.length ?? 0;
        const attendancePct = sessionCount > 0 && training ? training.attendance_percentage : 0;
        const attendanceValue = sessionCount > 0 ? `${attendancePct}%` : "No sessions";
        const bestTimeLabel =
          analytics && analytics.training_timings.length > 0
            ? `${(Math.min(...analytics.training_timings.map((t) => t.elapsed_ms)) / 1000).toFixed(2)}s`
            : "No runs yet";
        const pendingDues = (
          invoices
            .filter((i) => i.status === "PENDING")
            .reduce((acc, i) => acc + i.amount_minor, 0) / 100
        ).toFixed(2);
        const totalInvoices = invoices.length;
        const paidPct =
          totalInvoices > 0
            ? Math.round((invoices.filter((i) => i.status === "PAID").length / totalInvoices) * 100)
            : 0;
        const enteredComps = competitions?.my_entries.length ?? 0;
        const openComps = competitions?.competitions.length ?? 0;
        const compPct = openComps > 0 ? Math.min(100, Math.round((enteredComps / openComps) * 100)) : 0;
        const rawMembershipStatus = membership?.status ?? profile?.account_status ?? "PENDING";
        const recentWins =
          activeCerts.length > 0
            ? activeCerts.slice(0, 5).map((c) => ({
              id: c.certificate_id,
              title: `${c.medal} — ${c.category}`,
              code: c.certificate_code,
              date: c.issued_at.slice(0, 10),
              status: formatStatus(c.status),
            }))
            : podiumResults.slice(0, 5).map((r) => ({
              id: r.result_id,
              title: `#${r.position} — ${r.category}`,
              code: `${(r.official_time_ms / 1000).toFixed(2)}s`,
              date: formatStatus(r.result_status),
              status: formatStatus(r.result_status),
            }));
        const progressPoints =
          analytics && analytics.training_timings.length > 0
            ? analytics.training_timings.slice(0, 10).map((t) => ({
              label: t.session_label,
              value: t.elapsed_ms,
              subtitle: `${t.distance_m}m`,
            }))
            : (analytics?.official_results ?? []).slice(0, 10).map((r) => ({
              label: r.category,
              value: r.official_time_ms,
              subtitle: `#${r.position} · ${r.result_status}`,
            }));

        const hasPaidInvoice = invoices.some((i) => i.status === "PAID");
        const hasPendingInvoice = invoices.some((i) => i.status === "PENDING");
        const memActive = membership?.status === "ACTIVE";
        const accountReviewed = user.status === "ACTIVE" || memActive;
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
              targetTab: "profile",
            },
            {
              label: "Membership Payment",
              done: hasPaidInvoice || (!hasPendingInvoice && invoices.length > 0) || memActive,
              statusText: hasPaidInvoice || memActive ? "Paid" : hasPendingInvoice ? "Payment Due" : "Pending",
              targetTab: "invoices",
            },
            {
              label: "Payment Verification",
              done: hasPaidInvoice || memActive,
              statusText: hasPaidInvoice || memActive ? "Verified" : "Awaiting Verification",
              targetTab: "invoices",
            },
            {
              label: "Account Review",
              done: accountReviewed,
              statusText: accountReviewed ? "Approved" : "Pending Review",
              targetTab: "profile",
            },
            {
              label: "Membership Activated",
              done: memActive,
              statusText: memActive ? "Active" : formatStatus(rawMembershipStatus),
              targetTab: "membership",
            },
          ];
        const showOnboardingTracker = !memActive || user.status === "ACTIVE_LIMITED";

        return (
          <div style={{ display: "grid", gap: 20 }}>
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
                  <strong style={{ fontSize: "1rem", color: "#421500" }}>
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
            {/* Top Row: 3 Distinct KPI Card Styles (2x2) + Progress Overview */}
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
                {/* A. Orange Performance Card: Top Win */}
                <div
                  className="irsspl-kpi-card irsspl-card-orange"
                  style={{
                    color: "#FFFFFF",
                    padding: "18px",
                    display: "grid",
                    gap: 14,
                    alignContent: "space-between",
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      background: "#FFFFFF",
                      color: "#E66B35",
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  </div>
                  <div>
                    <div
                      style={{
                        fontFamily: "'Rajdhani', 'Manrope', sans-serif",
                        fontSize: "1.45rem",
                        fontWeight: 700,
                        lineHeight: 1.15,
                        textShadow: "0 1px 2px rgba(16, 24, 32, 0.25)",
                      }}
                    >
                      {topWinLabel}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 8,
                        fontSize: "0.78rem",
                        color: "#FCE8DD",
                        fontWeight: 600,
                      }}
                    >
                      <span>Top Win</span>
                      <span>{activeCerts.length} verified</span>
                    </div>
                  </div>
                </div>

                {/* B. Dark Sports Card: Membership */}
                <div
                  className="irsspl-kpi-card irsspl-card-dark"
                  style={{
                    position: "relative",
                    overflow: "hidden",
                    color: "#FFFFFF",
                    padding: "18px",
                    display: "grid",
                    gap: 14,
                    alignContent: "space-between",
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                    <path d="M 110 120 Q 150 55 210 25" fill="none" stroke="#E66B35" strokeWidth="2.5" />
                    <path d="M 135 120 Q 170 70 215 48" fill="none" stroke="#FCF8F5" strokeWidth="1.5" opacity="0.5" />
                  </svg>
                  <div
                    style={{
                      position: "relative",
                      zIndex: 1,
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      background: "#FFFFFF",
                      color: "#5F1D00",
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 800,
                      fontSize: "0.8rem",
                    }}
                  >
                    ID
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div
                      style={{
                        fontFamily: "'Rajdhani', 'Manrope', sans-serif",
                        fontSize: "1.35rem",
                        fontWeight: 700,
                        lineHeight: 1.15,
                      }}
                    >
                      {formatStatus(rawMembershipStatus)}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 8,
                        fontSize: "0.76rem",
                        color: "#F4A27F",
                        fontWeight: 600,
                      }}
                    >
                      <span>Membership</span>
                      <span>{membership?.card_number || activeCode}</span>
                    </div>
                  </div>
                </div>

                {/* C. Clean White Card: Attendance Rate */}
                <div
                  className="irsspl-kpi-card irsspl-card-clean"
                  style={{
                    position: "relative",
                    overflow: "hidden",
                    color: "#421500",
                    padding: "18px",
                    display: "grid",
                    gap: 14,
                    alignContent: "space-between",
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 180 120" style={{ position: "absolute", right: 0, top: 0, width: "65%", height: "100%", pointerEvents: "none" }}>
                    <polygon points="90,0 180,0 180,90" fill="#E7D9D0" opacity="0.45" />
                  </svg>
                  <div
                    style={{
                      position: "relative",
                      zIndex: 1,
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      background: "#FCE8DD",
                      color: "#E66B35",
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div
                      style={{
                        fontFamily: "'Rajdhani', 'Manrope', sans-serif",
                        fontSize: "1.65rem",
                        fontWeight: 700,
                        lineHeight: 1.1,
                        color: "#421500",
                      }}
                    >
                      {attendanceValue}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 8,
                        fontSize: "0.78rem",
                        color: "#785747",
                        fontWeight: 600,
                      }}
                    >
                      <span>Attendance Rate</span>
                      <span>{sessionCount} sessions</span>
                    </div>
                  </div>
                </div>

                {/* B. Dark Sports Card: Personal Best */}
                <div
                  className="irsspl-kpi-card irsspl-card-dark"
                  style={{
                    position: "relative",
                    overflow: "hidden",
                    color: "#FFFFFF",
                    padding: "18px",
                    display: "grid",
                    gap: 14,
                    alignContent: "space-between",
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                    <path d="M 105 120 Q 145 55 205 22" fill="none" stroke="#E66B35" strokeWidth="2.5" />
                    <path d="M 130 120 Q 168 72 212 46" fill="none" stroke="#FCF8F5" strokeWidth="1.5" opacity="0.5" />
                  </svg>
                  <div
                    style={{
                      position: "relative",
                      zIndex: 1,
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      background: "#FFFFFF",
                      color: "#5F1D00",
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="13" r="8" />
                      <path d="M12 9v4l2.5 2.5M9 2h6" />
                    </svg>
                  </div>
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div
                      style={{
                        fontFamily: "'Rajdhani', 'Manrope', sans-serif",
                        fontSize: "1.55rem",
                        fontWeight: 700,
                        lineHeight: 1.15,
                      }}
                    >
                      {bestTimeLabel}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 8,
                        fontSize: "0.78rem",
                        color: "#F4A27F",
                        fontWeight: 600,
                      }}
                    >
                      <span>Personal Best</span>
                      <span>{analytics?.training_timings.length ?? 0} runs</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Card: Clean White Progress Overview */}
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
                  <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#421500" }}>
                    Progress Overview
                  </strong>
                  <button
                    type="button"
                    onClick={() => onSwitchTab("analytics")}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      border: "none",
                      background: "var(--brand-black)",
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
                    { label: "Training Attendance", pct: attendancePct, emptyNote: sessionCount === 0 ? "No sessions yet" : undefined },
                    { label: "Competition Entries", pct: compPct },
                    { label: "Invoices Cleared", pct: paidPct },
                  ].map((bar) => (
                    <div key={bar.label} style={{ display: "grid", gap: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "#785747", fontWeight: 600 }}>
                        <span>{bar.label}</span>
                        <span style={{ color: "#421500", fontWeight: 700 }}>{bar.emptyNote ? `${bar.pct}% · ${bar.emptyNote}` : `${bar.pct}%`}</span>
                      </div>
                      <div style={{ height: 16, borderRadius: 9999, background: "#E7D9D0", overflow: "hidden" }}>
                        {bar.pct > 0 && (
                          <div
                            className="irsspl-progress-fill"
                            style={{
                              width: `${Math.min(100, bar.pct)}%`,
                              height: "100%",
                              borderRadius: 9999,
                              background: "#E66B35",
                            }}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {progressPoints.length > 0 && (
                  <PerformanceTrendChart title="Progress Graph" unit="ms" points={progressPoints} />
                )}
              </div>
            </div>

            {/* Bottom Row: Motivational Recent Wins + Clean Quick Overview */}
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
                  <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#421500" }}>
                    Recent Wins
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
                    {recentWins.length} recorded
                  </span>
                </div>
                {recentWins.length === 0 ? (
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
                      <circle cx="14" cy="18" r="2.2" fill="#E66B35" />
                      <circle cx="50" cy="16" r="2.2" fill="#F4A27F" />
                    </svg>
                    <div style={{ fontWeight: 800, fontSize: "1rem", color: "#421500" }}>
                      Your journey starts here.
                    </div>
                    <p style={{ margin: 0, fontSize: "0.84rem", color: "#785747", maxWidth: 320 }}>
                      Compete, improve your performance and earn your first achievement.
                    </p>
                  </div>
                ) : (
                  <div className="irsspl-table-wrap">
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #E7D9D0", textAlign: "left", color: "#785747", fontSize: "0.74rem", textTransform: "uppercase" }}>
                          <th style={{ padding: "8px 6px" }}>Win / Event</th>
                          <th style={{ padding: "8px 6px" }}>Ref / Time</th>
                          <th style={{ padding: "8px 6px" }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentWins.map((w) => (
                          <tr key={w.id} style={{ borderBottom: "1px solid #FCF8F5" }}>
                            <td style={{ padding: "10px 6px", fontWeight: 700, color: "#421500" }}>{w.title}</td>
                            <td style={{ padding: "10px 6px", color: "#785747" }}>{w.code} · {w.date}</td>
                            <td style={{ padding: "10px 6px", fontWeight: 700, color: "#5F1D00" }}>{w.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#421500" }}>
                  Quick Overview
                </strong>
                <div style={{ display: "grid", gap: 12 }}>
                  <div style={{ borderLeft: "3px solid #E66B35", paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#421500" }}>
                      Pending Dues: INR {pendingDues}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#785747" }}>
                      {invoices.filter((i) => i.status === "PENDING").length} pending invoices
                    </div>
                  </div>
                  <div style={{ borderLeft: "3px solid #E66B35", paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#421500" }}>
                      Competitions: {openComps} open · {enteredComps} entered
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#785747" }}>
                      Official circuit schedule
                    </div>
                  </div>
                  <div style={{ borderLeft: "3px solid #E66B35", paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#421500" }}>
                      Alerts: {notifications.length} {sseUnreadCount !== null ? `· ${sseUnreadCount} unread` : ""}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#785747" }}>
                      Live notification stream
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
                  <button
                    type="button"
                    className="irsspl-btn"
                    onClick={() => onSwitchTab("membership")}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      borderRadius: 9999,
                      border: "none",
                      background: "#E66B35",
                      color: "#421500",
                      padding: "10px 18px",
                      fontSize: "0.84rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      boxShadow: "0 8px 20px rgba(24, 35, 35, 0.13)",
                    }}
                  >
                    Digital ID
                  </button>
                  <button
                    type="button"
                    className="irsspl-nav-pill"
                    onClick={() => onSwitchTab("invoices")}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      borderRadius: 9999,
                      border: "1.5px solid #E66B35",
                      background: "#FFFFFF",
                      color: "#5F1D00",
                      padding: "9px 16px",
                      fontSize: "0.84rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Pay
                  </button>
                  <button
                    type="button"
                    className="irsspl-nav-pill"
                    onClick={() => onSwitchTab("competitions")}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      borderRadius: 9999,
                      border: "1.5px solid #E66B35",
                      background: "#FFFFFF",
                      color: "#5F1D00",
                      padding: "9px 16px",
                      fontSize: "0.84rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Competitions
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === "profile" && profile && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 270px), 1fr))",
            gap: 20,
            alignItems: "start",
          }}
        >
          {/* Left Profile Summary Card */}
          <div
            style={{
              background: "#FCF8F5",
              border: "1px solid #E7D9D0",
              borderRadius: 16,
              padding: 22,
              display: "grid",
              gap: 14,
              justifyItems: "center",
              textAlign: "center",
            }}
          >
            <div style={{ position: "relative" }}>
              <div
                style={{
                  width: 132,
                  height: 132,
                  borderRadius: 16,
                  overflow: "hidden",
                  background: "#FCF8F5",
                  border: "2px solid #E7D9D0",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "2.2rem",
                  fontWeight: 800,
                  color: "#ffffff",
                }}
              >
                {profile.photo_url ? (
                  <img
                    src={`${getApiBaseUrl()}${profile.photo_url}`}
                    alt={profile.full_name}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  profile.full_name.slice(0, 2).toUpperCase()
                )}
              </div>
              <label
                htmlFor="portal-photo-input"
                title="Change profile photo"
                style={{
                  position: "absolute",
                  right: -6,
                  bottom: -6,
                  width: 34,
                  height: 34,
                  borderRadius: 9999,
                  background: "#E66B35", color: "#000000",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.9rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  border: "2px solid #FFFFFF",
                }}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
                <input
                  id="portal-photo-input"
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  style={{ display: "none" }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setError(null);
                    setNotice(null);
                    try {
                      const uploaded = await uploadProfilePhoto(file);
                      await studentApi.updateProfile(
                        token,
                        {
                          full_name: profileForm.full_name || profile.full_name,
                          mobile: profileForm.mobile || profile.mobile || "0000000000",
                          address: profileForm.address || undefined,
                          pin_code: profileForm.pin_code || undefined,
                          photo_id: uploaded.photo_id,
                        },
                        activeCode
                      );
                      setNotice("Profile photo updated.");
                      await refreshData();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Photo upload failed.");
                    } finally {
                      e.target.value = "";
                    }
                  }}
                />
              </label>
            </div>

            <div>
              <h3 style={{ margin: "0 0 4px", fontSize: "1.2rem", color: "#5F1D00" }}>
                {profile.full_name}
              </h3>
              <div style={{ fontSize: "0.84rem", color: "#785747" }}>
                {profile.address
                  ? `${profile.address}${profile.pin_code ? `, ${profile.pin_code}` : ""}`
                  : profile.academy_preference || "IRSSPL Member"}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: "#FCF8F5",
                  color: "#E66B35",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  fontFamily: "monospace",
                }}
              >
                {profile.user_code}
              </span>
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: "#E6F4EA",
                  color: "#1E6B3A",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                }}
              >
                {profile.account_status}
              </span>
            </div>

            <div
              style={{
                width: "100%",
                borderTop: "1px solid #E7D9D0",
                paddingTop: 12,
                display: "grid",
                gap: 4,
                fontSize: "0.8rem",
                color: "#785747",
              }}
            >
              <div>
                Blood Group: <strong>{profile.blood_group || "Restricted"}</strong>
              </div>
              <div>
                DOB: <strong>{profile.dob || "Restricted"}</strong>
              </div>
            </div>
          </div>

          {/* Right User Information Card (Read-Only) */}
          <div
            style={{
              background: "#FCF8F5",
              border: "1px solid #E7D9D0",
              borderRadius: 16,
              padding: 22,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "#5F1D00" }}>
              User Information
            </div>
            <div>
              <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>Name</div>
              <input
                disabled
                readOnly
                style={{ ...inputStyle, opacity: 0.85 }}
                value={profileForm.full_name}
              />
            </div>
            <div>
              <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>Email</div>
              <input
                disabled
                readOnly
                style={{ ...inputStyle, opacity: 0.85 }}
                value={profile.email || ""}
              />
            </div>
            <div>
              <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>Phone</div>
              <input
                disabled
                readOnly
                style={{ ...inputStyle, opacity: 0.85 }}
                value={profileForm.mobile}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>Address</div>
                <input
                  disabled
                  readOnly
                  style={{ ...inputStyle, opacity: 0.85 }}
                  value={profileForm.address}
                />
              </div>
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>PIN Code</div>
                <input
                  disabled
                  readOnly
                  style={{ ...inputStyle, opacity: 0.85 }}
                  value={profileForm.pin_code}
                />
              </div>
            </div>
          </div>
          {isParentAccount && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              setNotice(null);
              try {
                const added = await studentApi.addChild(token, {
                  ...childForm,
                  academy_preference: childForm.academy_preference.trim() || undefined,
                  medical_notes: childForm.medical_notes.trim() || undefined,
                  allergies: childForm.allergies.trim() || undefined,
                });
                setNotice(
                  `Child ${added.full_name} (${added.user_code}) added. Switch to their profile from the top-right selector.`
                );
                setChildForm({
                  full_name: "",
                  dob: "",
                  gender: "Female",
                  blood_group: "O+",
                  relationship: "Parent",
                  skate_type: "INLINE",
                  skill_level: "BEGINNER",
                  academy_preference: "",
                  medical_notes: "",
                  allergies: "",
                  fitness_declared: true,
                  guardian_consent_verified: true,
                  media_consent: false,
                });
                await refreshData();
                setActiveCode(added.user_code);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to add child.");
              }
            }}
            style={{
              gridColumn: "1 / -1",
              background: "#FFFFFF",
              border: "1px solid #E7D9D0",
              borderRadius: 16,
              padding: 20,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: "1.02rem", color: "#421500" }}>
              Parent / Guardian — Add Child (Under 18 Only)
            </div>
            <div style={{ fontSize: "0.82rem", color: "#785747" }}>
              Students 18 and older must register independently and cannot be added as wards.
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
                gap: 10,
              }}
            >
              <input
                required
                placeholder="Child Full Name"
                style={inputStyle}
                value={childForm.full_name}
                onChange={(e) => setChildForm({ ...childForm, full_name: e.target.value })}
              />
              <input
                required
                type="date"
                title="Child Date of Birth (Under 18)"
                style={inputStyle}
                value={childForm.dob}
                onChange={(e) => setChildForm({ ...childForm, dob: e.target.value })}
              />
              <select
                style={inputStyle}
                value={childForm.gender}
                onChange={(e) => setChildForm({ ...childForm, gender: e.target.value })}
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
              <select
                style={inputStyle}
                value={childForm.blood_group}
                onChange={(e) => setChildForm({ ...childForm, blood_group: e.target.value })}
              >
                {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
              <select
                style={inputStyle}
                value={childForm.skate_type}
                onChange={(e) =>
                  setChildForm({ ...childForm, skate_type: e.target.value as "QUAD" | "INLINE" })
                }
              >
                <option value="INLINE">Inline</option>
                <option value="QUAD">Quad</option>
              </select>
              <select
                style={inputStyle}
                value={childForm.skill_level}
                onChange={(e) => setChildForm({ ...childForm, skill_level: e.target.value })}
              >
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
              </select>
              <input
                placeholder="Relationship (e.g. Father / Mother)"
                style={inputStyle}
                value={childForm.relationship}
                onChange={(e) => setChildForm({ ...childForm, relationship: e.target.value })}
              />
              <input
                placeholder="Preferred Academy"
                style={inputStyle}
                value={childForm.academy_preference}
                onChange={(e) =>
                  setChildForm({ ...childForm, academy_preference: e.target.value })
                }
              />
            </div>
            <div>
              <button type="submit" style={btnStyle}>
                Add Child (&lt; 18)
              </button>
            </div>
          </form>
          )}
        </div>
      )}

      {tab === "membership" && membership && (
        <div style={{ display: "grid", gap: 16 }}>
          <DigitalIdCardView
            membership={membership}
            token={token}
            onError={(msg) => setError(msg)}
          />

          <div
            style={{
              background: "#FCF8F5",
              padding: 16,
              borderRadius: 14,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <strong>Membership Actions</strong>
              <div style={{ fontSize: "0.84rem", color: "#785747", marginTop: 4 }}>
                {plans.filter((p) => p.applies_to === "STUDENT_MEMBERSHIP").length > 0
                  ? `Active Plan: ${plans.find((p) => p.applies_to === "STUDENT_MEMBERSHIP")?.title
                  } (${plans.find((p) => p.applies_to === "STUDENT_MEMBERSHIP")?.currency} ${(
                    (plans.find((p) => p.applies_to === "STUDENT_MEMBERSHIP")?.amount_minor ||
                      250000) / 100
                  ).toFixed(2)
                  })`
                  : "Annual Student Membership (INR 2500.00) · Activation requires verified payment."}
              </div>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: "0.82rem",
                  marginTop: 8,
                }}
              >
                <input
                  type="checkbox"
                  checked={physicalCard}
                  onChange={(e) => setPhysicalCard(e.target.checked)}
                />
                Request optional physical PVC ID card
              </label>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {!membership.membership_id || membership.status !== "ACTIVE" ? (
                <>
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void membershipApi
                        .initiateMembership(token, {
                          target_user_code: activeCode,
                          physical_card_requested: physicalCard,
                        })
                        .then((res) => {
                          setNotice(
                            `Invoice ${res.invoice_number} created (${res.currency} ${(
                              res.amount_minor / 100
                            ).toFixed(2)}). Membership remains PENDING_PAYMENT until verified.`
                          );
                          return refreshData();
                        })
                        .catch((err) =>
                          setError(err instanceof Error ? err.message : "Failed to initiate membership.")
                        )
                    }
                  >
                    Purchase Membership
                  </button>
                  {membership.membership_id && (
                    <button
                      type="button"
                      style={{ ...btnStyle, background: "#5F1D00", color: "#FFFFFF" }}
                      onClick={() =>
                        void membershipApi
                          .activateMembership(token, membership.membership_id!)
                          .then(() => {
                            setNotice("Membership activated and Digital ID issued.");
                            return refreshData();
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
              ) : (
                <button
                  type="button"
                  style={btnStyle}
                  onClick={() =>
                    void membershipApi
                      .renewMembership(token, membership.membership_id!, {
                        physical_card_requested: physicalCard,
                      })
                      .then((res) => {
                        setNotice(
                          `Renewal invoice ${res.invoice_number} issued. Validity extends once paid.`
                        );
                        return refreshData();
                      })
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : "Failed to start renewal.")
                      )
                  }
                >
                  Renew Annual Membership
                </button>
              )}
            </div>
          </div>

          {membership.periods && membership.periods.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <strong style={{ fontSize: "0.9rem" }}>Membership Validity History</strong>
              {membership.periods.map((p) => (
                <div
                  key={p.period_id}
                  style={{ padding: "10px 14px", borderRadius: 12, background: "#FCF8F5", fontSize: "0.84rem" }}
                >
                  <strong>{p.fee_plan_code || "ANNUAL"}</strong> · Status: <strong>{p.status}</strong>
                  {p.valid_from && p.valid_until ? ` · ${p.valid_from} → ${p.valid_until}` : ""}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "academy" && (
        <StudentAssignments
          activeCode={activeCode}
          enrollments={enrollments}
          teams={teams}
          teamRosters={teamRosters}
          loading={loading}
          batchUnavailable={batchUnavailable}
          teamUnavailable={teamUnavailable}
          onConfirmRoster={(rosterId) =>
            void safeLeaApi
              .confirmRoster(token, rosterId)
              .then(() => {
                setNotice("Team roster participation confirmed.");
                return refreshData();
              })
              .catch((err) =>
                setError(err instanceof Error ? err.message : "Confirmation failed.")
              )
          }
        />
      )}

      {tab === "safety" && (
        <StudentSafety
          key={activeCode}
          medical={medical?.athlete_user_code === activeCode ? medical : null}
          medForm={activeMedForm}
          incForm={incForm}
          incidents={incidents.filter((incident) => incident.athlete_user_code === activeCode)}
          loading={loading}
          onMedicalChange={(next) => {
            setMedFormCode(activeCode);
            setMedForm(next);
          }}
          onIncidentChange={setIncForm}
          onSaveMedical={async () => {
            setError(null);
            setNotice(null);
            try {
              await safeLeaApi.upsertMedical(token, activeMedForm, activeCode);
              setNotice("Encrypted medical profile updated.");
              await refreshData();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Save failed.");
            }
          }}
          onReportIncident={async () => {
            setError(null);
            setNotice(null);
            try {
              const result = await safeLeaApi.reportIncident(token, {
                athlete_user_code: activeCode,
                ...incForm,
              });
              setNotice("Incident reported (" + result.status + ").");
              setIncForm((prev) => ({ ...prev, description: "" }));
              await refreshData();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Report failed.");
            }
          }}
        />
      )}

      {tab === "training" && (
        <StudentTraining
          key={activeCode}
          training={trainingCode === activeCode ? training : null}
          loading={loading}
          leave={leaveForm}
          onLeaveChange={setLeaveForm}
          onSubmitLeave={handleSubmitLeave}
        />
      )}

      {tab === "analytics" && (
        <StudentPerformance
          key={activeCode}
          analytics={analyticsCode === activeCode ? analytics : null}
          certificates={certificates.filter((certificate) => certificate.athlete_code === activeCode)}
          loading={loading}
          onDownload={async (code) => {
            setError(null);
            try {
              const response = await fetch(evtResApi.certificateExportUrl(code), {
                headers: { Authorization: "Bearer " + token },
              });
              if (!response.ok) throw new Error("Certificate PDF download failed.");
              const url = URL.createObjectURL(await response.blob());
              const link = document.createElement("a");
              link.href = url;
              link.download = code + ".pdf";
              link.click();
              URL.revokeObjectURL(url);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Download failed.");
            }
          }}
        />
      )}

      {tab === "competitions" && (
        <StudentCompetitions
          key={activeCode}
          data={competitionsCode === activeCode ? competitions : null}
          loading={loading}
          onMembership={() => onSwitchTab("membership")}
          onApply={async (eventId, category, coachCode) => {
            setError(null);
            setNotice(null);
            try {
              const result = await studentApi.enterCompetition(
                token, eventId, { category, coach_user_code: coachCode }, activeCode
              );
              setNotice("Applied to " + result.event_code + ". BYOC status: " + result.byoc_status + ".");
              await refreshData();
              return null;
            } catch (err) {
              return err instanceof Error ? err.message : "Application failed.";
            }
          }}
        />
      )}

      {tab === "invoices" && (() => {
        if (invoicesCode !== activeCode) {
          return <p className="irsspl-ledger-empty" role="status">{loading ? "Loading invoices..." : "Invoices are unavailable. Try refreshing."}</p>;
        }
        const pendingInvoices = invoices.filter((invoice) => invoice.status === "PENDING");
        const historyInvoices = invoices.filter((invoice) => invoice.status !== "PENDING");
        const totals = new Map<string, number>();
        for (const invoice of pendingInvoices) {
          totals.set(invoice.currency, (totals.get(invoice.currency) ?? 0) + invoice.amount_minor);
        }
        const formatAmount = (amount: number, currency: string) =>
          new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amount / 100);
        const statusLabel = (status: string) => status.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

        return (
          <div className="irsspl-ledger">
            <div className="irsspl-ledger-banner">
              <div>
                <p>Outstanding balance</p>
                <div className="irsspl-ledger-total">
                  {totals.size ? Array.from(totals, ([currency, amount]) => <div key={currency}>{formatAmount(amount, currency)}</div>) : "No balance due"}
                </div>
              </div>
              <span className="irsspl-ledger-count">{pendingInvoices.length} open {pendingInvoices.length === 1 ? "invoice" : "invoices"}</span>
            </div>
            <div className="irsspl-ledger-body">
              <h3 className="irsspl-ledger-label">Open invoices</h3>
              {pendingInvoices.length === 0 ? (
                <p className="irsspl-ledger-empty">There are no invoices waiting for payment.</p>
              ) : (
                <ul>
                  {pendingInvoices.map((inv) => (
                    <li key={inv.invoice_id} className="irsspl-ledger-row">
                      <div>
                        <strong>{inv.description || "Invoice"}</strong>
                        <span className="irsspl-ledger-meta">{inv.invoice_number}</span>
                      </div>
                      <span className="irsspl-ledger-amount">{formatAmount(inv.amount_minor, inv.currency)}</span>
                      <button
                        type="button"
                        className="irsspl-ledger-button"
                        disabled={payingInvoiceId !== null}
                        onClick={() => {
                        setError(null);
                        setPayingInvoiceId(inv.invoice_id);
                        void bilFinSpnApi
                          .createPaymentIntent(token, {
                            invoice_id: inv.invoice_id,
                            method: "UPI",
                            idempotency_key: `rzp-${inv.invoice_id}-${Date.now()}`,
                          })
                          .then(async (res) => {
                            const gw = res.gateway_order;
                            if (gw?.provider === "razorpay" && gw.key_id && gw.order_id) {
                              const loaded = await loadRazorpayScript();
                              const RazorpayCtor = (
                                window as unknown as {
                                  Razorpay?: new (opts: Record<string, unknown>) => {
                                    open: () => void;
                                    on?: (
                                      event: string,
                                      handler: (payload: { error?: { description?: string } }) => void
                                    ) => void;
                                  };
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
                                    name: profile?.full_name ?? undefined,
                                    email: profile?.email ?? undefined,
                                    contact: profile?.mobile ?? undefined,
                                  },
                                  theme: { color: "#E66B35" },
                                  modal: {
                                    ondismiss: () => setPayingInvoiceId(null),
                                  },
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
                                        return refreshData();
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
                                rzp.on?.("payment.failed", (response) => {
                                  setError(
                                    response?.error?.description ||
                                      "Razorpay payment failed. Please try again."
                                  );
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
                                ? `Razorpay Order created (${res.transaction_ref}), but checkout could not open automatically. Please retry or check if your browser blocked checkout.razorpay.com.`
                                : `Sandbox order created (${res.transaction_ref}). Configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET to launch Razorpay Checkout.`
                            );
                          })
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Payment intent failed.")
                          )
                          .finally(() => setPayingInvoiceId(null));
                      }}
                      >
                        {payingInvoiceId === inv.invoice_id ? "Opening checkout..." : "Pay with Razorpay"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {activeGatewayOrder && pendingInvoices.some((invoice) => invoice.invoice_id === activeGatewayOrder.invoice_id) && (
                <div className="irsspl-ledger-gateway">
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
                      Checkout Order ·{" "}
                      {formatAmount(activeGatewayOrder.amount_minor, activeGatewayOrder.currency)}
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
                  ) : activeGatewayOrder.provider === "razorpay" && activeGatewayOrder.order_id ? (
                    <div style={{ fontSize: "0.82rem", color: "#5F1D00" }}>
                      Razorpay Order ID <code>{activeGatewayOrder.order_id}</code> ready (Key:{" "}
                      <code>{activeGatewayOrder.key_id ?? "configured"}</code>). Once paid, webhook
                      settlement activates your membership automatically.
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.82rem", color: "#5F1D00" }}>
                      Order reference <code>{activeGatewayOrder.transaction_ref}</code> created via{" "}
                      <strong>{activeGatewayOrder.provider}</strong>. Configure{" "}
                      <code>RAZORPAY_KEY_ID</code> &amp; <code>RAZORPAY_KEY_SECRET</code> on the API
                      to launch live Razorpay Checkout, or submit offline payment proof below.
                    </div>
                  )}
                </div>
                </div>
              )}

              {pendingInvoices.length > 0 && (
                <details className="irsspl-ledger-proof" key={activeCode}>
                  <summary>Already paid offline?</summary>
                  <form onSubmit={(event) => {
                    event.preventDefault();
                    if (submittingOfflineProof) return;
                    const form = event.currentTarget;
                    const data = new FormData(form);
                    const invoice_id = String(data.get("invoice_id") ?? "");
                    const transaction_ref = String(data.get("transaction_ref") ?? "").trim();
                    const proof_ref = String(data.get("proof_ref") ?? "").trim();
                    const invoice = pendingInvoices.find((item) => item.invoice_id === invoice_id);
                    const method = data.get("method");
                    setNotice(null);
                    if (!invoice || (method !== "BANK_TRANSFER" && method !== "CASH") || !transaction_ref || !proof_ref) {
                      setError("Choose an open invoice and enter both proof details.");
                      return;
                    }
                    setError(null);
                    setSubmittingOfflineProof(true);
                    void bilFinSpnApi.submitOfflineProof(token, { invoice_id, method, amount_minor: invoice.amount_minor, transaction_ref, proof_ref })
                      .then(() => {
                        form.reset();
                        setNotice("Offline payment proof submitted for admin verification.");
                        return refreshData();
                      })
                      .catch((err) => setError(err instanceof Error ? err.message : "Proof submission failed."))
                      .finally(() => setSubmittingOfflineProof(false));
                  }}>
                    <label>
                      Invoice
                      <select
                        name="invoice_id"
                        required
                        defaultValue={pendingInvoices.length === 1 ? pendingInvoices[0].invoice_id : ""}
                      >
                        <option value="">Choose an open invoice</option>
                        {pendingInvoices.map((invoice) => (
                          <option key={invoice.invoice_id} value={invoice.invoice_id}>
                            {invoice.invoice_number} ({formatAmount(invoice.amount_minor, invoice.currency)})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>Payment method<select name="method" defaultValue="BANK_TRANSFER"><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option></select></label>
                    <label>Bank or cash reference<input name="transaction_ref" required /></label>
                    <label>Receipt or proof note<textarea name="proof_ref" rows={2} required /></label>
                    <button type="submit" className="irsspl-ledger-button" disabled={submittingOfflineProof}>
                      {submittingOfflineProof ? "Submitting..." : "Submit offline proof"}
                    </button>
                  </form>
                </details>
              )}

              <section className="irsspl-ledger-archive" aria-label="Payment activity">
                <header className="irsspl-ledger-archive-header">
                  <h3>Payment activity</h3>
                  <p>Invoice history &amp; refund requests</p>
                </header>
                {historyInvoices.length === 0 && refunds?.length === 0 ? (
                  <div className="irsspl-ledger-archive-empty">
                    <span className="irsspl-ledger-archive-icon" aria-hidden="true">
                      <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
                        <path d="M9 8h6m-6 4h6m-6 4h3" />
                      </svg>
                    </span>
                    <div>
                      <strong>No activity yet</strong>
                      <p>Past invoices and refund requests will appear here.</p>
                    </div>
                  </div>
                ) : (
                  <div className="irsspl-ledger-archive-groups">
                    {historyInvoices.length > 0 && (
                      <div className="irsspl-ledger-archive-group">
                        <h4>Past invoices <span>{historyInvoices.length}</span></h4>
                        <ul>
                  {historyInvoices.map((invoice) => (
                    <li className="irsspl-ledger-row" key={invoice.invoice_id}>
                      <div>
                        <strong>{invoice.description || "Invoice"}</strong>
                        <span className="irsspl-ledger-meta">{invoice.invoice_number}{invoice.payment_ref ? " | Ref: " + invoice.payment_ref : ""}</span>
                      </div>
                      <span className="irsspl-ledger-amount">{formatAmount(invoice.amount_minor, invoice.currency)}</span>
                      <span className="irsspl-ledger-state" data-paid={invoice.status === "PAID"}>{statusLabel(invoice.status)}</span>
                    </li>
                  ))}
                </ul>
                      </div>
                    )}
                    {refunds === null ? (
                      <p className="irsspl-ledger-archive-status" role="status">Refund requests are unavailable. Try refreshing.</p>
                    ) : refunds.length > 0 ? (
                      <div className="irsspl-ledger-archive-group">
                        <h4>Refund requests <span>{refunds.length}</span></h4>
                        <ul>
                  {refunds.map((refund) => (
                    <li className="irsspl-ledger-row" key={refund.refund_id}>
                      <strong>{refund.reason || "Refund request"}</strong>
                      <span className="irsspl-ledger-amount">{formatAmount(refund.amount_minor, "INR")}</span>
                      <span className="irsspl-ledger-state">{statusLabel(refund.status)}</span>
                    </li>
                  ))}
                </ul>
                      </div>
                    ) : null}
                  </div>
                )}
              </section>
            </div>
          </div>
        );
      })()}

      {tab === "consent" && (() => {
        const setPrivacyError = (value: string | null) => setPrivacyFeedback(value ? { code: activeCode, kind: "error", text: value } : null);
        const setPrivacyNotice = (value: string | null) => setPrivacyFeedback(value ? { code: activeCode, kind: "notice", text: value } : null);
        const prefs = consentCode === activeCode ? consent : null;
        const allowResultsExport = user.role === "STUDENT" && activeCode === user.user_code;
        const busy = loading || privacyBusy !== null;
        const requestLabels = { DATA_EXPORT: "Data access / export", CORRECTION: "Profile correction", DELETION: "Account deletion request", CONSENT_WITHDRAWAL: "Consent withdrawal" };
        const readable = (status: string) => status.toLowerCase().replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
        async function updatePreference(key: "media_consent" | "marketing_consent", checked: boolean) {
          if (!prefs || busy) return;
          setPrivacyBusy(key);
          setPrivacyError(null);
          setPrivacyNotice(null);
          try {
            const updated = await studentApi.updateConsent(token, {
              media_consent: prefs.media_consent,
              marketing_consent: prefs.marketing_consent,
              [key]: checked,
            }, activeCode);
            setConsentCode(activeCode);
            setConsent(updated);
            setPrivacyNotice("Consent preferences updated.");
          } catch (err) {
            setPrivacyError(err instanceof Error ? err.message : "Could not update preferences.");
          } finally {
            setPrivacyBusy(null);
          }
        }
        return (
          <div className="irsspl-privacy" key={activeCode}>
            {privacyFeedback?.code === activeCode && <p className="irsspl-privacy-feedback" data-kind={privacyFeedback.kind} role={privacyFeedback.kind === "error" ? "alert" : "status"}>{privacyFeedback.text}</p>}
            <section className="irsspl-privacy-section" aria-label="Optional preferences">
              <header className="irsspl-privacy-heading">
                <div><h3>Optional preferences</h3><p>Choose what you want to opt in to.</p></div>
                {prefs && <span className="irsspl-privacy-policy">Policy {prefs.policy_version}</span>}
              </header>
              {prefs ? (
                <ul className="irsspl-privacy-list">
                  {([
                    ["media_consent", "Photography & media", "Official IRSSPL photography and media highlights."],
                    ["marketing_consent", "Event & clinic updates", "Event announcements and clinic newsletters."],
                  ] as const).map(([key, title, description]) => (
                    <li key={key}>
                      <label className="irsspl-privacy-row irsspl-privacy-preference">
                        <span><strong>{title}</strong><small>{description}</small></span>
                        <span className="irsspl-privacy-control">
                          <span aria-hidden="true">{privacyBusy === key ? "Saving..." : prefs[key] ? "On" : "Off"}</span>
                          <input aria-label={title} type="checkbox" role="switch" checked={prefs[key]} disabled={busy} onChange={(event) => void updatePreference(key, event.target.checked)} />
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : <p className="irsspl-privacy-empty" role="status">{loading ? "Loading preferences..." : "Preferences are unavailable. Try refreshing."}</p>}
            </section>

            <section className="irsspl-privacy-section" aria-label="Data tools">
              <header className="irsspl-privacy-heading"><div><h3>Data tools</h3><p>Download results or send a request for review.</p></div></header>
              <div className="irsspl-privacy-row">
                <span><strong>Competition results</strong><small>{allowResultsExport ? "Download your final results as a CSV." : "To request another athlete's records, use the privacy request form."}</small></span>
                {allowResultsExport && (
                  <button className="irsspl-privacy-button" type="button" disabled={busy} onClick={async () => {
                    if (busy) return;
                    setPrivacyBusy("export");
                    setPrivacyError(null);
                    try {
                      const response = await fetch(getApiBaseUrl() + "/api/v1/reports/export?report_type=RESULTS", { headers: { Authorization: "Bearer " + token } });
                      if (!response.ok || !response.headers.get("content-type")?.includes("text/csv")) throw new Error("Results CSV could not be downloaded.");
                      const url = URL.createObjectURL(await response.blob());
                      const link = document.createElement("a");
                      link.href = url;
                      link.download = "irsspl-" + user.user_code + "-results.csv";
                      link.click();
                      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                    } catch (err) {
                      setPrivacyError(err instanceof Error ? err.message : "Results export failed.");
                    } finally {
                      setPrivacyBusy(null);
                    }
                  }}>{privacyBusy === "export" ? "Preparing..." : "Download CSV"}</button>
                )}
              </div>
              <details className="irsspl-privacy-details">
                <summary className="irsspl-privacy-row"><span><strong>New privacy request</strong><small>Access, correction, deletion, or consent withdrawal.</small></span><span className="irsspl-privacy-caret" aria-hidden="true">+</span></summary>
                <form className="irsspl-privacy-form" onSubmit={async (event) => {
                  event.preventDefault();
                  if (busy) return;
                  setPrivacyError(null);
                  setPrivacyNotice(null);
                  const details = privacyForm.details.trim();
                  if (!details) { setPrivacyError("Enter the request details."); return; }
                  setPrivacyBusy("request");
                  try {
                    await comPrvOffApi.submitPrivacyRequest(token, { ...privacyForm, details });
                    setPrivacyNotice("Privacy request submitted.");
                    setPrivacyForm((prev) => ({ ...prev, details: "" }));
                    await refreshData();
                  } catch (err) {
                    setPrivacyError(err instanceof Error ? err.message : "Request failed.");
                  } finally {
                    setPrivacyBusy(null);
                  }
                }}>
                  <label>Request type
                    <select value={privacyForm.request_type} disabled={busy} onChange={(event) => setPrivacyForm({ ...privacyForm, request_type: event.target.value as keyof typeof requestLabels })}>
                      {Object.entries(requestLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                  </label>
                  <label>Request details
                    <textarea required rows={3} disabled={busy} value={privacyForm.details} onChange={(event) => setPrivacyForm({ ...privacyForm, details: event.target.value })} />
                  </label>
                  {privacyForm.request_type === "DELETION" && <p>This sends a request for review. It does not delete the account immediately.</p>}
                  <button className="irsspl-privacy-button irsspl-privacy-primary" type="submit" disabled={busy}>{privacyBusy === "request" ? "Submitting..." : "Submit privacy request"}</button>
                </form>
              </details>
            </section>

            <section className="irsspl-privacy-section" aria-label="Notifications and history">
              <header className="irsspl-privacy-heading"><div><h3>Notifications &amp; history</h3></div></header>
              <details className="irsspl-privacy-details">
                <summary className="irsspl-privacy-row"><strong>Notifications</strong><span className="irsspl-privacy-policy">{notifications.length}</span></summary>
                {notifications.length ? <ul className="irsspl-privacy-list irsspl-privacy-history">{notifications.map((n) => (
                  <li key={n.notification_id} className="irsspl-privacy-row"><span><strong>{n.title}</strong><small>{n.message}</small></span><span className="irsspl-privacy-policy">{readable(n.channel)}</span></li>
                ))}</ul> : <p className="irsspl-privacy-empty">No notifications yet.</p>}
              </details>
              <details className="irsspl-privacy-details">
                <summary className="irsspl-privacy-row"><strong>Privacy request history</strong><span className="irsspl-privacy-policy">{privacyReqs.length}</span></summary>
                {privacyReqs.length ? <ul className="irsspl-privacy-list irsspl-privacy-history">{privacyReqs.map((pr) => (
                  <li key={pr.request_id} className="irsspl-privacy-row"><span><strong>{requestLabels[pr.request_type as keyof typeof requestLabels] ?? readable(pr.request_type)}</strong><small>{pr.details}</small></span><span className="irsspl-privacy-policy">{readable(pr.status)}</span></li>
                ))}</ul> : <p className="irsspl-privacy-empty">No privacy requests yet.</p>}
              </details>
              {protests.length > 0 && (
                <details className="irsspl-privacy-details">
                  <summary className="irsspl-privacy-row"><strong>My protests</strong><span className="irsspl-privacy-policy">{protests.length}</span></summary>
                  <ul className="irsspl-privacy-list irsspl-privacy-history">{protests.map((pt) => (
                    <li key={pt.protest_id} className="irsspl-privacy-row"><strong>{pt.reason}</strong><span className="irsspl-privacy-policy">{readable(pt.status)}</span></li>
                  ))}</ul>
                </details>
              )}
            </section>
          </div>
        );
      })()}

      {tab === "support" && <StudentSupport token={token} refreshSignal={supportRefresh} />}
      {tab === "security" && <StudentSecurity user={user} token={token} refreshSignal={securityRefresh} />}
    </div>
  );
}

export default function StudentPortalPage() {
  const [isParent, setIsParent] = useState(false);
  const navItems = TABS.map((t) =>
    t.key === "profile"
      ? { ...t, label: isParent ? "My Profile & Children" : "My Profile" }
      : t
  );
  return (
    <ProtectedPortalGate
      portalName="IRSSPL Student & Parent Portal"
      roleLabel="STUDENT / GUARDIAN"
      expectedRole="STUDENT"
      subtitle="Sign in with your permanent IRSSPL Student User ID and password."
      navItems={navItems}
      defaultNavKey="overview"
    >
      {(user, token, activeTab, setActiveTab) => (
        <StudentWorkspace
          user={user}
          token={token}
          activeTab={activeTab as TabKey}
          onSwitchTab={(t) => setActiveTab(t)}
          onAccountTypeChange={setIsParent}
        />
      )}
    </ProtectedPortalGate>
  );
}

