"use client";

import { useCallback, useEffect, useState } from "react";
import {
  adminOpsApi,
  bilFinSpnApi,
  comPrvOffApi,
  evtResApi,
  filesApi,
  getApiBaseUrl,
  membershipApi,
  orgApi,
  safeLeaApi,
  type AcademyTransferItem,
  type AdminGuardianLinkItem,
  type AdminOverview,
  type AdminRegistrationItem,
  type AdminTaskItem,
  type AuthUser,
  type BatchItem,
  type CompetitionItem,
  type CompetitionResultItem,
  type FinanceReconciliationData,
  type InvoiceItem,
  type LeagueTeamItem,
  type PersonalCoachingItem,
  type PrivacyRequestItem,
  type ProtestItem,
  type RefundItem,
  type SafetyIncidentItem,
  type SeasonItem,
  type SponsorContractItem,
  type SponsorItem,
  type StoredFileItem,
  type StudentMembershipDetail,
  type SyncConflictItem,
  type VenueQrItem,
} from "@irsspl/shared";
import {
  AccountSecurityPanel,
  ProtectedPortalGate,
  QrMatrixSvg,
  SupportTicketPanel,
} from "@irsspl/ui";

type TabKey =
  | "overview"
  | "tasks"
  | "registrations"
  | "guardians"
  | "batches"
  | "safety_league"
  | "events"
  | "finance"
  | "cms_prv_off"
  | "support"
  | "security";

