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
  AccountSecurityPanel,
  DigitalIdCardView,
  PerformanceTrendChart,
  ProtectedPortalGate,
  SupportTicketPanel,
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

  const [profile, setProfile] = useState<StudentProfileDetail | null>(null);
  const [membership, setMembership] = useState<StudentMembershipDetail | null>(null);
  const [training, setTraining] = useState<StudentTrainingSummary | null>(null);
  const [analytics, setAnalytics] = useState<StudentAnalyticsData | null>(null);
  const [competitions, setCompetitions] = useState<StudentCompetitionsData | null>(null);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [consent, setConsent] = useState<StudentConsentData | null>(null);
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
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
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

  const [medForm, setMedForm] = useState({
    blood_group: "",
    medical_details: "",
    allergies: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    fitness_declared: true,
  });
  const [incForm, setIncForm] = useState({
    scope_type: "TRAINING" as "TRAINING" | "COMPETITION" | "SAFEGUARDING",
    severity: "MEDIUM" as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
    is_safeguarding: false,
    description: "",
  });
  const [offlinePayForm, setOfflinePayForm] = useState({
    invoice_id: "",
    method: "BANK_TRANSFER" as "CASH" | "BANK_TRANSFER",
    transaction_ref: "",
    amount_minor: 250000,
    proof_ref: "",
  });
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
        orgApi.listEnrollments(token, activeCode).catch(() => []),
        orgApi.listTransfers(token, activeCode).catch(() => []),
        orgApi.listPersonalCoaching(token, activeCode).catch(() => []),
        safeLeaApi.getMedical(token, activeCode).catch(() => null),
        safeLeaApi.listIncidents(token).catch(() => []),
        safeLeaApi.listTeams(token).catch(() => []),
        bilFinSpnApi.listRefunds(token).catch(() => []),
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
      setAnalytics(ana);
      setCompetitions(cmp);
      setInvoices(inv);
      setConsent(cns);
      setPlans(plns);
      setAcademies(acads);
      setBatches(btchs);
      setEnrollments(enrs);
      setTransfers(trns);
      setPersonalCoaching(pcs);
      setMedical(med);
      if (med) {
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
      setTeams(tms);
      setRefunds(refs);
      setProtests(prots);
      setNotifications(notifs);
      setPrivacyReqs(preqs);
      setCertificates(Array.isArray(certs) ? certs : []);
      if (tms.length > 0) {
        const rosterMap: Record<string, TeamRosterItem[]> = {};
        await Promise.all(
          tms.map(async (tm) => {
            rosterMap[tm.team_id] = await safeLeaApi
              .listTeamRosters(token, tm.team_id)
              .catch(() => []);
          })
        );
        setTeamRosters(rosterMap);
      }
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit leave request.");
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
    <div style={{ display: "grid", gap: 18 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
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
            {profile?.full_name || user.full_name}
          </h2>
          <p style={{ margin: "4px 0 8px", fontSize: "0.88rem", color: "#526060" }}>
            Active User ID: <strong style={{ color: "#101820" }}>{activeCode}</strong>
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

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {profiles.length > 1 && (
            <select
              aria-label="Switch athlete profile"
              style={{
                ...inputStyle,
                width: "auto",
                background: "#FFFFFF",
                border: "1px solid #E2E5E7",
                borderRadius: 12,
                color: "#101820",
                fontWeight: 600,
                boxShadow: "0 2px 8px rgba(16, 24, 32, 0.04)",
              }}
              value={activeCode}
              onChange={(e) => setActiveCode(e.target.value)}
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
            onClick={() => void refreshData()}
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
            {/* Top Row: 3 Distinct KPI Card Styles (2x2) + Progress Overview */}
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
                      color: "#F4510B",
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
                        color: "#FFF0E1",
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
                    <path d="M 110 120 Q 150 55 210 25" fill="none" stroke="#F4510B" strokeWidth="2.5" />
                    <path d="M 135 120 Q 170 70 215 48" fill="none" stroke="#F3F0E8" strokeWidth="1.5" opacity="0.5" />
                  </svg>
                  <div
                    style={{
                      position: "relative",
                      zIndex: 1,
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      background: "#FFFFFF",
                      color: "#14282E",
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
                        color: "#C5CECA",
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
                    color: "#101820",
                    padding: "18px",
                    display: "grid",
                    gap: 14,
                    alignContent: "space-between",
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 180 120" style={{ position: "absolute", right: 0, top: 0, width: "65%", height: "100%", pointerEvents: "none" }}>
                    <polygon points="90,0 180,0 180,90" fill="#E2E5E7" opacity="0.45" />
                  </svg>
                  <div
                    style={{
                      position: "relative",
                      zIndex: 1,
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      background: "#FFF0E1",
                      color: "#F4510B",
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
                        color: "#101820",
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
                        color: "#526060",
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
                    <path d="M 105 120 Q 145 55 205 22" fill="none" stroke="#F4510B" strokeWidth="2.5" />
                    <path d="M 130 120 Q 168 72 212 46" fill="none" stroke="#F3F0E8" strokeWidth="1.5" opacity="0.5" />
                  </svg>
                  <div
                    style={{
                      position: "relative",
                      zIndex: 1,
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      background: "#FFFFFF",
                      color: "#14282E",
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
                        color: "#C5CECA",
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
                  <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#101820" }}>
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
                    { label: "Training Attendance", pct: attendancePct, emptyNote: sessionCount === 0 ? "No sessions yet" : undefined },
                    { label: "Competition Entries", pct: compPct },
                    { label: "Invoices Cleared", pct: paidPct },
                  ].map((bar) => (
                    <div key={bar.label} style={{ display: "grid", gap: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "#526060", fontWeight: 600 }}>
                        <span>{bar.label}</span>
                        <span style={{ color: "#101820", fontWeight: 700 }}>{bar.emptyNote ? `${bar.pct}% · ${bar.emptyNote}` : `${bar.pct}%`}</span>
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

                {progressPoints.length > 0 && (
                  <PerformanceTrendChart title="Progress Graph" unit="ms" points={progressPoints} />
                )}
              </div>
            </div>

            {/* Bottom Row: Motivational Recent Wins + Clean Quick Overview */}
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
                    Recent Wins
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
                      <circle cx="32" cy="32" r="28" fill="#FFF0E1" />
                      <path d="M22 18h20v11a10 10 0 0 1-20 0V18z" fill="#E2E5E7" stroke="#526060" strokeWidth="2" />
                      <path d="M22 21h-5v4a5 5 0 0 0 5 5M42 21h5v4a5 5 0 0 1-5 5M32 39v8M24 47h16" stroke="#F4510B" strokeWidth="2.2" strokeLinecap="round" />
                      <circle cx="14" cy="18" r="2.2" fill="#F4510B" />
                      <circle cx="50" cy="16" r="2.2" fill="#FF6D00" />
                    </svg>
                    <div style={{ fontWeight: 800, fontSize: "1rem", color: "#101820" }}>
                      Your journey starts here.
                    </div>
                    <p style={{ margin: 0, fontSize: "0.84rem", color: "#526060", maxWidth: 320 }}>
                      Compete, improve your performance and earn your first achievement.
                    </p>
                  </div>
                ) : (
                  <div className="irsspl-table-wrap">
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #E2E5E7", textAlign: "left", color: "#526060", fontSize: "0.74rem", textTransform: "uppercase" }}>
                          <th style={{ padding: "8px 6px" }}>Win / Event</th>
                          <th style={{ padding: "8px 6px" }}>Ref / Time</th>
                          <th style={{ padding: "8px 6px" }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentWins.map((w) => (
                          <tr key={w.id} style={{ borderBottom: "1px solid #F3F0E8" }}>
                            <td style={{ padding: "10px 6px", fontWeight: 700, color: "#101820" }}>{w.title}</td>
                            <td style={{ padding: "10px 6px", color: "#526060" }}>{w.code} · {w.date}</td>
                            <td style={{ padding: "10px 6px", fontWeight: 700, color: "#B73700" }}>{w.status}</td>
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
                <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#101820" }}>
                  Quick Overview
                </strong>
                <div style={{ display: "grid", gap: 12 }}>
                  <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                      Pending Dues: INR {pendingDues}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#526060" }}>
                      {invoices.filter((i) => i.status === "PENDING").length} pending invoices
                    </div>
                  </div>
                  <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                      Competitions: {openComps} open · {enteredComps} entered
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#526060" }}>
                      Official circuit schedule
                    </div>
                  </div>
                  <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                      Alerts: {notifications.length} {sseUnreadCount !== null ? `· ${sseUnreadCount} unread` : ""}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#526060" }}>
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
                      background: "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)",
                      color: "#FFFFFF",
                      padding: "10px 18px",
                      fontSize: "0.84rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      boxShadow: "0 8px 20px rgba(244, 81, 11, 0.2)",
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
                      border: "1.5px solid #F4510B",
                      background: "#FFFFFF",
                      color: "#B73700",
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
                      border: "1.5px solid #F4510B",
                      background: "#FFFFFF",
                      color: "#B73700",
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
            gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))",
            gap: 20,
            alignItems: "start",
          }}
        >
          {/* Left Profile Summary Card */}
          <div
            style={{
              background: "#F3F0E8",
              border: "1px solid #DDDCD5",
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
                  background: "#F3F0E8",
                  border: "2px solid #DDDCD5",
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
                  background: "#F4510B", color: "#000000",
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
              <h3 style={{ margin: "0 0 4px", fontSize: "1.2rem", color: "#303B3B" }}>
                {profile.full_name}
              </h3>
              <div style={{ fontSize: "0.84rem", color: "#536060" }}>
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
                  background: "#F3F0E8",
                  color: "#F4510B",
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
                borderTop: "1px solid #DDDCD5",
                paddingTop: 12,
                display: "grid",
                gap: 4,
                fontSize: "0.8rem",
                color: "#536060",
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
              background: "#F3F0E8",
              border: "1px solid #DDDCD5",
              borderRadius: 16,
              padding: 22,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "#303B3B" }}>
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
              border: "1px solid #E2E5E7",
              borderRadius: 16,
              padding: 20,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: "1.02rem", color: "#101820" }}>
              Parent / Guardian — Add Child (Under 18 Only)
            </div>
            <div style={{ fontSize: "0.82rem", color: "#526060" }}>
              Students 18 and older must register independently and cannot be added as wards.
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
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
              background: "#F3F0E8",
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
              <div style={{ fontSize: "0.84rem", color: "#536060", marginTop: 4 }}>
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
                      style={{ ...btnStyle, background: "#303B3B", color: "#FFFFFF" }}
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
                  style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8", fontSize: "0.84rem" }}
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
        <div style={{ display: "grid", gap: 18 }}>
          <div style={{ display: "grid", gap: 8 }}>
            <strong>Assigned Batches ({enrollments.length})</strong>
            {enrollments.length === 0 ? (
              <p style={{ margin: 0, color: "#536060", fontSize: "0.86rem" }}>
                No batch assigned yet. Your coach or academy admin will assign your training batch.
              </p>
            ) : (
              enrollments.map((en) => (
                <div
                  key={en.enrollment_id}
                  style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8", fontSize: "0.86rem" }}
                >
                  <strong>{en.batch_name || en.batch_id}</strong> ({en.academy_name || "Academy"}) ·{" "}
                  {en.enrollment_type} · <strong>{en.status}</strong>
                </div>
              ))
            )}
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            <strong>Assigned Teams ({teams.length})</strong>
            {teams.length === 0 ? (
              <p style={{ margin: 0, color: "#536060", fontSize: "0.86rem" }}>
                No team assigned yet. Your coach will assign your league team.
              </p>
            ) : (
              teams.map((tm) => (
                <div
                  key={tm.team_id}
                  style={{ padding: 14, borderRadius: 14, background: "#F3F0E8", display: "grid", gap: 8 }}
                >
                  <strong>
                    {tm.name} ({tm.category}) — {tm.academy_name || "Academy"} · {tm.status}
                  </strong>
                  {(teamRosters[tm.team_id] || [])
                    .filter((r) => r.athlete_user_code === activeCode)
                    .map((r) => (
                      <div
                        key={r.roster_id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <span style={{ fontSize: "0.86rem" }}>
                          Role: <strong>{r.roster_role}</strong> · Status: <strong>{r.status}</strong>{" "}
                          · Confirmed: <strong>{r.guardian_confirmed ? "Yes" : "Pending"}</strong>
                        </span>
                        {!r.guardian_confirmed && (
                          <button
                            type="button"
                            style={btnStyle}
                            onClick={() =>
                              void safeLeaApi
                                .confirmRoster(token, r.roster_id)
                                .then(() => {
                                  setNotice("Team roster participation confirmed.");
                                  return refreshData();
                                })
                                .catch((err) =>
                                  setError(err instanceof Error ? err.message : "Confirmation failed.")
                                )
                            }
                          >
                            Confirm Roster Spot
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "safety" && (
        <div style={{ display: "grid", gap: 16 }}>
          {medical && (
            <div style={{ padding: 14, borderRadius: 12, background: "#F3F0E8" }}>
              <strong>
                Clearance Status: {medical.clearance_status} · Blood Group:{" "}
                {medical.blood_group || "Unset"}
              </strong>
              {medical.active_restrictions.map((ar) => (
                <div key={ar.restriction_id} style={{ color: "#F4510B", fontSize: "0.86rem", marginTop: 4 }}>
                  ACTIVE RESTRICTION: {ar.reason} (by {ar.imposed_by_user_code})
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              void safeLeaApi
                .upsertMedical(token, medForm, activeCode)
                .then(() => {
                  setNotice("Encrypted medical profile updated.");
                  return refreshData();
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Save failed."));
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
            <input
              placeholder="Blood Group (e.g. O+)"
              style={inputStyle}
              value={medForm.blood_group}
              onChange={(e) => setMedForm({ ...medForm, blood_group: e.target.value })}
            />
            <input
              placeholder="Allergies"
              style={inputStyle}
              value={medForm.allergies}
              onChange={(e) => setMedForm({ ...medForm, allergies: e.target.value })}
            />
            <input
              required
              placeholder="Emergency Contact Name"
              style={inputStyle}
              value={medForm.emergency_contact_name}
              onChange={(e) => setMedForm({ ...medForm, emergency_contact_name: e.target.value })}
            />
            <input
              required
              placeholder="Emergency Contact Phone"
              style={inputStyle}
              value={medForm.emergency_contact_phone}
              onChange={(e) => setMedForm({ ...medForm, emergency_contact_phone: e.target.value })}
            />
            <input
              placeholder="Confidential Medical Notes (Encrypted at Rest)"
              style={inputStyle}
              value={medForm.medical_details}
              onChange={(e) => setMedForm({ ...medForm, medical_details: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Save Medical Profile
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              void safeLeaApi
                .reportIncident(token, {
                  athlete_user_code: activeCode,
                  ...incForm,
                })
                .then((res) => {
                  setNotice(`Incident reported (${res.status}).`);
                  setIncForm((prev) => ({ ...prev, description: "" }));
                  return refreshData();
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Report failed."));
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
              style={inputStyle}
              value={incForm.scope_type}
              onChange={(e) =>
                setIncForm({
                  ...incForm,
                  scope_type: e.target.value as "TRAINING" | "COMPETITION" | "SAFEGUARDING",
                  is_safeguarding: e.target.value === "SAFEGUARDING",
                })
              }
            >
              <option value="TRAINING">Training Safety Incident</option>
              <option value="COMPETITION">Competition Incident</option>
              <option value="SAFEGUARDING">Confidential Safeguarding Report</option>
            </select>
            <select
              style={inputStyle}
              value={incForm.severity}
              onChange={(e) =>
                setIncForm({
                  ...incForm,
                  severity: e.target.value as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
                })
              }
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
            <input
              required
              placeholder="Incident description"
              style={inputStyle}
              value={incForm.description}
              onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Report Incident
            </button>
          </form>

          {incidents.map((inc) => (
            <div
              key={inc.incident_id}
              style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8", fontSize: "0.86rem" }}
            >
              <strong>
                [{inc.severity}] {inc.scope_type}
              </strong>{" "}
              · {inc.description} · Status: <strong>{inc.status}</strong>
            </div>
          ))}
        </div>
      )}

      {tab === "training" && training && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ padding: 14, borderRadius: 12, background: "#F3F0E8" }}>
            <strong>Attendance Rate: {training.attendance_percentage}%</strong> (
            {training.attendance.length} recorded sessions)
          </div>

          <form
            onSubmit={handleSubmitLeave}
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
              type="date"
              required
              style={inputStyle}
              value={leaveForm.from_date}
              onChange={(e) => setLeaveForm({ ...leaveForm, from_date: e.target.value })}
            />
            <input
              type="date"
              required
              style={inputStyle}
              value={leaveForm.to_date}
              onChange={(e) => setLeaveForm({ ...leaveForm, to_date: e.target.value })}
            />
            <input
              required
              placeholder="Leave reason"
              style={inputStyle}
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Request Leave
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {training.leave_requests.map((lv) => (
              <div
                key={lv.leave_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8" }}
              >
                <strong>
                  {lv.from_date} → {lv.to_date}
                </strong>{" "}
                · {lv.reason} · <strong>{lv.status}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "analytics" && analytics && (
        <div style={{ display: "grid", gap: 14 }}>
          <PerformanceTrendChart
            title="Training Session Elapsed Time Trend"
            unit="ms"
            points={analytics.training_timings.slice(0, 10).map((t) => ({
              label: t.session_label,
              value: t.elapsed_ms,
              subtitle: `${t.distance_m}m`,
            }))}
          />
          <PerformanceTrendChart
            title="Official Competition Time Trend"
            unit="ms"
            points={analytics.official_results.slice(0, 10).map((r) => ({
              label: r.category,
              value: r.official_time_ms,
              subtitle: `#${r.position} · ${r.result_status}`,
            }))}
          />
          <div style={{ padding: 14, borderRadius: 12, background: "#F3F0E8" }}>
            <strong>Training Stopwatch Records ({analytics.training_timings.length})</strong>
            {analytics.training_timings.map((t) => (
              <div key={t.timing_id} style={{ fontSize: "0.86rem", marginTop: 6 }}>
                {t.session_label} · {t.distance_m}m · {(t.elapsed_ms / 1000).toFixed(2)}s
              </div>
            ))}
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: "#F3F0E8" }}>
            <strong>Official Competition Results ({analytics.official_results.length})</strong>
            {analytics.official_results.map((r) => (
              <div key={r.result_id} style={{ fontSize: "0.86rem", marginTop: 6 }}>
                #{r.position} · {r.category} · {(r.official_time_ms / 1000).toFixed(2)}s ·{" "}
                {r.result_status}
              </div>
            ))}
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: "#F3F0E8", display: "grid", gap: 8 }}>
            <strong>Official Certificates & PDF Export ({certificates.length})</strong>
            {certificates.length === 0 ? (
              <div style={{ fontSize: "0.86rem", color: "#536060" }}>
                Certificates appear automatically once final competition results are verified.
              </div>
            ) : (
              certificates.map((cert) => (
                <div
                  key={cert.certificate_id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: "#FFFFFF",
                    border: "1px solid #DDDCD5",
                  }}
                >
                  <div style={{ fontSize: "0.86rem" }}>
                    <strong>{cert.certificate_code}</strong> · {cert.category} ·{" "}
                    <strong>{cert.medal}</strong> ({cert.status})
                  </div>
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() => {
                      void fetch(evtResApi.certificateExportUrl(cert.certificate_code), {
                        headers: { Authorization: `Bearer ${token}` },
                      })
                        .then(async (r) => {
                          if (!r.ok) throw new Error("Certificate PDF download failed.");
                          return r.blob();
                        })
                        .then((blob) => {
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `${cert.certificate_code}.pdf`;
                          a.click();
                          URL.revokeObjectURL(url);
                        })
                        .catch((err) =>
                          setError(err instanceof Error ? err.message : "Download failed.")
                        );
                    }}
                  >
                    Download Official PDF
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "competitions" && competitions && (
        <div style={{ display: "grid", gap: 18 }}>
          <div style={{ display: "grid", gap: 12 }}>
            <strong style={{ fontSize: "1.05rem", color: "#101820" }}>
              Available Competitions ({competitions.competitions.length})
            </strong>
            {competitions.competitions.length === 0 ? (
              <p style={{ margin: 0, color: "#536060", fontSize: "0.9rem" }}>
                No competitions published by Admin 2 yet.
              </p>
            ) : (
              competitions.competitions.map((c) => {
                const existingEntry = competitions.my_entries.find(
                  (e) => e.event_id === c.event_id
                );
                const elig = c.eligibility;
                const isEligible = elig ? elig.eligible : true;

                return (
                  <div
                    key={c.event_id}
                    className="irsspl-card-clean"
                    style={{
                      background: "#FFFFFF",
                      border: "1px solid #E2E5E7",
                      borderRadius: 16,
                      padding: 18,
                      display: "grid",
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: "1rem", color: "#101820" }}>
                          {c.title}
                        </strong>
                        <div style={{ fontSize: "0.84rem", color: "#536060", marginTop: 4 }}>
                          {c.event_code} · {c.venue} ·{" "}
                          {new Date(c.starts_at).toLocaleDateString()}
                          {c.ends_at ? ` → ${new Date(c.ends_at).toLocaleDateString()}` : ""}
                          {c.event_tier ? ` · ${c.event_tier}` : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span
                          style={{
                            fontSize: "0.78rem",
                            fontWeight: 700,
                            padding: "4px 10px",
                            borderRadius: 9999,
                            background: isEligible ? "#DCFCE7" : "#FEF3C7",
                            color: isEligible ? "#166534" : "#92400E",
                          }}
                        >
                          {isEligible ? "Eligible" : "Check Eligibility"}
                        </span>
                        <span
                          style={{
                            fontSize: "0.78rem",
                            fontWeight: 700,
                            padding: "4px 10px",
                            borderRadius: 9999,
                            background: "#F3F0E8",
                            color: "#303B3B",
                          }}
                        >
                          {c.status}
                        </span>
                      </div>
                    </div>

                    {elig && (
                      <div
                        style={{
                          background: "#FAF9F7",
                          border: "1px solid #E2E5E7",
                          borderRadius: 12,
                          padding: "10px 14px",
                          fontSize: "0.84rem",
                          color: "#303B3B",
                          display: "grid",
                          gap: 4,
                        }}
                      >
                        <strong>Eligibility Criteria</strong>
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {elig.requirements.map((req) => (
                            <li key={req}>{req}</li>
                          ))}
                        </ul>
                        {elig.blocking_reasons.length > 0 && (
                          <div style={{ color: "#B91C1C", fontWeight: 600, marginTop: 4 }}>
                            {elig.blocking_reasons.join(" ")}
                          </div>
                        )}
                      </div>
                    )}

                    {existingEntry ? (
                      <div
                        style={{
                          padding: "10px 14px",
                          borderRadius: 12,
                          background: "#ECFDF5",
                          color: "#166534",
                          fontSize: "0.86rem",
                          fontWeight: 600,
                        }}
                      >
                        Applied · Category: {existingEntry.category} · Status:{" "}
                        {existingEntry.status} · BYOC:{" "}
                        {existingEntry.coach_user_code || "None"} ({existingEntry.byoc_status})
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          setError(null);
                          setNotice(null);
                          const formEl = e.currentTarget;
                          const fd = new FormData(formEl);
                          const category = String(fd.get("category") || "").trim();
                          const coachCode = String(fd.get("coach_user_code") || "").trim();
                          if (!category) return;
                          void studentApi
                            .enterCompetition(
                              token,
                              c.event_id,
                              {
                                category,
                                coach_user_code: coachCode || undefined,
                              },
                              activeCode
                            )
                            .then((res) => {
                              setNotice(
                                `Applied to ${res.event_code}. BYOC status: ${res.byoc_status}.`
                              );
                              formEl.reset();
                              return refreshData();
                            })
                            .catch((err) =>
                              setError(err instanceof Error ? err.message : "Application failed.")
                            );
                        }}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                          gap: 10,
                          alignItems: "center",
                        }}
                      >
                        <input
                          name="category"
                          required
                          placeholder="Race Category (e.g. 300m Time Trial)"
                          style={inputStyle}
                        />
                        <input
                          name="coach_user_code"
                          placeholder="BYOC Coach User ID (optional)"
                          style={inputStyle}
                        />
                        <button
                          type="submit"
                          disabled={!isEligible}
                          style={{
                            ...btnStyle,
                            opacity: isEligible ? 1 : 0.55,
                            cursor: isEligible ? "pointer" : "not-allowed",
                          }}
                        >
                          {isEligible ? "Apply Now" : "Eligibility Required"}
                        </button>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <strong>My Applications ({competitions.my_entries.length})</strong>
            {competitions.my_entries.length === 0 ? (
              <p style={{ margin: 0, color: "#536060", fontSize: "0.86rem" }}>
                You have not applied to any competitions yet.
              </p>
            ) : (
              competitions.my_entries.map((e) => (
                <div
                  key={e.entry_id}
                  style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8" }}
                >
                  <strong>
                    {e.event_code} — {e.category}
                  </strong>{" "}
                  · Status: <strong>{e.status}</strong> · BYOC:{" "}
                  <strong>{e.coach_user_code || "None"}</strong> ({e.byoc_status})
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "invoices" && (() => {
        const pendingInvoices = invoices.filter((i) => i.status === "PENDING");
        const historyInvoices = invoices.filter((i) => i.status !== "PENDING");

        return (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: 18,
              alignItems: "start",
            }}
          >
            {/* Left Side: Pay Box */}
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
                <p style={{ margin: 0, color: "#536060", fontSize: "0.9rem" }}>
                  No pending dues to pay.
                </p>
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
                            idempotency_key: `rzp-${inv.invoice_id}-${Date.now()}`,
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
                                    name: profile?.full_name ?? undefined,
                                    email: profile?.email ?? undefined,
                                    contact: profile?.mobile ?? undefined,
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

              {pendingInvoices.length > 0 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setError(null);
                    void bilFinSpnApi
                      .submitOfflineProof(token, offlinePayForm)
                      .then(() => {
                        setNotice("Offline payment proof submitted for Admin verification.");
                        setOfflinePayForm((prev) => ({ ...prev, transaction_ref: "", proof_ref: "" }));
                        return refreshData();
                      })
                      .catch((err) => setError(err instanceof Error ? err.message : "Proof failed."));
                  }}
                  style={{
                    display: "grid",
                    gap: 10,
                    background: "#F3F0E8",
                    padding: 14,
                    borderRadius: 12,
                  }}
                >
                  <select
                    required
                    style={inputStyle}
                    value={offlinePayForm.invoice_id}
                    onChange={(e) => setOfflinePayForm({ ...offlinePayForm, invoice_id: e.target.value })}
                  >
                    <option value="">Select Pending Invoice</option>
                    {pendingInvoices.map((i) => (
                      <option key={i.invoice_id} value={i.invoice_id}>
                        {i.invoice_number} ({(i.amount_minor / 100).toFixed(2)})
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    placeholder="Bank/Cash Ref"
                    style={inputStyle}
                    value={offlinePayForm.transaction_ref}
                    onChange={(e) =>
                      setOfflinePayForm({ ...offlinePayForm, transaction_ref: e.target.value })
                    }
                  />
                  <input
                    required
                    placeholder="Receipt / Proof Note"
                    style={inputStyle}
                    value={offlinePayForm.proof_ref}
                    onChange={(e) => setOfflinePayForm({ ...offlinePayForm, proof_ref: e.target.value })}
                  />
                  <button type="submit" style={btnStyle}>
                    Submit Offline Proof
                  </button>
                </form>
              )}
            </div>

            {/* Right Side: Payment History */}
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
              <strong style={{ fontSize: "1.08rem", color: "#101820" }}>Payment History</strong>

              {historyInvoices.length === 0 ? (
                <p style={{ margin: 0, color: "#536060", fontSize: "0.9rem" }}>
                  No completed payments recorded yet.
                </p>
              ) : (
                historyInvoices.map((inv) => (
                  <div
                    key={inv.invoice_id}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "#F3F0E8",
                      display: "grid",
                      gap: 4,
                    }}
                  >
                    <strong>
                      {inv.invoice_number} — {inv.description}
                    </strong>
                    <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                      {inv.currency} {(inv.amount_minor / 100).toFixed(2)} ·{" "}
                      <strong style={{ color: inv.status === "PAID" ? "#166534" : "#101820" }}>
                        {inv.status}
                      </strong>
                      {inv.payment_ref ? ` · Ref: ${inv.payment_ref}` : ""}
                    </div>
                  </div>
                ))
              )}

              {refunds.length > 0 && (
                <div style={{ display: "grid", gap: 6, paddingTop: 6, borderTop: "1px solid #E2E5E7" }}>
                  <strong style={{ fontSize: "0.9rem" }}>Refund Requests ({refunds.length})</strong>
                  {refunds.map((rf) => (
                    <div
                      key={rf.refund_id}
                      style={{ padding: "8px 12px", borderRadius: 10, background: "#F3F0E8", fontSize: "0.84rem" }}
                    >
                      INR {(rf.amount_minor / 100).toFixed(2)} · {rf.reason} ·{" "}
                      <strong>{rf.status}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {tab === "consent" && consent && (
        <div style={{ display: "grid", gap: 16 }}>
          <div
            style={{
              background: "#F3F0E8",
              padding: 16,
              borderRadius: 14,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ fontSize: "0.84rem", color: "#536060" }}>
              Policy Version: <strong>{consent.policy_version}</strong>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input
                type="checkbox"
                checked={consent.media_consent}
                onChange={(e) =>
                  void studentApi
                    .updateConsent(
                      token,
                      {
                        media_consent: e.target.checked,
                        marketing_consent: consent.marketing_consent,
                      },
                      activeCode
                    )
                    .then((updated) => {
                      setConsent(updated);
                      setNotice("Consent preferences updated.");
                    })
                }
              />
              Optional: Official IRSSPL photography & media highlights consent
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input
                type="checkbox"
                checked={consent.marketing_consent}
                onChange={(e) =>
                  void studentApi
                    .updateConsent(
                      token,
                      {
                        media_consent: consent.media_consent,
                        marketing_consent: e.target.checked,
                      },
                      activeCode
                    )
                    .then((updated) => {
                      setConsent(updated);
                      setNotice("Consent preferences updated.");
                    })
                }
              />
              Optional: Event announcements & clinic newsletters
            </label>
            <div>
              <button
                type="button"
                style={btnStyle}
                onClick={() => {
                  void fetch(`${getApiBaseUrl()}/api/v1/reports/export?report_type=RESULTS`, {
                    headers: { Authorization: `Bearer ${token}` },
                  })
                    .then((r) => r.blob())
                    .then((blob) => {
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `irsspl-${activeCode}-results.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    });
                }}
              >
                Export Own Results (CSV)
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void comPrvOffApi
                .submitPrivacyRequest(token, privacyForm)
                .then(() => {
                  setNotice("Privacy request submitted.");
                  setPrivacyForm((prev) => ({ ...prev, details: "" }));
                  return refreshData();
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Request failed."));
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
              style={inputStyle}
              value={privacyForm.request_type}
              onChange={(e) =>
                setPrivacyForm({
                  ...privacyForm,
                  request_type: e.target.value as
                    | "DATA_EXPORT"
                    | "CORRECTION"
                    | "DELETION"
                    | "CONSENT_WITHDRAWAL",
                })
              }
            >
              <option value="DATA_EXPORT">Data Access / Export</option>
              <option value="CORRECTION">Profile Correction</option>
              <option value="DELETION">Account Deletion Request</option>
              <option value="CONSENT_WITHDRAWAL">Consent Withdrawal</option>
            </select>
            <input
              required
              placeholder="Request details"
              style={inputStyle}
              value={privacyForm.details}
              onChange={(e) => setPrivacyForm({ ...privacyForm, details: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Submit Privacy Request
            </button>
          </form>

          {notifications.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <strong>Notifications ({notifications.length})</strong>
              {notifications.map((n) => (
                <div
                  key={n.notification_id}
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#F3F0E8", fontSize: "0.84rem" }}
                >
                  <strong>{n.title}</strong> — {n.message} ({n.channel})
                </div>
              ))}
            </div>
          )}

          {privacyReqs.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <strong>Privacy Requests ({privacyReqs.length})</strong>
              {privacyReqs.map((pr) => (
                <div
                  key={pr.request_id}
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#F3F0E8", fontSize: "0.84rem" }}
                >
                  <strong>{pr.request_type}</strong> · {pr.details} · <strong>{pr.status}</strong>
                </div>
              ))}
            </div>
          )}

          {protests.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <strong>My Protests ({protests.length})</strong>
              {protests.map((pt) => (
                <div
                  key={pt.protest_id}
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#F3F0E8", fontSize: "0.84rem" }}
                >
                  {pt.reason} · <strong>{pt.status}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "support" && <SupportTicketPanel token={token} role={user.role} />}
      {tab === "security" && <AccountSecurityPanel user={user} token={token} />}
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