const TABS: Array<{ key: TabKey; label: string; requiredPerm?: string[] }> = [
  { key: "overview", label: "Dashboard & Task Allocation" },
  { key: "tasks", label: "Task Queue", requiredPerm: ["admin.tasks.manage"] },
  { key: "registrations", label: "Student / Coach Verification", requiredPerm: ["registration.review"] },
  { key: "guardians", label: "Guardian Links", requiredPerm: ["registration.review"] },
  { key: "batches", label: "Academies, Batches & Transfers", requiredPerm: ["academy.ops"] },
  { key: "safety_league", label: "Safety & League", requiredPerm: ["academy.ops", "events.manage"] },
  { key: "events", label: "Events, External QR & Results", requiredPerm: ["events.manage", "results.verify"] },
  { key: "finance", label: "Finance, Refunds & Sponsors", requiredPerm: ["finance.routine"] },
  { key: "cms_prv_off", label: "Reports, Privacy & Sync" },
  { key: "support", label: "Support Ticket Queue" },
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

function AdminWorkspace({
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

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [tasks, setTasks] = useState<AdminTaskItem[]>([]);
  const [registrations, setRegistrations] = useState<AdminRegistrationItem[]>([]);
  const [guardians, setGuardians] = useState<AdminGuardianLinkItem[]>([]);
  const [academies, setAcademies] = useState<
    Array<{ academy_id: string; code: string; name: string }>
  >([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [competitions, setCompetitions] = useState<CompetitionItem[]>([]);
  const [venueQrs, setVenueQrs] = useState<VenueQrItem[]>([]);
  const [results, setResults] = useState<CompetitionResultItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [transfers, setTransfers] = useState<AcademyTransferItem[]>([]);
  const [personalCoaching, setPersonalCoaching] = useState<PersonalCoachingItem[]>([]);
  const [memberships, setMemberships] = useState<StudentMembershipDetail[]>([]);
  const [incidents, setIncidents] = useState<SafetyIncidentItem[]>([]);
  const [seasons, setSeasons] = useState<SeasonItem[]>([]);
  const [teams, setTeams] = useState<LeagueTeamItem[]>([]);
  const [protests, setProtests] = useState<ProtestItem[]>([]);
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
  const [reconcile, setReconcile] = useState<FinanceReconciliationData | null>(null);
  const [sponsors, setSponsors] = useState<SponsorItem[]>([]);
  const [contracts, setContracts] = useState<SponsorContractItem[]>([]);
  const [privacyReqs, setPrivacyReqs] = useState<PrivacyRequestItem[]>([]);
  const [syncConflicts, setSyncConflicts] = useState<SyncConflictItem[]>([]);
  const [storedFiles, setStoredFiles] = useState<StoredFileItem[]>([]);

  const [seasonForm, setSeasonForm] = useState({
    season_code: "MH-2026",
    name: "Maharashtra Season 2026",
    start_date: "2026-10-01",
    end_date: "2027-03-31",
  });
  const [teamForm, setTeamForm] = useState({
    season_id: "",
    academy_id: "",
    name: "",
    category: "Inline Junior",
    coach_user_code: "",
    max_size: 10,
  });
  const [annForm, setAnnForm] = useState({
    slug: "",
    title: "",
    summary: "",
    body: "",
    category: "NEWS" as "NEWS" | "COMPETITION" | "RULEBOOK" | "SAFETY",
  });
  const [coachAssignForm, setCoachAssignForm] = useState({
    batch_id: "",
    coach_user_code: "",
    is_substitute: false,
  });

  const [batchForm, setBatchForm] = useState({
    academy_id: "",
    name: "",
    category: "Speed Track Junior",
    schedule_summary: "Mon/Wed/Fri 17:00-18:30",
    capacity: 30,
    coach_user_code: "",
  });

  const [compForm, setCompForm] = useState({
    event_code: "",
    title: "",
    venue: "",
    starts_at: "2026-12-20T09:00:00Z",
    ends_at: "2026-12-21T18:00:00Z",
  });

  const [qrForm, setQrForm] = useState({
    event_code: "",
    event_title: "",
    participant_type: "EXTERNAL_ATHLETE" as "EXTERNAL_ATHLETE" | "EXTERNAL_COACH",
    ttl_hours: 24,
  });
  const [issuedQr, setIssuedQr] = useState<{
    qr_id: string;
    qr_token: string;
    spot_register_url: string;
    event_code: string;
    event_title: string;
    participant_type: string;
  } | null>(null);
  const [issuingQr, setIssuingQr] = useState(false);

  const [invForm, setInvForm] = useState({
    person_email: "",
    user_code: "",
    description: "Annual Student Membership",
    amount_minor: 250000,
  });

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        ov,
        reg,
        gl,
        ac,
        ba,
        co,
        qr,
        res,
        inv,
        trns,
        pcs,
        mems,
        incs,
        seas,
        tms,
        prots,
        refs,
        rec,
        sps,
        ctrs,
        preqs,
        confs,
        filesList,
      ] = await Promise.all([
        adminOpsApi.overview(token),
        adminOpsApi.listRegistrations(token).catch(() => []),
        adminOpsApi.listGuardianLinks(token).catch(() => []),
        adminOpsApi.listActiveAcademies(token).catch(() => []),
        adminOpsApi.listBatches(token).catch(() => []),
        adminOpsApi.listCompetitions(token).catch(() => []),
        adminOpsApi.listVenueQrs(token).catch(() => []),
        adminOpsApi.listResults(token).catch(() => []),
        adminOpsApi.listInvoices(token).catch(() => []),
        orgApi.listTransfers(token).catch(() => []),
        orgApi.listPersonalCoaching(token).catch(() => []),
        membershipApi.listMemberships(token).catch(() => []),
        safeLeaApi.listIncidents(token).catch(() => []),
        safeLeaApi.listSeasons(token).catch(() => []),
        safeLeaApi.listTeams(token).catch(() => []),
        evtResApi.listProtests(token).catch(() => []),
        bilFinSpnApi.listRefunds(token).catch(() => []),
        bilFinSpnApi.reconciliation(token).catch(() => null),
        bilFinSpnApi.listSponsors(token).catch(() => []),
        bilFinSpnApi.listSponsorContracts(token).catch(() => []),
        comPrvOffApi.listPrivacyRequests(token).catch(() => []),
        comPrvOffApi.listSyncConflicts(token).catch(() => []),
        filesApi.listMyFiles(token).catch(() => []),
      ]);
      setOverview(ov);
      setRegistrations(reg);
      setGuardians(gl);
      setAcademies(ac);
      setBatches(ba);
      setCompetitions(co);
      setVenueQrs(qr);
      setResults(res);
      setInvoices(inv);
      setTransfers(trns);
      setPersonalCoaching(pcs);
      setMemberships(mems);
      setIncidents(incs);
      setSeasons(seas);
      setTeams(tms);
      setProtests(prots);
      setRefunds(refs);
      setReconcile(rec);
      setSponsors(sps);
      setContracts(ctrs);
      setPrivacyReqs(preqs);
      setSyncConflicts(confs);
      setStoredFiles(filesList);

      if (ac.length > 0 && !batchForm.academy_id) {
        setBatchForm((prev) => ({ ...prev, academy_id: ac[0].academy_id }));
        setTeamForm((prev) => ({ ...prev, academy_id: ac[0].academy_id }));
      }
      if (seas.length > 0 && !teamForm.season_id) {
        setTeamForm((prev) => ({ ...prev, season_id: seas[0].season_id }));
      }
      if (ba.length > 0 && !coachAssignForm.batch_id) {
        setCoachAssignForm((prev) => ({ ...prev, batch_id: ba[0].batch_id }));
      }

      try {
        const taskList = await adminOpsApi.listTasks(token);
        setTasks(taskList);
      } catch {
        setTasks([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Admin operations.");
    } finally {
      setLoading(false);
    }
  }, [token, batchForm.academy_id, coachAssignForm.batch_id, teamForm.season_id]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  async function handleVerifyRegistration(
    applicationId: string,
    decision: "APPROVED" | "REJECTED" | "CORRECTION_REQUIRED"
  ) {
    setError(null);
    setNotice(null);
    try {
      const res = await adminOpsApi.verifyRegistration(
        token,
        applicationId,
        decision,
        `Admin review: ${decision}`
      );
      setNotice(
        res.issued_user_code
          ? `Approved! Issued permanent User ID ${res.issued_user_code}${
              res.setup_token ? ` (setup token: ${res.setup_token})` : ""
            }`
          : `Application marked ${res.status}.`
      );
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification action failed.");
    }
  }

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await adminOpsApi.createBatch(token, {
        ...batchForm,
        coach_user_code: batchForm.coach_user_code.trim() || undefined,
      });
      setNotice(`Batch "${created.name}" created.`);
      setBatchForm((prev) => ({ ...prev, name: "", coach_user_code: "" }));
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create batch.");
    }
  }

  async function handleCreateCompetition(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await adminOpsApi.createCompetition(token, {
        ...compForm,
        event_tier: "ORDINARY",
      });
      setNotice(`Competition ${created.event_code} scheduled.`);
      setCompForm({
        event_code: "",
        title: "",
        venue: "",
        starts_at: "2026-12-20T09:00:00Z",
        ends_at: "2026-12-21T18:00:00Z",
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to schedule competition.");
    }
  }

  async function handleCreateVenueQr(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIssuingQr(true);
    try {
      const created = await adminOpsApi.createVenueQr(token, qrForm);
      setIssuedQr({
        ...created,
        event_code: qrForm.event_code.trim(),
        event_title: qrForm.event_title.trim(),
        participant_type: qrForm.participant_type,
      });
      setNotice(`External-only Venue QR issued: ${created.spot_register_url}`);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create venue QR.");
    } finally {
      setIssuingQr(false);
    }
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await adminOpsApi.createInvoice(token, {
        ...invForm,
        user_code: invForm.user_code.trim() || undefined,
      });
      setNotice(`Invoice ${created.invoice_number} issued.`);
      setInvForm({
        person_email: "",
        user_code: "",
        description: "Annual Student Membership",
        amount_minor: 250000,
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to issue invoice.");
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
            Central Admin · Permissions: <strong style={{ color: "#101820" }}>{Object.keys(user.permissions).join(", ") || "Base Admin"}</strong>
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
          {loading ? "Refreshing..." : "Refresh Data"}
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

      {tab === "overview" && overview && (
        <div style={{ display: "grid", gap: 20 }}>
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
              {/* A. Orange Performance Card: Pending Verifications */}
              <div className="irsspl-kpi-card irsspl-card-orange" style={{ color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#F4510B", display: "grid", placeItems: "center", fontWeight: 800 }}>
                  ✓
                </div>
                <div>
                  <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                    {overview.pending_registrations}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#FFF0E1", fontWeight: 600 }}>
                    <span>Pending Verifications</span>
                    <span>Queue</span>
                  </div>
                </div>
              </div>

              {/* B. Dark Sports Card: Open Admin Tasks */}
              <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                  <path d="M 110 120 Q 150 55 210 25" fill="none" stroke="#F4510B" strokeWidth="2.5" />
                </svg>
                <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#14282E", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.8rem" }}>
                  TQ
                </div>
                <div style={{ position: "relative", zIndex: 1 }}>
                  <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                    {overview.open_tasks}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#C5CECA", fontWeight: 600 }}>
                    <span>Open Admin Tasks</span>
                    <span>Claimable</span>
                  </div>
                </div>
              </div>

              {/* C. Clean White Card: Active Batches */}
              <div className="irsspl-kpi-card irsspl-card-clean" style={{ color: "#101820", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#FFF0E1", color: "#F4510B", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.82rem" }}>
                  B
                </div>
                <div>
                  <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                    {overview.active_batches}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#526060", fontWeight: 600 }}>
                    <span>Active Batches</span>
                    <span>{overview.competitions} events</span>
                  </div>
                </div>
              </div>

              {/* B. Dark Sports Card: Pending Invoices */}
              <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                  <path d="M 105 120 Q 145 55 205 22" fill="none" stroke="#F4510B" strokeWidth="2.5" />
                </svg>
                <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#14282E", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.8rem" }}>
                  ₹
                </div>
                <div style={{ position: "relative", zIndex: 1 }}>
                  <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                    {overview.pending_invoices}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#C5CECA", fontWeight: 600 }}>
                    <span>Pending Invoices</span>
                    <span>Finance</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Operations Quick Overview */}
            <div className="irsspl-card-clean" style={{ padding: 22, display: "grid", gap: 14, alignContent: "space-between" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#101820" }}>
                  Operations Overview
                </strong>
                <button
                  type="button"
                  onClick={() => onSwitchTab("tasks")}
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
                  Open Task Queue
                </button>
              </div>
              <div style={{ display: "grid", gap: 12 }}>
                <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                    Verifications &amp; Guardian Links: {overview.pending_registrations} pending · {overview.guardian_links} links
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#526060" }}>Atomic claim &amp; approval queue</div>
                </div>
                <div style={{ borderLeft: "3px solid #F4510B", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#101820" }}>
                    Competitions &amp; Batches: {overview.competitions} events · {overview.active_batches} batches
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#526060" }}>External QR &amp; official results control</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="irsspl-btn"
                  onClick={() => onSwitchTab("registrations")}
                  style={{
                    borderRadius: 9999,
                    border: "none",
                    background: "linear-gradient(135deg, #FF6D00 0%, #F4510B 55%, #D93600 100%)",
                    color: "#FFFFFF",
                    padding: "10px 18px",
                    fontSize: "0.84rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Verify Applications
                </button>
                <button
                  type="button"
                  className="irsspl-nav-pill"
                  onClick={() => onSwitchTab("events")}
                  style={{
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
                  Events &amp; QR
                </button>
                <button
                  type="button"
                  className="irsspl-nav-pill"
                  onClick={() => onSwitchTab("finance")}
                  style={{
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
                  Finance
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "tasks" && (
        <div style={{ display: "grid", gap: 8 }}>
          {tasks.length === 0 ? (
            <p style={{ margin: 0, color: "#536060" }}>
              No claimable tasks (or `admin.tasks.manage` permission not assigned).
            </p>
          ) : (
            tasks.map((t) => (
              <div
                key={t.task_id}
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
                    {t.task_type} ({t.object_id})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                    Status: <strong>{t.status}</strong> · Version {t.version}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {t.status === "OPEN" && (
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void adminOpsApi
                          .claimTask(token, t.task_id, t.version)
                          .then(() => refreshAll())
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Claim failed")
                          )
                      }
                    >
                      Claim Task
                    </button>
                  )}
                  {t.status === "CLAIMED" && (
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void adminOpsApi
                          .decideTask(
                            token,
                            t.task_id,
                            t.version,
                            "APPROVED",
                            "Verified by Admin"
                          )
                          .then(() => refreshAll())
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Decision failed")
                          )
                      }
                    >
                      Approve
                    </button>
                  )}
                  {(t.status === "OPEN" || t.status === "CLAIMED") && (
                    <button
                      type="button"
                      style={{
                        ...btnStyle,
                        background: "#F3F0E8",
                        color: "#F4510B",
                        border: "1px solid #DDDCD5",
                      }}
                      onClick={() =>
                        void adminOpsApi
                          .escalateTask(
                            token,
                            t.task_id,
                            t.version,
                            "Escalated by Central Admin for Super Admin review"
                          )
                          .then(() => {
                            setNotice(`Task ${t.object_id} escalated to Super Admin.`);
                            return refreshAll();
                          })
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Escalation failed")
                          )
                      }
                    >
                      Escalate
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "registrations" && (
        <div style={{ display: "grid", gap: 10 }}>
          {registrations.length === 0 ? (
            <p style={{ margin: 0, color: "#536060" }}>No registration applications yet.</p>
          ) : (
            registrations.map((r) => (
              <div
                key={r.application_id}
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
                    [{r.application_type}] {r.full_name}
                  </strong>{" "}
                  <span style={{ fontSize: "0.82rem", color: "#536060" }}>
                    ({r.google_email} · {r.mobile})
                  </span>
                  <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                    Status: <strong>{r.status}</strong> · Duplicate Flag:{" "}
                    <strong>{r.duplicate_flag ? "YES" : "No"}</strong>
                  </div>
                </div>
                {r.status !== "APPROVED" && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() => void handleVerifyRegistration(r.application_id, "APPROVED")}
                    >
                      Approve & Issue ID
                    </button>
                    <button
                      type="button"
                      style={{ ...btnStyle, background: "#8B5E34" }}
                      onClick={() =>
                        void handleVerifyRegistration(r.application_id, "CORRECTION_REQUIRED")
                      }
                    >
                      Request Correction
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "guardians" && (
        <div style={{ display: "grid", gap: 8 }}>
          {guardians.map((gl) => (
            <div
              key={gl.link_id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px 14px",
                borderRadius: 12,
                background: "#F3F0E8",
              }}
            >
              <div>
                <strong>
                  {gl.guardian_name} ({gl.relationship}) → {gl.athlete_name}
                </strong>
                <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                  {gl.guardian_email} · Status: <strong>{gl.verification_status}</strong>
                </div>
              </div>
              <button
                type="button"
                style={btnStyle}
                onClick={() =>
                  void adminOpsApi
                    .updateGuardianLink(
                      token,
                      gl.link_id,
                      gl.verification_status === "VERIFIED" ? "REVOKED" : "VERIFIED"
                    )
                    .then(() => refreshAll())
                }
              >
                {gl.verification_status === "VERIFIED" ? "Revoke" : "Verify"}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "batches" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleCreateBatch}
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
              value={batchForm.academy_id}
              onChange={(e) => setBatchForm({ ...batchForm, academy_id: e.target.value })}
            >
              <option value="">Select Academy</option>
              {academies.map((a) => (
                <option key={a.academy_id} value={a.academy_id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Batch Name"
              style={inputStyle}
              value={batchForm.name}
              onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
            />
            <input
              required
              placeholder="Category"
              style={inputStyle}
              value={batchForm.category}
              onChange={(e) => setBatchForm({ ...batchForm, category: e.target.value })}
            />
            <input
              required
              placeholder="Schedule Summary"
              style={inputStyle}
              value={batchForm.schedule_summary}
              onChange={(e) =>
                setBatchForm({ ...batchForm, schedule_summary: e.target.value })
              }
            />
            <input
              placeholder="Coach User ID (optional)"
              style={inputStyle}
              value={batchForm.coach_user_code}
              onChange={(e) =>
                setBatchForm({ ...batchForm, coach_user_code: e.target.value })
              }
            />
            <button type="submit" style={btnStyle}>
              Create Batch
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {batches.map((b) => (
              <div
                key={b.batch_id}
                style={{ padding: "12px 14px", borderRadius: 12, background: "#F3F0E8" }}
              >
                <strong>
                  {b.name} ({b.category})
                </strong>
                <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                  {b.schedule_summary} · Capacity {b.capacity} · Coach:{" "}
                  <strong>{b.coach_user_code || "Unassigned"}</strong>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!coachAssignForm.batch_id) return;
              setError(null);
              setNotice(null);
              void orgApi
                .assignCoachToBatch(token, coachAssignForm)
                .then(() => {
                  setNotice(`Assigned coach ${coachAssignForm.coach_user_code} to batch.`);
                  setCoachAssignForm((prev) => ({ ...prev, coach_user_code: "", is_substitute: false }));
                  return refreshAll();
                })
                .catch((err) =>
                  setError(err instanceof Error ? err.message : "Coach assignment failed.")
                );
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
              value={coachAssignForm.batch_id}
              onChange={(e) => setCoachAssignForm({ ...coachAssignForm, batch_id: e.target.value })}
            >
              <option value="">Select Batch for Coach Assignment</option>
              {batches.map((b) => (
                <option key={b.batch_id} value={b.batch_id}>
                  {b.name} ({b.category})
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Coach User ID (IRSSPL-CO-...)"
              style={inputStyle}
              value={coachAssignForm.coach_user_code}
              onChange={(e) =>
                setCoachAssignForm({ ...coachAssignForm, coach_user_code: e.target.value })
              }
            />
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.86rem" }}>
              <input
                type="checkbox"
                checked={coachAssignForm.is_substitute}
                onChange={(e) =>
                  setCoachAssignForm({ ...coachAssignForm, is_substitute: e.target.checked })
                }
              />
              Substitute Coach
            </label>
            <button type="submit" style={btnStyle}>
              Assign Coach
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            <strong>Academy Transfer Requests ({transfers.length})</strong>
            {transfers.map((tr) => (
              <div
                key={tr.transfer_id}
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
                    {tr.athlete_user_code}: {tr.from_academy_name || "Unassigned"} →{" "}
                    {tr.to_academy_name || tr.to_academy_id}
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                    Status: <strong>{tr.status}</strong> · Releasing: {tr.releasing_check_status} ·
                    Receiving: {tr.receiving_check_status} · v{tr.version}
                  </div>
                </div>
                {tr.status === "PENDING" && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {tr.releasing_check_status === "PENDING" && (
                      <button
                        type="button"
                        style={btnStyle}
                        onClick={() =>
                          void orgApi
                            .decideTransfer(token, tr.transfer_id, {
                              check_side: "RELEASING",
                              decision: "APPROVED",
                              note: "Releasing academy cleared",
                              expected_version: tr.version,
                            })
                            .then(() => refreshAll())
                            .catch((err) =>
                              setError(err instanceof Error ? err.message : "Transfer check failed.")
                            )
                        }
                      >
                        Approve Releasing
                      </button>
                    )}
                    {tr.receiving_check_status === "PENDING" && (
                      <button
                        type="button"
                        style={{ ...btnStyle, background: "#8B5E34" }}
                        onClick={() =>
                          void orgApi
                            .decideTransfer(token, tr.transfer_id, {
                              check_side: "RECEIVING",
                              decision: "APPROVED",
                              note: "Receiving academy capacity cleared",
                              expected_version: tr.version,
                            })
                            .then(() => refreshAll())
                            .catch((err) =>
                              setError(err instanceof Error ? err.message : "Transfer check failed.")
                            )
                        }
                      >
                        Approve Receiving
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}

            {personalCoaching.length > 0 && (
              <>
                <strong style={{ marginTop: 6 }}>
                  Personal Coaching Requests ({personalCoaching.length})
                </strong>
                {personalCoaching.map((pc) => (
                  <div
                    key={pc.coaching_id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "10px 14px",
                      borderRadius: 12,
                      background: "#F3F0E8",
                    }}
                  >
                    <div>
                      <strong>
                        {pc.athlete_user_code} â†” {pc.coach_user_code}
                      </strong>{" "}
                      ({pc.academy_name}) · <strong>{pc.status}</strong>
                    </div>
                    {pc.status === "REQUESTED" && (
                      <button
                        type="button"
                        style={btnStyle}
                        onClick={() =>
                          void orgApi
                            .decidePersonalCoaching(token, pc.coaching_id, "ACTIVE")
                            .then(() => refreshAll())
                        }
                      >
                        Approve Assignment
                      </button>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {tab === "safety_league" && (
        <div style={{ display: "grid", gap: 18 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void safeLeaApi
                .createSeason(token, seasonForm)
                .then(() => {
                  setNotice("League season created.");
                  return refreshAll();
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Season creation failed."));
            }}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              gap: 10,
              background: "#F3F0E8",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Season Code"
              style={inputStyle}
              value={seasonForm.season_code}
              onChange={(e) => setSeasonForm({ ...seasonForm, season_code: e.target.value })}
            />
            <input
              required
              placeholder="Season Name"
              style={inputStyle}
              value={seasonForm.name}
              onChange={(e) => setSeasonForm({ ...seasonForm, name: e.target.value })}
            />
            <input
              type="date"
              required
              style={inputStyle}
              value={seasonForm.start_date}
              onChange={(e) => setSeasonForm({ ...seasonForm, start_date: e.target.value })}
            />
            <input
              type="date"
              required
              style={inputStyle}
              value={seasonForm.end_date}
              onChange={(e) => setSeasonForm({ ...seasonForm, end_date: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Create Season
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!teamForm.season_id || !teamForm.academy_id) return;
              void safeLeaApi
                .createTeam(token, {
                  ...teamForm,
                  coach_user_code: teamForm.coach_user_code.trim() || undefined,
                })
                .then(() => {
                  setNotice("Academy league team created.");
                  setTeamForm((prev) => ({ ...prev, name: "", coach_user_code: "" }));
                  return refreshAll();
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Team creation failed."));
            }}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: 10,
              background: "#F3F0E8",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <select
              required
              style={inputStyle}
              value={teamForm.season_id}
              onChange={(e) => setTeamForm({ ...teamForm, season_id: e.target.value })}
            >
              <option value="">Select Season</option>
              {seasons.map((s) => (
                <option key={s.season_id} value={s.season_id}>
                  {s.season_code} — {s.name}
                </option>
              ))}
            </select>
            <select
              required
              style={inputStyle}
              value={teamForm.academy_id}
              onChange={(e) => setTeamForm({ ...teamForm, academy_id: e.target.value })}
            >
              <option value="">Select Academy</option>
              {academies.map((a) => (
                <option key={a.academy_id} value={a.academy_id}>
                  {a.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Team Name"
              style={inputStyle}
              value={teamForm.name}
              onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
            />
            <input
              required
              placeholder="Category"
              style={inputStyle}
              value={teamForm.category}
              onChange={(e) => setTeamForm({ ...teamForm, category: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Create Academy Team
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            <strong>League Teams ({teams.length})</strong>
            {teams.map((tm) => (
              <div
                key={tm.team_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>
                    {tm.name} ({tm.category})
                  </strong>{" "}
                  · {tm.academy_name} · <strong>{tm.status}</strong>
                </div>
                {tm.status !== "LOCKED" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void safeLeaApi
                        .lockTeam(token, tm.team_id)
                        .then(() => refreshAll())
                        .catch((err) => setError(err instanceof Error ? err.message : "Lock failed."))
                    }
                  >
                    Approve & Lock Roster
                  </button>
                )}
              </div>
            ))}

            <strong style={{ marginTop: 6 }}>Safety & Safeguarding Incidents ({incidents.length})</strong>
            {incidents.map((inc) => (
              <div
                key={inc.incident_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>
                    [{inc.severity}] {inc.athlete_user_code} ({inc.scope_type})
                  </strong>{" "}
                  · {inc.description} · <strong>{inc.status}</strong>
                </div>
                {inc.status !== "RESOLVED" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void safeLeaApi
                        .actionIncident(token, inc.incident_id, {
                          status: inc.is_safeguarding && inc.severity === "CRITICAL" ? "ESCALATED_SUPER_ADMIN" : "RESOLVED",
                          resolution_notes: "Triaged by Central Admin",
                        })
                        .then(() => refreshAll())
                        .catch((err) => setError(err instanceof Error ? err.message : "Action failed."))
                    }
                  >
                    {inc.is_safeguarding && inc.severity === "CRITICAL" ? "Escalate to Super Admin" : "Resolve"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "events" && (
        <div style={{ display: "grid", gap: 18 }}>
          <form
            onSubmit={handleCreateCompetition}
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
              placeholder="Event Code (e.g. IRSSPL-OPEN-26)"
              style={inputStyle}
              value={compForm.event_code}
              onChange={(e) => setCompForm({ ...compForm, event_code: e.target.value })}
            />
            <input
              required
              placeholder="Event Title"
              style={inputStyle}
              value={compForm.title}
              onChange={(e) => setCompForm({ ...compForm, title: e.target.value })}
            />
            <input
              required
              placeholder="Venue"
              style={inputStyle}
              value={compForm.venue}
              onChange={(e) => setCompForm({ ...compForm, venue: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Schedule Competition
            </button>
          </form>

          <form
            onSubmit={handleCreateVenueQr}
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
              minLength={3}
              placeholder="Event Code for QR (min 3 chars)"
              style={inputStyle}
              value={qrForm.event_code}
              onChange={(e) => setQrForm({ ...qrForm, event_code: e.target.value })}
            />
            <input
              required
              minLength={3}
              placeholder="Event Title (min 3 chars)"
              style={inputStyle}
              value={qrForm.event_title}
              onChange={(e) => setQrForm({ ...qrForm, event_title: e.target.value })}
            />
            <select
              style={inputStyle}
              value={qrForm.participant_type}
              onChange={(e) =>
                setQrForm({
                  ...qrForm,
                  participant_type: e.target.value as "EXTERNAL_ATHLETE" | "EXTERNAL_COACH",
                })
              }
            >
              <option value="EXTERNAL_ATHLETE">EXTERNAL_ATHLETE</option>
              <option value="EXTERNAL_COACH">EXTERNAL_COACH</option>
            </select>
            <button type="submit" disabled={issuingQr} style={btnStyle}>
              {issuingQr ? "Issuing QR..." : "Issue External Venue QR"}
            </button>
          </form>

          {issuedQr && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 18,
                padding: 16,
                borderRadius: 12,
                background: "#303B3B",
                color: "#FFFFFF",
                border: "1px solid #465454",
              }}
            >
              <QrMatrixSvg
                value={
                  typeof window !== "undefined"
                    ? `${window.location.origin}${issuedQr.spot_register_url}`
                    : issuedQr.spot_register_url
                }
                size={128}
                label={`Venue QR for ${issuedQr.event_code}`}
              />
              <div style={{ display: "grid", gap: 6, minWidth: 220, flex: 1 }}>
                <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#FF763D", textTransform: "uppercase" }}>
                  External-Only Venue QR Ready
                </div>
                <div style={{ fontSize: "1.02rem", fontWeight: 800 }}>
                  {issuedQr.event_code} · {issuedQr.event_title}
                </div>
                <div style={{ fontSize: "0.84rem", color: "#F3F0E8" }}>
                  Participant Type: <strong>{issuedQr.participant_type}</strong>
                </div>
                <div style={{ fontSize: "0.78rem", fontFamily: "monospace", color: "#C5CECA", wordBreak: "break-all" }}>
                  {issuedQr.spot_register_url}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                  <a
                    href={issuedQr.spot_register_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      ...btnStyle,
                      display: "inline-flex",
                      alignItems: "center",
                      textDecoration: "none",
                    }}
                  >
                    Open Spot-Register Page
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined" && window.navigator?.clipboard) {
                        const fullUrl = `${window.location.origin}${issuedQr.spot_register_url}`;
                        void window.navigator.clipboard.writeText(fullUrl);
                        setNotice(`Copied QR URL: ${fullUrl}`);
                      }
                    }}
                    style={{
                      borderRadius: 9999,
                      border: "1px solid #F3F0E8",
                      background: "transparent",
                      color: "#F3F0E8",
                      padding: "8px 14px",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Copy QR URL
                  </button>
                </div>
              </div>
            </div>
          )}

          <div style={{ display: "grid", gap: 8 }}>
            {competitions.map((c) => (
              <div
                key={c.event_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>
                    {c.event_code} — {c.title}
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                    {c.venue} · Tier: {c.event_tier} · {c.status}
                  </div>
                </div>
                {c.status !== "PUBLISHED" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void evtResApi
                        .publishCompetition(token, c.event_id)
                        .then(() => refreshAll())
                        .catch((err) => setError(err instanceof Error ? err.message : "Publish failed."))
                    }
                  >
                    Publish Event
                  </button>
                )}
              </div>
            ))}
            {protests.map((pt) => (
              <div
                key={pt.protest_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>Protest by {pt.submitted_by_user_code}</strong>: {pt.reason} ·{" "}
                  <strong>{pt.status}</strong>
                </div>
                {pt.status === "SUBMITTED" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void evtResApi
                        .decideProtest(token, pt.protest_id, {
                          status: "ACCEPTED",
                          resolution_note: "Reviewed by Admin",
                        })
                        .then(() => refreshAll())
                    }
                  >
                    Accept Protest
                  </button>
                )}
              </div>
            ))}
            {venueQrs.map((q) => (
              <div
                key={q.qr_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#F3F0E8" }}
              >
                <strong>
                  QR: {q.event_code} ({q.participant_type})
                </strong>{" "}
                · {q.status}
              </div>
            ))}
            {results.map((r) => (
              <div
                key={r.result_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>
                    #{r.position} {r.athlete_name} ({r.athlete_code})
                  </strong>{" "}
                  · {r.official_time_ms}ms · {r.result_status}
                </div>
                {!r.qualification_confirmed && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void adminOpsApi.confirmResult(token, r.result_id).then(() => refreshAll())
                    }
                  >
                    Confirm Final Result
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "finance" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleCreateInvoice}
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
              type="email"
              placeholder="Member Email"
              style={inputStyle}
              value={invForm.person_email}
              onChange={(e) => setInvForm({ ...invForm, person_email: e.target.value })}
            />
            <input
              placeholder="User ID (optional)"
              style={inputStyle}
              value={invForm.user_code}
              onChange={(e) => setInvForm({ ...invForm, user_code: e.target.value })}
            />
            <input
              required
              placeholder="Description"
              style={inputStyle}
              value={invForm.description}
              onChange={(e) => setInvForm({ ...invForm, description: e.target.value })}
            />
            <input
              type="number"
              min={100}
              required
              placeholder="Amount (paise)"
              style={inputStyle}
              value={invForm.amount_minor}
              onChange={(e) =>
                setInvForm({ ...invForm, amount_minor: Number(e.target.value) || 100 })
              }
            />
            <button type="submit" style={btnStyle}>
              Issue Invoice
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {invoices.map((inv) => (
              <div
                key={inv.invoice_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>
                    {inv.invoice_number} — {inv.description}
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                    {inv.person_email} · {inv.currency} {(inv.amount_minor / 100).toFixed(2)} ·{" "}
                    <strong>{inv.status}</strong>
                  </div>
                </div>
                {inv.status === "PENDING" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void adminOpsApi
                        .markInvoicePaid(token, inv.invoice_id, `TXN-${Date.now()}`)
                        .then(() => refreshAll())
                    }
                  >
                    Record Paid
                  </button>
                )}
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <strong>Memberships & Digital Credentials ({memberships.length})</strong>
            {memberships.map((m) => (
              <div
                key={m.user_code}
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
                    {m.full_name} ({m.user_code})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#536060" }}>
                    {m.member_type} · Status: <strong>{m.status}</strong>
                    {m.card_number ? ` · Card: ${m.card_number}` : ""}
                    {m.academy_name ? ` · ${m.academy_name}` : ""}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {m.status === "PENDING_PAYMENT" && m.membership_id && (
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void membershipApi
                          .activateMembership(token, m.membership_id!)
                          .then(() => refreshAll())
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Activation blocked.")
                          )
                      }
                    >
                      Verify & Activate
                    </button>
                  )}
                  {m.status === "ACTIVE" && (
                    <button
                      type="button"
                      style={{ ...btnStyle, background: "#F4510B" }}
                      onClick={() =>
                        void membershipApi
                          .revokeCredential(token, m.user_code, "Revoked by Central Admin")
                          .then(() => refreshAll())
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Revocation failed.")
                          )
                      }
                    >
                      Revoke Credential
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {reconcile && (
            <div style={{ padding: 14, borderRadius: 12, background: "#F3F0E8", fontSize: "0.86rem" }}>
              <strong>Double-Entry Ledger Reconciliation:</strong>{" "}
              {reconcile.ledger_balanced ? "BALANCED" : "UNBALANCED"} · Debits: INR{" "}
              {(reconcile.ledger_debits_minor / 100).toFixed(2)} · Credits: INR{" "}
              {(reconcile.ledger_credits_minor / 100).toFixed(2)} · Net Cash: INR{" "}
              {(reconcile.net_cash_minor / 100).toFixed(2)}
            </div>
          )}

          {refunds.length > 0 && (
            <div style={{ display: "grid", gap: 8 }}>
              <strong>Refund Queue ({refunds.length})</strong>
              {refunds.map((rf) => (
                <div
                  key={rf.refund_id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 14px",
                    borderRadius: 12,
                    background: "#F3F0E8",
                  }}
                >
                  <div>
                    <strong>{rf.requested_by_user_code}</strong> · INR{" "}
                    {(rf.amount_minor / 100).toFixed(2)} · {rf.reason} ·{" "}
                    <strong>{rf.status}</strong>
                  </div>
                  {rf.status === "REQUESTED" && (
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void bilFinSpnApi
                          .decideRefund(token, rf.refund_id, {
                            decision: "APPROVED",
                            expected_version: rf.version,
                          })
                          .then(() => refreshAll())
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Refund failed.")
                          )
                      }
                    >
                      Approve Refund
                    </button>
                  )}
                  {rf.status === "APPROVED" && (
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void bilFinSpnApi
                          .executeRefund(token, rf.refund_id, {
                            expected_version: rf.version,
                            settlement_ref: `UTR-${rf.refund_id.slice(0, 8).toUpperCase()}`,
                          })
                          .then(() => refreshAll())
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : "Refund settlement failed.")
                          )
                      }
                    >
                      Execute Settlement
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div style={{ display: "grid", gap: 8 }}>
            <strong>Sponsorships & Contracts ({sponsors.length} leads / {contracts.length} contracts)</strong>
            {contracts.map((c) => (
              <div
                key={c.contract_id}
                style={{ padding: "8px 12px", borderRadius: 10, background: "#F3F0E8", fontSize: "0.84rem" }}
              >
                <strong>{c.contract_code}</strong> · {c.sponsor_name} ({c.industry}) ·{" "}
                {c.exclusive ? "EXCLUSIVE" : "Non-Exclusive"} · <strong>{c.status}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "cms_prv_off" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void comPrvOffApi
                .createAnnouncement(token, annForm)
                .then((res) => comPrvOffApi.publishAnnouncement(token, res.announcement_id))
                .then(() => {
                  setNotice("Announcement created and published to Public Website.");
                  setAnnForm({ slug: "", title: "", summary: "", body: "", category: "NEWS" });
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Publish failed."));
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
              required
              placeholder="Slug (e.g. pune-trials-26)"
              style={inputStyle}
              value={annForm.slug}
              onChange={(e) => setAnnForm({ ...annForm, slug: e.target.value })}
            />
            <input
              required
              placeholder="Title"
              style={inputStyle}
              value={annForm.title}
              onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
            />
            <input
              required
              placeholder="Summary"
              style={inputStyle}
              value={annForm.summary}
              onChange={(e) => setAnnForm({ ...annForm, summary: e.target.value })}
            />
            <input
              required
              placeholder="Body"
              style={inputStyle}
              value={annForm.body}
              onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Publish Announcement
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            <strong>Privacy Requests ({privacyReqs.length})</strong>
            {privacyReqs.map((pr) => (
              <div
                key={pr.request_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>
                    [{pr.request_type}] {pr.user_code}
                  </strong>{" "}
                  · {pr.details} · <strong>{pr.status}</strong>
                </div>
                {pr.status === "SUBMITTED" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void comPrvOffApi
                        .decidePrivacyRequest(token, pr.request_id, {
                          decision: "COMPLETED",
                          decision_note: "Processed by Admin",
                        })
                        .then(() => refreshAll())
                        .catch((err) => setError(err instanceof Error ? err.message : "Blocked."))
                    }
                  >
                    Complete Request
                  </button>
                )}
              </div>
            ))}

            <strong style={{ marginTop: 6 }}>Offline Sync Conflicts ({syncConflicts.length})</strong>
            {syncConflicts.map((sc) => (
              <div
                key={sc.operation_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div>
                  <strong>
                    {sc.entity_type} ({sc.device_id})
                  </strong>{" "}
                  · {sc.conflict_reason}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void comPrvOffApi
                        .resolveSyncConflict(token, sc.operation_id, {
                          resolution: "ACCEPT_OFFLINE",
                          note: "Offline payload applied after Admin review",
                        })
                        .then(() => refreshAll())
                    }
                  >
                    Accept Offline
                  </button>
                  <button
                    type="button"
                    style={{ ...btnStyle, background: "#F3F0E8", color: "#F4510B", border: "1px solid #DDDCD5" }}
                    onClick={() =>
                      void comPrvOffApi
                        .resolveSyncConflict(token, sc.operation_id, {
                          resolution: "KEEP_SERVER",
                          note: "Server record kept after review",
                        })
                        .then(() => refreshAll())
                    }
                  >
                    Keep Server Record
                  </button>
                </div>
              </div>
            ))}

            <strong style={{ marginTop: 6 }}>
              Uploaded Evidence & Member Files ({storedFiles.length})
            </strong>
            {storedFiles.map((f) => (
              <div
                key={f.file_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#F3F0E8",
                }}
              >
                <div style={{ fontSize: "0.86rem" }}>
                  <strong>[{f.category}]</strong> {f.original_filename} ·{" "}
                  {f.user_code || "Public"} · {f.status} ({f.size_bytes} bytes)
                </div>
                <button
                  type="button"
                  style={btnStyle}
                  onClick={() => {
                    void fetch(`${getApiBaseUrl()}${f.download_url}`, {
                      headers: { Authorization: `Bearer ${token}` },
                    })
                      .then(async (r) => {
                        if (!r.ok) throw new Error("Unable to download evidence file.");
                        return r.blob();
                      })
                      .then((blob) => {
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = f.original_filename || "evidence-file";
                        a.click();
                        URL.revokeObjectURL(url);
                      })
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : "Download failed.")
                      );
                  }}
                >
                  Preview / Download
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "support" && <SupportTicketPanel token={token} role={user.role} />}
      {tab === "security" && <AccountSecurityPanel user={user} token={token} />}
    </div>
  );
}

export default function AdminPortalPage() {
  return (
    <ProtectedPortalGate
      portalName="IRSSPL Central Admin Portal"
      roleLabel="CENTRAL ADMIN"
      expectedRole="ADMIN"
      subtitle="Sign in with your Central Admin email and password."
      navItems={TABS}
      getNavItems={(me) => {
        if (me.role === "SUPER_ADMIN") return TABS;
        const permKeys = Object.keys(me.permissions || {});
        if (permKeys.length === 0) {
          return TABS.filter((t) => !t.requiredPerm);
        }
        return TABS.filter(
          (t) => !t.requiredPerm || t.requiredPerm.some((p) => permKeys.includes(p))
        );
      }}
      defaultNavKey="overview"
    >
      {(user, token, activeTab, setActiveNavKey) => (
        <AdminWorkspace user={user} token={token} activeTab={activeTab as TabKey} onSwitchTab={(next) => setActiveNavKey(next)} />
      )}
    </ProtectedPortalGate>
  );
}

