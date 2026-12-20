"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAHARASHTRA_CITIES,
  adminOpsApi,
  bilFinSpnApi,
  comPrvOffApi,
  evtResApi,
  filesApi,
  getApiBaseUrl,
  membershipApi,
  orgApi,
  safeLeaApi,
  supportApi,
  type AcademyTransferItem,
  type AdminGuardianLinkItem,
  type AdminRegistrationItem,
  type AdminTaskItem,
  type AssignmentOverviewData,
  type AuthUser,
  type BatchItem,
  type CoachByocItem,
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
  type SupportTicketItem,
  type StoredFileItem,
  type StudentMembershipDetail,
  type SyncConflictItem,
  type VenueQrItem,
} from "@irsspl/shared";
import {
  MemberSecurityPanel,
  ProtectedPortalGate,
  QrMatrixSvg,
} from "@irsspl/ui";

function extractCityKeyword(text: string | null | undefined): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  for (const city of MAHARASHTRA_CITIES) {
    const key = city.split(" ")[0].toLowerCase();
    if (lower.includes(key)) return key;
  }
  return text.trim().split(" ")[0].toLowerCase() || null;
}

function cityMatches(personCity: string | null | undefined, targetCityOrBatch: string | null | undefined): boolean {
  const targetKey = extractCityKeyword(targetCityOrBatch);
  if (!targetKey) return true;
  const personKey = extractCityKeyword(personCity);
  if (!personKey) return false;
  return personKey === targetKey;
}

type TabKey =
  | "overview"
  | "create_batch"
  | "summary"
  | "tasks"
  | "registrations"
  | "guardians"
  | "safety_league"
  | "safeguarding"
  | "membership"
  | "payment_review"
  | "events"
  | "finance"
  | "cms_prv_off"
  | "my_work"
  | "support"
  | "security";

const ADMIN_SCOPE = {
  academy: ["academy.ops", "batch.manage"],
  assignments: ["student.assignment.manage", "coach.assignment.manage", "academy.ops"],
  registrations: ["registration.review", "registration.approve", "registration.reject", "coach.credentials.review"],
  guardians: ["registration.review", "guardian.verify"],
  membership: ["membership.read", "membership.manage", "digital_id.manage"],
  league: ["league.manage", "teams.manage", "teams.roster.approve"],
  competitions: ["events.manage", "events.external_qr.manage", "races.schedule.manage", "results.verify"],
  finance: ["finance.routine", "finance.read", "invoices.manage", "refunds.review"],
  incidents: ["safety.incidents.manage", "safeguarding.review"],
  business: ["sponsors.manage", "sponsors.proposals.manage", "announcements.manage", "privacy.requests.review", "compliance.monitor", "reports.operations.read"],
  support: ["support.tickets.manage", "support.enquiries.manage"],
  tasks: ["admin.tasks.read_assigned", "admin.tasks.manage", "admin.tasks.assign", "admin.tasks.reassign"],
} as const;

function adminHas(user: AuthUser, permissions: readonly string[]) {
  return user.role === "SUPER_ADMIN" || (user.role === "ADMIN" && permissions.some((permission) =>
    Object.prototype.hasOwnProperty.call(user.permissions ?? {}, permission)));
}

function hasMembershipPaymentReview(user: AuthUser) {
  return user.role === "SUPER_ADMIN" ||
    (adminHas(user, ["payments.verify"]) && (!adminHas(user, ADMIN_SCOPE.finance) || adminHas(user, ADMIN_SCOPE.business)));
}

const TABS: { key: TabKey; label: string; permissions?: readonly string[] }[] = [
  { key: "overview", label: "Dashboard" },
  { key: "create_batch", label: "Create Batch", permissions: ADMIN_SCOPE.academy },
  { key: "summary", label: "Summary", permissions: ADMIN_SCOPE.academy },
  { key: "tasks", label: "My Tasks & Queue", permissions: ADMIN_SCOPE.tasks },
  { key: "registrations", label: "Registration & Verification", permissions: ADMIN_SCOPE.registrations },
  { key: "guardians", label: "Guardian Links", permissions: ADMIN_SCOPE.guardians },
  { key: "membership", label: "Memberships & Digital IDs", permissions: ADMIN_SCOPE.membership },
  { key: "events", label: "Competitions, External QR & Results", permissions: ADMIN_SCOPE.competitions },
  { key: "safety_league", label: "League Teams & Seasons", permissions: ADMIN_SCOPE.league },
  { key: "finance", label: "Invoices, Payments & Refunds", permissions: ADMIN_SCOPE.finance },
  { key: "payment_review", label: "Membership Payment Review" },
  { key: "safeguarding", label: "Safety & Safeguarding", permissions: ADMIN_SCOPE.incidents },
  { key: "cms_prv_off", label: "Sponsorships, Reports & Privacy", permissions: ADMIN_SCOPE.business },
  { key: "support", label: "Support Ticket Queue", permissions: ADMIN_SCOPE.support },
  { key: "my_work", label: "My Work" },
  { key: "security", label: "Account Security & Sessions" },
];

function getAdminNavItems(user: AuthUser) {
  return TABS.filter((item) => item.key === "payment_review"
    ? hasMembershipPaymentReview(user)
    : !item.permissions || adminHas(user, item.permissions));
}

type DashboardData = {
  loading: boolean;
  taskCount: number | null;
  intake: number | null;
  waiting: number | null;
  nextEvent: CompetitionItem | null;
  eventsFailed: boolean;
  provisional: number | null;
  teams: number | null;
  invoices: number | null;
  refunds: number | null;
  reconcile: FinanceReconciliationData | null;
  incidents: number | null;
  payments: number | null;
  privacy: number | null;
  canReviewPrivacy: boolean;
};

function AdminMembershipDirectory({ records, loading, loadFailed, user, token, onRefresh }: {
  records: StudentMembershipDetail[];
  loading: boolean;
  loadFailed: boolean;
  user: AuthUser;
  token: string;
  onRefresh: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [decision, setDecision] = useState<{ kind: "activate" | "revoke"; member: StudentMembershipDetail } | null>(null);
  const [reason, setReason] = useState("");
  const [issue, setIssue] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const saving = useRef(false);
  const format = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const state = (m: StudentMembershipDetail) => m.status === "PENDING_PAYMENT" && m.activation_ready ? "READY" : m.status;
  const statusLabel = (m: StudentMembershipDetail) =>
    state(m) === "READY" ? "Ready to activate" :
      m.status === "PENDING_PAYMENT" ? (m.activation_ready === undefined ? "Payment status not confirmed" : "Awaiting payment verification") : format(m.status);
  const term = query.trim().toLowerCase();
  const visible = records.filter((m) =>
    (filter === "all" || (filter === "other" ? !["READY", "ACTIVE", "PENDING_PAYMENT"].includes(state(m)) : state(m) === filter)) &&
    (!term || [m.full_name, m.user_code, m.card_number, m.academy_name].some((value) => value?.toLowerCase().includes(term))));
  const canActivate = (m: StudentMembershipDetail) => adminHas(user, ["membership.manage"]) && state(m) === "READY" && Boolean(m.membership_id);
  const canRevoke = (m: StudentMembershipDetail) => adminHas(user, ["digital_id.manage"]) && m.status === "ACTIVE" && !m.revoked_at;
  function open(kind: "activate" | "revoke", member: StudentMembershipDetail) {
    setDecision({ kind, member });
    setIssue("");
    setReason("");
    setSaved("");
    dialog.current?.showModal();
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decision || loading || saving.current) return;
    const current = records.find((item) => item.user_code === decision.member.user_code);
    if (!current || (decision.kind === "activate" ? !canActivate(current) : !canRevoke(current))) {
      setIssue("This record has changed. Close this dialog and refresh before trying again.");
      return;
    }
    if (decision.kind === "revoke" && reason.trim().length < 3) {
      setIssue("Enter a reason of at least 3 characters.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setIssue("");
    try {
      if (decision.kind === "activate" && current.membership_id) {
        await membershipApi.activateMembership(token, current.membership_id);
      } else if (decision.kind === "revoke") {
        await membershipApi.revokeCredential(token, current.user_code, reason.trim());
      }
      setSaved(decision.kind === "activate" ? "Membership activated." : "Membership and digital ID revoked.");
      dialog.current?.close();
      heading.current?.focus({ preventScroll: true });
      await onRefresh();
    } catch (err) {
      setIssue(err instanceof Error ? err.message : "Could not save. Please try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <section className="admin-memberships" aria-labelledby="admin-membership-title">
    <header className="admin-memberships-head">
      <h3 id="admin-membership-title" tabIndex={-1} ref={heading}>Memberships &amp; Digital IDs</h3>
      <p>Find members, check activation status, and manage digital IDs.</p>
    </header>
    <div className="admin-memberships-handoff">
      <strong>Payment verification stays with Admin 4</strong>
      <p>Memberships normally activate automatically once full payment is verified. Refresh here to see the latest status.</p>
    </div>
    <div className="admin-memberships-filters">
      <label>Search members<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, user ID, card number, or academy" /></label>
      <label>Membership status<select value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="all">All statuses</option><option value="PENDING_PAYMENT">Awaiting payment verification</option>
        <option value="READY">Ready to activate</option><option value="ACTIVE">Active</option><option value="other">Other statuses</option>
      </select></label>
    </div>
    {saved && <p className="admin-memberships-message" role="status">{saved}</p>}
    {loading ? <p className="admin-memberships-message" role="status">Loading memberships...</p>
      : loadFailed ? <p className="admin-memberships-message" role="status">Memberships could not be loaded. Use Refresh Data to try again.</p>
      : <>
        <p className="admin-memberships-count" role="status">{visible.length} of {records.length} members</p>
        {visible.length ? <ul className="admin-memberships-list">{visible.map((m) => {
          const credentialRef = m.card_number && (m.issued_at || m.status === "ACTIVE" || m.revoked_at) ? m.card_number : null;
          return <li key={m.user_code} className="admin-membership-row">
            <div className="admin-membership-person">
              <strong>{m.full_name}</strong><small>{[m.member_type ? format(m.member_type) : null, m.user_code, m.academy_name].filter(Boolean).join(" / ")}</small>
            </div>
            <div className="admin-membership-state">
              <span className="admin-membership-status" data-state={state(m)}>{statusLabel(m)}</span>
              <small>{credentialRef ? "Digital ID: " + credentialRef : "Digital ID not issued"}
                {credentialRef && m.valid_until && m.status === "ACTIVE" && <> <span className="admin-membership-validity">Valid until <time dateTime={m.valid_until}>{m.valid_until.slice(0, 10)}</time></span></>}
              </small>
            </div>
            {(canActivate(m) || canRevoke(m)) && <div className="admin-membership-actions">
              {canActivate(m) && <button type="button" disabled={busy} onClick={() => open("activate", m)}>Activate membership</button>}
              {canRevoke(m) && <button type="button" className="admin-membership-revoke" disabled={busy} onClick={() => open("revoke", m)}>Revoke digital ID</button>}
            </div>}
          </li>;
        })}</ul> : <div className="admin-memberships-message">
          <p>{records.length ? "No members match these filters." : "No membership records yet."}</p>
          {records.length > 0 && <button type="button" onClick={() => {setQuery(""); setFilter("all");}}>Clear filters</button>}
        </div>}
      </>}
    <dialog ref={dialog} aria-labelledby="admin-membership-dialog-title"
      onCancel={(event) => { if (saving.current) event.preventDefault(); }}
      onClose={() => {setDecision(null); setIssue("");}}>
      <form onSubmit={submit}>
        <h4 id="admin-membership-dialog-title">{decision?.kind === "revoke" ? "Revoke digital ID?" : "Activate membership?"}</h4>
        {decision && <p><strong>{decision.member.full_name}</strong> ({decision.member.user_code})</p>}
        {decision?.kind === "revoke"
          ? <><p>This revokes both the member's digital ID and membership.</p>
              <label>Reason for revocation<textarea required minLength={3} maxLength={240} rows={3} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} /></label></>
          : <p>This activates the membership and issues its digital ID. Full payment must already be verified.</p>}
        {issue && <p className="admin-memberships-error" role="alert">{issue}</p>}
        <div className="admin-membership-actions">
          <button type="button" className="admin-membership-revoke" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={busy || loading || !decision}
            className={decision?.kind === "revoke" ? "admin-membership-danger" : undefined}>
            {busy ? "Saving..." : decision?.kind === "revoke" ? "Confirm revocation" : "Confirm activation"}
          </button>
        </div>
      </form>
    </dialog>
  </section>;
}

function FinanceWorkspace({ user, token, invoices, refunds, reconcile, loading, failures, onRefresh }: {
  user: AuthUser;
  token: string;
  invoices: InvoiceItem[];
  refunds: RefundItem[];
  reconcile: FinanceReconciliationData | null;
  loading: boolean;
  failures: { invoices: boolean; refunds: boolean };
  onRefresh: () => Promise<void>;
}) {
  const [view, setView] = useState<"invoices" | "refunds" | "ledger">("invoices");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [draft, setDraft] = useState({ person_email: "", user_code: "", description: "", amount: "" });
  const [decision, setDecision] = useState<{ kind: "paid" | "approve" | "settle"; id: string; label: string; amount: string; version?: number } | null>(null);
  const [reference, setReference] = useState("");
  const [issue, setIssue] = useState("");
  const [dialogIssue, setDialogIssue] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const createPanel = useRef<HTMLDetailsElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const canManage = adminHas(user, ["finance.routine"]);
  function money(minor: number, currency = "INR") {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: /^[A-Z]{3}$/.test(currency) ? currency : "INR" }).format(minor / 100);
  }
  const textStatus = (status: string) => (({ PENDING: "Unpaid", REQUESTED: "Awaiting approval", APPROVED: "Approved", SUCCEEDED: "Settled" } as Record<string, string>)[status] ??
    status.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()));
  const search = query.trim().toLowerCase();
  const matching = invoices.filter((i) => (filter === "all" || i.status === filter) &&
    [i.invoice_number, i.description, i.person_email, i.user_code].some((value) => value?.toLowerCase().includes(search)));
  const invoiceNumber = (id: string) => invoices.find((item) => item.invoice_id === id)?.invoice_number;
  function open(next: NonNullable<typeof decision>) {
    setDecision(next);
    setReference("");
    setDialogIssue("");
    setSaved("");
    dialog.current?.showModal();
  }
  async function run(action: () => Promise<void>, onError: (message: string) => void) {
    if (!canManage || loading || lock.current) return;
    lock.current = true;
    setBusy(true);
    onError("");
    setSaved("");
    try {
      await action();
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "The change could not be saved.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  function issueInvoice(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = draft.amount.trim();
    const [rupees, paise = ""] = raw.split(".");
    const minor = Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
    const description = draft.description.trim();
    if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(raw) || minor < 100 || minor > 100_000_000 || description.length < 3) {
      setIssue("Enter an amount from 1 to 10,00,000 rupees with up to two decimal places, and a description of at least 3 characters.");
      return;
    }
    void run(async () => {
      const invoice = await adminOpsApi.createInvoice(token, {
        person_email: draft.person_email.trim(), user_code: draft.user_code.trim() || undefined, description, amount_minor: minor,
      });
      setDraft({ person_email: "", user_code: "", description: "", amount: "" });
      if (createPanel.current) createPanel.current.open = false;
      heading.current?.focus({ preventScroll: true });
      setSaved("Invoice " + invoice.invoice_number + " issued.");
    }, setIssue);
  }
  function applyDecision(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!decision) return;
    const actualRef = reference.trim();
    if (decision.kind !== "approve" && actualRef.length < 3) {
      setDialogIssue("Enter the original reference (at least 3 characters).");
      return;
    }
    const current = decision.kind === "paid" ? invoices.find((i) => i.invoice_id === decision.id && i.status === "PENDING")
      : refunds.find((r) => r.refund_id === decision.id && r.version === decision.version && r.status === (decision.kind === "approve" ? "REQUESTED" : "APPROVED"));
    if (!current) {
      setDialogIssue("This record has changed. Close this dialog and refresh before continuing.");
      return;
    }
    void run(async () => {
      if (decision.kind === "paid") await adminOpsApi.markInvoicePaid(token, decision.id, actualRef);
      else if (decision.version !== undefined) {
        if (decision.kind === "approve") await bilFinSpnApi.decideRefund(token, decision.id, { decision: "APPROVED", expected_version: decision.version });
        else await bilFinSpnApi.executeRefund(token, decision.id, { expected_version: decision.version, settlement_ref: actualRef });
      }
      setSaved(decision.kind === "paid" ? "Payment recorded." : decision.kind === "approve" ? "Refund approved." : "Refund settlement recorded.");
      dialog.current?.close();
      heading.current?.focus({ preventScroll: true });
    }, setDialogIssue);
  }

  const tabs = [{ key: "invoices", label: "Invoices" }, { key: "refunds", label: "Refunds" }, { key: "ledger", label: "Reconciliation" }] as const;
  const waiting = (failed: boolean, empty: string) => <p className="admin-finance-empty" role="status">{loading ? "Loading..." : failed ? "Could not load. Use Refresh Data to try again." : empty}</p>;
  return <section className="admin-finance" aria-labelledby="admin-finance-title">
    <header><h3 id="admin-finance-title" tabIndex={-1} ref={heading}>Finance &amp; accounting</h3><p>Track invoices, record payments already received, and reconcile the ledger.</p></header>
    <nav aria-label="Finance views">{tabs.map((tab) => <button key={tab.key} type="button" aria-pressed={view === tab.key} aria-controls="admin-finance-view" onClick={() => {
      setView(tab.key); setSaved(""); setIssue("");
    }}>{tab.label}</button>)}</nav>
    {saved && <p className="admin-finance-feedback" role="status">{saved}</p>}
    <section className="admin-finance-view" id="admin-finance-view" aria-labelledby="admin-finance-view-title">
      {view === "invoices" && <>
        <div className="admin-finance-section-title"><h4 id="admin-finance-view-title">Invoice register</h4>
          {!loading && !failures.invoices && <span>{invoices.filter((i) => i.status === "PENDING").length} unpaid</span>}
        </div>
        {canManage && <details ref={createPanel} className="admin-finance-compose">
          <summary>New invoice</summary>
          <form onSubmit={issueInvoice}>
            <label>Member email<input type="email" required maxLength={255} value={draft.person_email} onChange={(e) => setDraft({ ...draft, person_email: e.target.value })} /></label>
            <label>User ID (optional)<input maxLength={32} value={draft.user_code} onChange={(e) => setDraft({ ...draft, user_code: e.target.value })} /></label>
            <label>Description<input required minLength={3} maxLength={240} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
            <label>Amount in rupees (INR)<input inputMode="decimal" required placeholder="e.g. 2500.00" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} /></label>
            {issue && <p className="admin-finance-error" role="alert">{issue}</p>}
            <footer><button type="submit" disabled={busy || loading}>{busy ? "Saving..." : "Issue invoice"}</button></footer>
          </form>
        </details>}
        <div className="admin-finance-filters">
          <label>Find invoices<input type="search" placeholder="Invoice number, member, or description" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <label>Invoice status<select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All statuses</option><option value="PENDING">Unpaid</option><option value="PAID">Paid</option><option value="CANCELLED">Cancelled</option>
          </select></label>
        </div>
        {loading || failures.invoices || !matching.length ? waiting(failures.invoices, invoices.length ? "No invoices match these filters." : "No invoices recorded yet.") :
          <ul className="admin-finance-rows" aria-label="Invoices">{matching.map((i) => <li key={i.invoice_id}>
            <div><strong>{i.description}</strong><small>{i.invoice_number} / {i.person_email}</small></div>
            <div className="admin-finance-amount"><strong>{money(i.amount_minor, i.currency)}</strong><span data-status={i.status}>{textStatus(i.status)}</span></div>
            <div className="admin-finance-row-actions">{canManage && i.status === "PENDING" && <button type="button" disabled={busy}
              onClick={() => open({kind:"paid", id:i.invoice_id, label:i.invoice_number, amount:money(i.amount_minor, i.currency)})}>Record payment</button>}</div>
          </li>)}</ul>}
      </>}
      {view === "refunds" && <>
        <div className="admin-finance-section-title"><h4 id="admin-finance-view-title">Refund requests</h4>
          {!loading && !failures.refunds && <span>{refunds.filter((r) => r.status === "REQUESTED").length} awaiting approval</span>}
        </div>
        {loading || failures.refunds || !refunds.length ? waiting(failures.refunds, "No refunds requested yet.") :
          <ul className="admin-finance-rows" aria-label="Refund requests">{refunds.map((r) => <li key={r.refund_id}>
            <div><strong>{r.requested_by_user_code}</strong><small>{[invoiceNumber(r.invoice_id), r.reason].filter(Boolean).join(" / ")}</small></div>
            <div className="admin-finance-amount"><strong>{money(r.amount_minor)}</strong><span data-status={r.status}>{textStatus(r.status)}</span></div>
            <div className="admin-finance-row-actions">{canManage && (r.status === "REQUESTED" || r.status === "APPROVED") && <button type="button" disabled={busy}
              onClick={() => open({kind:r.status === "REQUESTED" ? "approve" : "settle", id:r.refund_id, version:r.version, label:invoiceNumber(r.invoice_id) || r.requested_by_user_code, amount:money(r.amount_minor)})}>
              {r.status === "REQUESTED" ? "Review approval" : "Record settlement"}</button>}</div>
          </li>)}</ul>}
      </>}
      {view === "ledger" && <>
        <h4 id="admin-finance-view-title">Ledger reconciliation</h4>
        {loading || !reconcile ? waiting(reconcile === null, "No ledger totals available.") :
          <div className="admin-finance-ledger"><div><span>Double-entry ledger</span><strong>{reconcile.ledger_balanced ? "Balanced" : "Needs reconciliation"}</strong></div>
            <dl>{[["Debits", reconcile.ledger_debits_minor], ["Credits", reconcile.ledger_credits_minor], ["Net cash", reconcile.net_cash_minor]].
              map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}</dl>
          </div>}
      </>}
    </section>
    <dialog ref={dialog} aria-labelledby="admin-finance-dialog-title" onCancel={(event) => {if(lock.current) event.preventDefault();}}
      onClose={() => { setDecision(null); setDialogIssue(""); }}>
      <form onSubmit={applyDecision}>
        <h4 id="admin-finance-dialog-title">{decision?.kind === "paid" ? "Record payment received" : decision?.kind === "approve" ? "Approve refund request?" : "Record refund settlement"}</h4>
        {decision && <p><strong>{decision.label}</strong> / {decision.amount}</p>}
        {decision?.kind === "paid" && <p>Use the reference from a payment already received. Recording it can activate a linked membership. Submitted membership payment proofs remain in Admin 4's review queue.</p>}
        {decision?.kind === "approve" && <p>This approves the request. It does not settle the refund.</p>}
        {decision?.kind === "settle" && <p>Enter the reference for a refund already sent. This records settlement in the ledger; it does not transfer money.</p>}
        {decision && decision.kind !== "approve" && <label>{decision.kind === "paid" ? "Payment reference" : "Settlement reference"}<input required minLength={3} maxLength={120} value={reference} disabled={busy} onChange={(e) => setReference(e.target.value)} /></label>}
        {dialogIssue && <p className="admin-finance-error" role="alert">{dialogIssue}</p>}
        <footer>
          <button type="button" className="admin-finance-secondary" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={busy || loading || !decision}>{busy ? "Saving..." : decision?.kind === "approve" ? "Confirm approval" : decision?.kind === "settle" ? "Save settlement" : "Save payment"}</button>
        </footer>
      </form>
    </dialog>
  </section>;
}

type BusinessView = "sponsors" | "announcements" | "privacy" | "files";
type BusinessDecision =
  | { kind: "publish"; label: string }
  | { kind: "privacy"; id: string; label: string }
  | { kind: "sync"; id: string; label: string; resolution: "ACCEPT_OFFLINE" | "KEEP_SERVER" };

function AdminBusinessWorkspace({ user, token, view, onView, loading, sponsors, contracts, privacy, conflicts, files, failures, onRefresh }: {
  user: AuthUser;
  token: string;
  view: BusinessView;
  onView: (view: BusinessView) => void;
  loading: boolean;
  sponsors: SponsorItem[];
  contracts: SponsorContractItem[];
  privacy: PrivacyRequestItem[];
  conflicts: SyncConflictItem[];
  files: StoredFileItem[];
  failures: { sponsors: boolean; contracts: boolean; privacy: boolean; conflicts: boolean; files: boolean };
  onRefresh: () => Promise<void>;
}) {
  const canSponsor = adminHas(user, ["sponsors.manage", "sponsors.proposals.manage"]);
  const canPublish = adminHas(user, ["announcements.manage"]);
  const canReview = adminHas(user, ["privacy.requests.review"]);
  const tabs = [
    { key: "sponsors", label: "Sponsorships", allowed: canSponsor },
    { key: "announcements", label: "Announcements", allowed: canPublish },
    { key: "privacy", label: "Privacy requests", allowed: canReview },
    { key: "files", label: "Files & sync", allowed: adminHas(user, ADMIN_SCOPE.business) },
  ] as const;
  const available = tabs.filter(({ allowed }) => allowed);
  const active = available.some(({ key }) => key === view) ? view : available[0]?.key;
  type Announcement = Parameters<typeof comPrvOffApi.createAnnouncement>[1];
  const blank: Announcement = { slug: "", title: "", summary: "", body: "", category: "NEWS" };
  const [form, setForm] = useState<Announcement>(blank);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [decision, setDecision] = useState<BusinessDecision | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [issue, setIssue] = useState("");
  const [dialogIssue, setDialogIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pretty = (value: string | null | undefined) => value ? value.toLowerCase().replace(/_/g, " ").replace(/^./, c => c.toUpperCase()) : "Not specified";
  const badge = (state: string) => <span className="admin-business-badge">{pretty(state)}</span>;
  const empty = (failed: boolean, text: string) => <p className="admin-business-empty" role="status">
    {loading ? "Loading..." : failed ? "Could not load this list. Use Refresh Data to try again." : text}</p>;
  const open = (next: BusinessDecision) => {
    setDecision(next);
    setDialogIssue("");
    setMessage("");
    setIssue("");
    setNote("");
    dialog.current?.showModal();
  };
  function reviewAnnouncement(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canPublish || lock.current) return;
    if (form.title.trim().length < 3 || form.summary.trim().length < 5 || form.body.trim().length < 5 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim()) || form.slug.trim().length < 3) {
      setIssue("Enter a valid URL slug, title, summary, and body before reviewing.");
      return;
    }
    open({ kind: "publish", label: form.title.trim() });
  }
  async function confirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!decision || lock.current || loading || (decision.kind === "publish" && !canPublish) || (decision.kind === "privacy" && !canReview)) return;
    const trimmed = note.trim();
    if (decision.kind !== "publish" && trimmed.length < 3) {
      setDialogIssue("Enter a note of at least 3 characters.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setDialogIssue("");
    let existingDraft = draftId;
    try {
      if (decision.kind === "publish") {
        if (!existingDraft) {
          const created = await comPrvOffApi.createAnnouncement(token, { ...form, slug: form.slug.trim(), title: form.title.trim(), summary: form.summary.trim(), body: form.body.trim() });
          existingDraft = created.announcement_id;
          setDraftId(existingDraft);
        }
        await comPrvOffApi.publishAnnouncement(token, existingDraft);
        setForm(blank);
        setDraftId(null);
        setMessage("Announcement published to the public website.");
      } else if (decision.kind === "privacy") {
        if (!privacy.some((p) => p.request_id === decision.id && p.status === "SUBMITTED")) throw new Error("This request has changed. Refresh the queue and review it again.");
        await comPrvOffApi.decidePrivacyRequest(token, decision.id, { decision: "COMPLETED", decision_note: trimmed });
        setMessage("Privacy request marked complete.");
      } else {
        if (!conflicts.some((c) => c.operation_id === decision.id)) throw new Error("This conflict is no longer in the queue.");
        await comPrvOffApi.resolveSyncConflict(token, decision.id, { resolution: decision.resolution, note: trimmed });
        setMessage("Sync conflict resolved.");
      }
      dialog.current?.close();
      (active === "privacy" ? document.getElementById("admin-privacy-queue-heading") : heading.current)?.focus({ preventScroll: true });
      await onRefresh();
    } catch (error) {
      const detail = error instanceof Error ? error.message : "The action could not be completed.";
      setDialogIssue(decision.kind === "publish" && existingDraft ? "Draft saved, but publishing could not be confirmed. Retry to publish the same draft. " + detail : detail);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function download(f: StoredFileItem) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setIssue("");
    try {
      const apiUrl = new URL(getApiBaseUrl(), window.location.origin);
      const url = new URL(f.download_url, apiUrl);
      if (url.origin !== apiUrl.origin) throw new Error("The download link is not on the expected server.");
      const response = await fetch(url, { headers: { Authorization: "Bearer " + token }, redirect: "error" });
      if (!response.ok) throw new Error("Unable to download this file.");
      const objectUrl = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = f.original_filename || "member-file";
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      setIssue(error instanceof Error ? error.message : "Download failed.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return <section className="admin-business" aria-labelledby="admin-business-title">
    <header><h3 id="admin-business-title" tabIndex={-1} ref={heading}>Business &amp; compliance</h3>
      <p>Manage sponsor records, public announcements, privacy requests, and member files.</p>
    </header>
    <nav aria-label="Business and compliance views">
      {available.map(({key,label}) => <button key={key} type="button" disabled={busy} aria-pressed={active === key} aria-controls="admin-business-panel"
        onClick={() => { onView(key); setMessage(""); setIssue(""); }}>{label}</button>)}
    </nav>
    {message && <p className="admin-business-empty" role="status">{message}</p>}
    {issue && <p className="admin-business-error" role="alert">{issue}</p>}
    <section id="admin-business-panel" className="admin-business-panel" aria-label={available.find(({ key }) => key === active)?.label || "Business workspace"}>
      {active === "sponsors" && <div className="admin-business-split">
        <section aria-labelledby="admin-sponsor-leads"><h4 id="admin-sponsor-leads">Sponsor leads</h4>
          {loading || failures.sponsors || !sponsors.length ? empty(failures.sponsors, "No sponsor leads yet.") :
            <ul>{sponsors.map((item) => <li key={item.sponsor_id}><span><strong>{item.organization_name}</strong><small>{item.industry}</small></span>{badge(item.status)}</li>)}</ul>}
        </section>
        <section aria-labelledby="admin-sponsor-contracts"><h4 id="admin-sponsor-contracts">Contracts</h4>
          {loading || failures.contracts || !contracts.length ? empty(failures.contracts, "No sponsorship contracts yet.") :
            <ul>{contracts.map((item) => <li key={item.contract_id}>
              <span><strong>{item.sponsor_name || item.contract_code}</strong><small>{item.contract_code} / {item.industry} / {item.exclusive ? "Exclusive" : "Non-exclusive"}</small></span>{badge(item.status)}</li>)}</ul>}
        </section>
      </div>}
      {active === "announcements" && <>
        <h4>Public announcement</h4><p>Review what visitors will see before publishing. Do not include private member information.</p>
        {draftId && <p className="admin-business-empty" role="status">This draft was saved. Retry publishing it without creating a duplicate.</p>}
        <form className="admin-business-editor" onSubmit={reviewAnnouncement}>
          <fieldset disabled={busy || Boolean(draftId)}>
            <label>Title<input required minLength={3} maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label>URL slug<input required minLength={3} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="e.g. pune-trials-26" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label>
            <label className="admin-business-wide">Summary<textarea required minLength={5} maxLength={400} rows={2} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></label>
            <label className="admin-business-wide">Announcement body<textarea required minLength={5} maxLength={5000} rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
          </fieldset>
          <button type="submit" disabled={busy || loading}>{draftId ? "Review saved draft" : "Review announcement"}</button>
        </form>
      </>}
      {active === "privacy" && <>
        <h4 id="admin-privacy-queue-heading" tabIndex={-1}>Privacy requests</h4>
        <p>Open a request to review its confidential details.</p>
        {loading || failures.privacy || !privacy.length ? empty(failures.privacy, "No privacy requests submitted yet.") :
          <ul className="admin-business-privacy">{privacy.map((request) => <li key={request.request_id}>
            <div className="admin-business-privacy-top"><strong>{pretty(request.request_type)}</strong>{badge(request.status)}</div>
            <details><summary>Show confidential details</summary><p>Member ID: {request.user_code}</p><p>{request.details}</p></details>
            {request.status === "SUBMITTED" && <button type="button" disabled={busy} onClick={() => open({kind:"privacy", id:request.request_id, label:pretty(request.request_type)})}>Review completion</button>}
          </li>)}</ul>}
      </>}
      {active === "files" && <div className="admin-business-split">
        <section aria-labelledby="admin-business-files"><h4 id="admin-business-files">Evidence &amp; member files</h4>
          {loading || failures.files || !files.length ? empty(failures.files, "No files available here yet.") : <ul>{files.map((f) => <li key={f.file_id}>
            <span><strong>{f.original_filename}</strong><small>{pretty(f.category)} / {pretty(f.status)} / {pretty(f.visibility)} / {new Intl.NumberFormat("en-IN").format(f.size_bytes)} bytes</small></span>
            <button type="button" disabled={busy} onClick={() => void download(f)}>Download file</button>
          </li>)}</ul>}
        </section>
        <section aria-labelledby="admin-business-sync"><h4 id="admin-business-sync">Offline sync conflicts</h4>
          {loading || failures.conflicts || !conflicts.length ? empty(failures.conflicts, "No sync conflicts to review.") : <ul>{conflicts.map((conflict) => <li key={conflict.operation_id}>
            <span><strong>{pretty(conflict.entity_type)}</strong><small>{conflict.conflict_reason || "Offline changes conflict with the server record."}</small></span>
            <div className="admin-business-actions">
              <button type="button" disabled={busy} onClick={() => open({kind:"sync", id:conflict.operation_id, label:pretty(conflict.entity_type), resolution:"ACCEPT_OFFLINE"})}>Use offline changes</button>
              <button type="button" className="admin-business-secondary" disabled={busy} onClick={() => open({kind:"sync", id:conflict.operation_id, label:pretty(conflict.entity_type), resolution:"KEEP_SERVER"})}>Keep server record</button>
            </div>
          </li>)}</ul>}
        </section>
      </div>}
    </section>
    <dialog ref={dialog} aria-labelledby="admin-business-dialog-title" onCancel={(e) => { if (lock.current) e.preventDefault(); }}
      onClose={() => {setDecision(null);setDialogIssue("");}}>
      <form onSubmit={confirm}>
        <h4 id="admin-business-dialog-title">{decision?.kind === "publish" ? "Publish this announcement?" : decision?.kind === "privacy" ? "Mark this privacy request complete?" : decision?.kind === "sync" && decision.resolution === "ACCEPT_OFFLINE" ? "Use the offline changes?" : "Keep the server record?"}</h4>
        {decision && <strong>{decision.label}</strong>}
        {decision?.kind === "publish" ? <div className="admin-business-preview">
          <p>This announcement will appear on the public website.</p><p><strong>{form.summary}</strong></p><p>{form.body}</p>
        </div> : decision && <label>{decision.kind === "privacy" ? "Completion note" : "Resolution note"}
          <textarea required minLength={3} maxLength={decision.kind === "privacy" ? 500 : 300} rows={3} disabled={busy} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>}
        {dialogIssue && <p className="admin-business-error" role="alert">{dialogIssue}</p>}
        <div className="admin-business-actions">
          <button type="button" className="admin-business-secondary" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={busy || loading || !decision}>{busy ? "Saving..." : decision?.kind === "publish" ? "Publish announcement" : "Confirm"}</button>
        </div>
      </form>
    </dialog>
  </section>;
}

function AdminSupportQueue({ token, refreshSignal }: { token: string; refreshSignal: number }) {
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [view, setView] = useState<"open" | "in_progress" | "history">("open");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [issue, setIssue] = useState("");
  const [note, setNote] = useState("");
  const [decision, setDecision] = useState<{ ticket: SupportTicketItem; next: "IN_PROGRESS" | "RESOLVED" } | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void supportApi.listTickets(token)
      .then(rows => { if (active) setTickets(rows); })
      .catch(() => { if (active) setLoadFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, refreshSignal, reload]);

  const pretty = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^./, char => char.toUpperCase());
  const history = (ticket: SupportTicketItem) => ticket.status === "RESOLVED" || ticket.status === "CLOSED";
  const groups = {
    open: tickets.filter((t) => !history(t) && t.status !== "IN_PROGRESS"),
    in_progress: tickets.filter((t) => t.status === "IN_PROGRESS"),
    history: tickets.filter(history),
  };
  const tabs = [{ key: "open", label: "Open" }, { key: "in_progress", label: "In progress" }, { key: "history", label: "Resolved & closed" }] as const;
  const priority: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
  const term = query.trim().toLowerCase();
  const rows = groups[view].filter((t) => !term || [t.subject, t.category, t.user_code].some((value) => value?.toLowerCase().includes(term)))
    .sort((a, b) => (view === "history" ? 0 : (priority[b.priority] ?? 0) - (priority[a.priority] ?? 0)) ||
      (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at));

  function open(ticket: SupportTicketItem, next: "IN_PROGRESS" | "RESOLVED") {
    setDecision({ticket,next});
    setNote("");
    setNotice("");
    setIssue("");
    dialog.current?.showModal();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decision || lock.current || loading || loadFailed) return;
    const text = note.trim();
    if (text.length < 3) {
      setIssue("Enter a note of at least 3 characters.");
      return;
    }
    const current = tickets.find((ticket) => ticket.ticket_id === decision.ticket.ticket_id);
    if (!current || history(current) || current.status !== decision.ticket.status || current.updated_at !== decision.ticket.updated_at) {
      setIssue("This ticket has changed. Close this dialog and review its current status.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setIssue("");
    try {
      await supportApi.decideTicket(token, current.ticket_id, { status: decision.next, resolution_note: text });
      setNotice(decision.next === "RESOLVED" ? "Ticket marked resolved." : "Ticket moved to In progress.");
      dialog.current?.close();
      heading.current?.focus({preventScroll:true});
      setReload(value => value + 1);
    } catch (error) {
      setIssue(error instanceof Error ? error.message : "Could not update the ticket.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <section className="admin-support-queue" aria-labelledby="admin-support-title">
    <header>
      <h3 id="admin-support-title" tabIndex={-1} ref={heading}>Support ticket queue</h3>
      <p>Review member requests, with higher-priority tickets first.</p>
    </header>
    {notice && <p className="admin-support-state" role="status">{notice}</p>}
    {loading ? <p className="admin-support-state" role="status">Loading tickets...</p> :
      loadFailed ? <div className="admin-support-state" role="status"><strong>Couldn&apos;t load support tickets</strong>
        <p>The queue status is unknown. Use Refresh Data to try again.</p></div> :
      !tickets.length ? <div className="admin-support-state" role="status"><strong>No support tickets yet</strong>
        <p>New tickets submitted through Help &amp; Support will appear here.</p></div> : <>
      <nav aria-label="Ticket views">
        {tabs.map(({key,label}) => <button key={key} type="button" aria-pressed={view === key} aria-controls="admin-support-results"
          onClick={() => {setView(key);setNotice("");}}>{label}<span>{groups[key].length}</span></button>)}
      </nav>
      <label className="admin-support-filter">Find tickets
        <input type="search" placeholder="Subject, category, or member ID" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <section id="admin-support-results" aria-label="Support tickets">
        {!rows.length ? <p className="admin-support-state" role="status">{term ? "No tickets match your search." : "No tickets in this view."}</p> : <ul>
          {rows.map((ticket) => {
            const date = new Date(ticket.created_at);
            return <li key={ticket.ticket_id}>
              <div className="admin-support-summary">
                <div><strong>{ticket.subject}</strong><small>{pretty(ticket.category)}{Number.isFinite(date.getTime()) ? " / " + new Intl.DateTimeFormat("en-IN", {dateStyle:"medium",timeZone:"Asia/Kolkata"}).format(date) : ""}</small></div>
                <div className="admin-support-badges"><span data-priority={ticket.priority}>{pretty(ticket.priority)} priority</span><span>{pretty(ticket.status)}</span></div>
              </div>
              <details><summary>Ticket details</summary>
                <div className="admin-support-details">
                  <p><strong>Requester:</strong> {[ticket.requester_name, ticket.user_code, ticket.requester_email].filter(Boolean).join(" / ")}</p>
                  <p>{ticket.description || "No description provided."}</p>
                  {ticket.resolution_note && <p><strong>Last update:</strong> {ticket.resolution_note}</p>}
                </div>
                {!history(ticket) && <div className="admin-support-actions">
                  {ticket.status !== "IN_PROGRESS" && <button type="button" className="admin-support-secondary" disabled={busy}
                    onClick={() => open(ticket,"IN_PROGRESS")}>Start work</button>}
                  <button type="button" disabled={busy} onClick={() => open(ticket,"RESOLVED")}>Resolve ticket</button>
                </div>}
              </details>
            </li>;
          })}
        </ul>}
      </section>
    </>}
    <dialog ref={dialog} aria-labelledby="admin-support-dialog-title" onCancel={(event) => { if (lock.current) event.preventDefault(); }}
      onClose={() => {setDecision(null);setIssue("");}}>
      <form onSubmit={submit}>
        <h4 id="admin-support-dialog-title">{decision?.next === "IN_PROGRESS" ? "Mark ticket in progress?" : "Resolve this ticket?"}</h4>
        {decision && <p><strong>{decision.ticket.subject}</strong></p>}
        <label>{decision?.next === "IN_PROGRESS" ? "Progress note" : "Resolution note"}
          <textarea required minLength={3} maxLength={2000} rows={4} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
        </label>
        <small>This note is visible to the requester. Leave out internal or confidential information.</small>
        {issue && <p className="admin-support-error" role="alert">{issue}</p>}
        <div className="admin-support-actions">
          <button type="button" className="admin-support-secondary" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={busy || loading || loadFailed || !decision}>{busy ? "Saving..." : "Confirm update"}</button>
        </div>
      </form>
    </dialog>
  </section>;
}

function AdminRoleDashboard({ enabledTabs, data, onOpen }: {
  enabledTabs: ReturnType<typeof getAdminNavItems>;
  data: DashboardData;
  onOpen: (key: TabKey, intent?: "awaiting-batch" | "privacy-queue") => void;
}) {
  const has = (key: TabKey) => enabledTabs.some((item) => item.key === key);
  const count = (value: number | null) => data.loading ? "Loading" : value === null ? "Unavailable" : value.toLocaleString("en-IN");
  const money = (minor: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(minor / 100);
  const date = data.nextEvent ? new Date(data.nextEvent.starts_at) : null;
  const eventDate = date && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en-IN", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
  }).format(date) : null;
  const arrow = <span className="admin-dash-arrow" aria-hidden="true">→</span>;
  const action = (key: TabKey, label: string) => has(key) && <button className="admin-dash-action" type="button" onClick={() => onOpen(key)}>{label}{arrow}</button>;
  const row = (key: TabKey, title: string, detail: string, value?: number | null, clickable = true) => {
    if (!has(key)) return null;
    const content = <>
      <span><strong>{title}</strong><small>{detail}</small></span>
      <span className="admin-dash-row-end">{value !== undefined && <span className="admin-dash-chip">{count(value)}</span>}{clickable && arrow}</span>
    </>;
    return <li>{clickable ? <button className="admin-dash-row" type="button" onClick={() => onOpen(key)}>{content}</button>
      : <div className="admin-dash-row">{content}</div>}</li>;
  };
  const head = (id: string, label: string, title: string, description: string) =>
    <header className="admin-dash-heading"><span>{label}</span><h3 id={id}>{title}</h3><p>{description}</p></header>;

  const academy = (["create_batch", "registrations", "guardians", "membership"] as const).some(has);
  const academyWork: { key: TabKey; title: string; value: number | null; pending: (n: number) => string; empty: string; action: string; intent?: "awaiting-batch" }[] = [];
  if (has("tasks") && has("create_batch")) academyWork.push({
    key: "tasks", title: "Batch assignments", value: data.waiting, intent: "awaiting-batch",
    pending: (n) => count(n) + (n === 1 ? " student needs a batch" : " students need a batch"),
    empty: "No students awaiting a batch", action: "Assign students",
  });
  if (has("registrations")) academyWork.push({
    key: "registrations", title: "Registration review", value: data.intake,
    pending: (n) => count(n) + (n === 1 ? " application awaiting verification" : " applications awaiting verification"),
    empty: "No applications awaiting verification", action: "Review",
  });
  academyWork.sort((a, b) => {
    const rank = (value: number | null) => value === null ? 1 : value > 0 ? 2 : 0;
    return rank(b.value) - rank(a.value);
  });
  const competition = has("events") || has("safety_league");
  const finance = has("finance");
  const operations = (["safeguarding", "payment_review", "cms_prv_off", "support"] as const).some(has);
  const caseQueues: { key: TabKey; title: string; detail: string; value: number | null; intent?: "privacy-queue" }[] = [];
  if (has("safeguarding")) caseQueues.push({ key: "safeguarding", title: "Safety & safeguarding", detail: "Review reports awaiting your decision", value: data.incidents });
  if (has("payment_review")) caseQueues.push({ key: "payment_review", title: "Membership payment review", detail: "Check submitted membership payment proof", value: data.payments });
  if (has("cms_prv_off") && data.canReviewPrivacy) caseQueues.push({ key: "cms_prv_off", title: "Privacy requests", detail: "Review requests awaiting a decision", value: data.privacy, intent: "privacy-queue" });
  const pendingQueues = caseQueues.filter(({ value }) => value !== null && value > 0);
  const clearQueues = caseQueues.filter(({ value }) => value === 0);
  const unknownQueues = caseQueues.filter(({ value }) => value === null);


  return (
    <section className="admin-role-home" aria-label="Admin dashboard" aria-busy={data.loading}>
      {academy && <section className="admin-dash-module admin-dash-academy" aria-labelledby="admin-dash-academy">
        <header className="academy-home-heading">
          <h3 id="admin-dash-academy">Academy &amp; membership</h3>
          <p>Review registrations, assign students to batches, and manage memberships.</p>
        </header>
        <div className="academy-home-layout">
          {academyWork.length > 0 && <section className="academy-home-priorities" aria-labelledby="academy-work-title">
            <h4 id="academy-work-title">Work queue</h4>
            <ul>
              {academyWork.map((item) => {
                const pending = !data.loading && item.value !== null && item.value > 0;
                const badge = data.loading ? "Loading" : item.value === null ? "Unavailable" : pending ? count(item.value) : "Clear";
                return <li key={item.key}>
                  <button type="button" className="academy-work-item" data-pending={pending}
                    onClick={() => onOpen(item.key, item.intent)}>
                    <span className="academy-work-badge" aria-hidden={pending ? true : undefined}>{badge}</span>
                    <span className="academy-work-copy"><strong>{item.title}</strong>
                      <small>{data.loading ? "Checking for updates" : item.value === null ? "Use Refresh Data to try again" : pending ? item.pending(item.value) : item.empty}</small>
                    </span>
                    <span className="academy-work-action">{pending ? item.action : "View"}{arrow}</span>
                  </button>
                </li>;
              })}
            </ul>
          </section>}
          {(["create_batch", "guardians", "membership"] as const).some(has) && <section className="academy-home-tools" aria-labelledby="academy-tools-title">
            <h4 id="academy-tools-title">Manage academy</h4>
            <ul className="admin-dash-list admin-dash-tools">
              {row("create_batch", "Training batches", "Create batches and review schedules")}
              {row("guardians", "Guardian links", "Review and verify linked accounts")}
              {row("membership", "Memberships & digital IDs", "Manage activation and ID records")}
            </ul>
          </section>}
        </div>
      </section>}

      {competition && <section className="admin-dash-module admin-dash-competition" aria-labelledby="admin-dash-competition">
        {head("admin-dash-competition", "Competition & league", "Race operations", "Prepare upcoming competitions, verify results, and manage league rosters.")}
        {has("events") && <div className="admin-dash-fixture">
          <div><span className="admin-dash-eyebrow">Next published competition</span>
            <h4>{data.loading ? "Checking the schedule…" : data.eventsFailed ? "Schedule unavailable" : data.nextEvent?.title ?? "No upcoming competition"}</h4>
            {!data.loading && (data.nextEvent ? <p>{[eventDate, data.nextEvent.venue].filter(Boolean).join(" · ")}</p>
              : <p>{data.eventsFailed ? "Use Refresh Data to try again." : "Published competitions will appear here."}</p>)}
          </div>{action("events", "Open competitions")}
        </div>}
        <ul className="admin-dash-list admin-dash-tools">
          {row("events", "Provisional results", "Review results before they become final", data.provisional, false)}
          {row("safety_league", "League teams & rosters", "Manage seasons, teams, and roster locks", data.teams)}
        </ul>
      </section>}

      {finance && <section className="admin-dash-module admin-dash-finance" aria-labelledby="admin-dash-finance">
        {head("admin-dash-finance", "Finance & accounting", "Billing and reconciliation", "Track open invoices, reconcile the ledger, and review refunds.")}
        <div className="admin-dash-ledger">
          <div><span className="admin-dash-eyebrow">Ledger reconciliation</span>
            <strong>{data.loading ? "Loading" : data.reconcile ? (data.reconcile.ledger_balanced ? "Balanced" : "Needs reconciliation") : "Unavailable"}</strong>
            {action("finance", "Open finance workspace")}
          </div>
          {!data.loading && data.reconcile && <dl>
            <div><dt>Debits</dt><dd>{money(data.reconcile.ledger_debits_minor)}</dd></div>
            <div><dt>Credits</dt><dd>{money(data.reconcile.ledger_credits_minor)}</dd></div>
            <div><dt>Net cash</dt><dd>{money(data.reconcile.net_cash_minor)}</dd></div>
          </dl>}
        </div>
        <ul className="admin-dash-list admin-dash-tools">
          {row("finance", "Open invoices", "Review outstanding bills and posted payments", data.invoices, false)}
          {row("finance", "Refund requests", "Review refund requests awaiting a decision", data.refunds, false)}
        </ul>
      </section>}

      {operations && <section className="admin-dash-module admin-dash-operations" aria-labelledby="admin-dash-operations">
        <header className="admin-ops-heading">
          <h3 id="admin-dash-operations">Case review &amp; support</h3>
          <p>Review pending cases, help members, and manage business operations.</p>
        </header>

        {caseQueues.length > 0 && <section className="admin-ops-review" aria-labelledby="admin-ops-review-title">
          <div className="admin-ops-review-summary">
            <h4 id="admin-ops-review-title">{data.loading ? "Checking review queues" : pendingQueues.length ? "Needs attention" : unknownQueues.length ? "Review status unavailable" : "Review queues clear"}</h4>
            <p>{data.loading ? "Loading the queues assigned to this account." :
              pendingQueues.length ? pendingQueues.length + (pendingQueues.length === 1 ? " queue has pending items." : " queues have pending items.") :
              unknownQueues.length ? "Some queues could not be checked. Use Refresh Data to try again." : "No pending items in the review queues below."}</p>
          </div>
          {!data.loading && pendingQueues.length > 0 && <ul className="admin-ops-open">{pendingQueues.map((queue) =>
            <li key={queue.key}><button type="button" onClick={() => onOpen(queue.key, queue.intent)}>
              <span><strong>{queue.title}</strong><small>{queue.detail}</small></span>
              <span className="admin-ops-action"><span className="admin-ops-count">{count(queue.value)} pending</span>{arrow}</span>
            </button></li>
          )}</ul>}
          {!data.loading && (clearQueues.length > 0 || unknownQueues.length > 0) && <ul className="admin-ops-secondary" aria-label="Other review queues">
            {[...unknownQueues, ...clearQueues].map((queue) => <li key={queue.key}>
              <button type="button" onClick={() => onOpen(queue.key, queue.intent)}><strong>{queue.title}</strong>
                <small data-clear={queue.value === 0}>{queue.value === 0 ? "Clear" : "Unavailable"}</small>{arrow}</button>
            </li>)}
          </ul>}
        </section>}

        {(has("support") || has("cms_prv_off")) && <section className="admin-ops-shortcuts" aria-labelledby="admin-ops-shortcuts-title">
          <h4 id="admin-ops-shortcuts-title">Workspaces</h4>
          <ul className="admin-dash-list admin-dash-tools">
            {row("support", "Support inbox", "Open the member ticket queue")}
            {row("cms_prv_off", "Business operations", "Sponsorships, announcements, and reports")}
          </ul>
        </section>}
      </section>}

      {has("tasks") && <section className="admin-dash-assigned" aria-labelledby="admin-dash-assigned">
        <div><h3 id="admin-dash-assigned">My task queue</h3><p>{count(data.taskCount)}{!data.loading && data.taskCount !== null ? " open or in progress" : ""}</p></div>
        {action("tasks", "Open my tasks")}
      </section>}
      {!academy && !competition && !finance && !operations && !has("tasks") && <p>No operational tools are assigned to this account.</p>}
    </section>
  );
}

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

const BATCH_DAYS = [
  ["Mon", "Monday"], ["Tue", "Tuesday"], ["Wed", "Wednesday"], ["Thu", "Thursday"],
  ["Fri", "Friday"], ["Sat", "Saturday"], ["Sun", "Sunday"],
] as const;

function buildBatchSchedule(days: string[], start: string, end: string) {
  const ordered = BATCH_DAYS.map(([day]) => day).filter((day) => days.includes(day));
  return ordered.length && start && end && start < end ? ordered.join("/") + " " + start + "-" + end : "";
}

const ADMIN_PERMISSION_AREAS: ReadonlyArray<{ title: string; prefixes: readonly string[] }> = [
  { title: "Dashboard & tasks", prefixes: ["admin.dashboard", "admin.tasks", "tasks", "dashboard"] },
  { title: "Registrations & identity", prefixes: ["registration", "identity", "guardian", "coach.credentials"] },
  { title: "Academies & training", prefixes: ["academy", "batch", "student.assignment", "coach.assignment", "training", "attendance", "performance", "reports.academy"] },
  { title: "Membership & digital ID", prefixes: ["membership", "digital_id"] },
  { title: "Competition & league", prefixes: ["competition", "events", "event", "league", "teams", "safety", "safeguarding", "results", "protest"] },
  { title: "Finance & payments", prefixes: ["finance", "billing", "payments", "refund", "refunds", "reconcile", "accounting"] },
  { title: "Support, content & privacy", prefixes: ["support", "cms", "privacy", "sponsor", "contracts", "compliance", "files"] },
  { title: "Account & notifications", prefixes: ["account", "notifications"] },
];

const ADMIN_PERMISSION_LABELS: Readonly<Record<string, string>> = {
  "admin.dashboard.read": "View the admin dashboard",
  "admin.tasks.read_assigned": "View assigned tasks",
  "admin.tasks.update_assigned": "Update assigned tasks",
  "admin.tasks.escalate": "Escalate tasks",
  "student.assignment.manage": "Manage student assignments",
  "coach.assignment.manage": "Manage coach assignments",
  "academy.ops": "Academy operations",
  "academy.transfer.review": "Review academy transfers",
  "registration.review": "Review registrations",
  "registration.approve": "Approve registrations",
  "registration.reject": "Reject registrations",
  "identity.verify": "Verify identities",
  "guardian.verify": "Verify guardian links",
  "coach.credentials.review": "Review coach credentials",
  "membership.read": "View memberships",
  "membership.manage": "Manage memberships",
  "digital_id.manage": "Manage digital IDs",
  "batch.manage": "Manage batches",
  "training.monitor": "Monitor training",
  "attendance.review": "Review attendance",
  "performance.review": "Review performance",
  "reports.academy.read": "View academy reports",
  "account.settings.manage_own": "Manage own account settings",
  "notifications.read_own": "View own notifications",
};

function describeAdminPermission(code: string) {
  const area = ADMIN_PERMISSION_AREAS.find(({ prefixes }) =>
    prefixes.some((prefix) => code === prefix || code.startsWith(prefix + ".")))?.title ?? "Other permissions";
  const readable = code.replace(/[._-]+/g, " ").replace(/^\w/, (first) => first.toUpperCase());
  return { code, area, label: ADMIN_PERMISSION_LABELS[code] ?? readable };
}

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
  const enabledTabs = getAdminNavItems(user);
  const tab = enabledTabs.some((item) => item.key === activeTab) ? activeTab : "overview";
  const [loading, setLoading] = useState(true);
  const [dashboardFailures, setDashboardFailures] = useState({ events: false, results: false, invoices: false, refunds: false, payments: false, privacy: false });
  const [securityRefresh, setSecurityRefresh] = useState(0);
  const [supportRefresh, setSupportRefresh] = useState(0);
  const [permissionSearch, setPermissionSearch] = useState("");
  const [permissionArea, setPermissionArea] = useState("");
  const [showPermissionCodes, setShowPermissionCodes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [tasks, setTasks] = useState<AdminTaskItem[]>([]);
  const [taskQueueFailed, setTaskQueueFailed] = useState(false);
  const [queueAction, setQueueAction] = useState<string | null>(null);
  const queueActionRef = useRef(false);
  const [registrations, setRegistrations] = useState<AdminRegistrationItem[]>([]);
  const [registrationLoadFailed, setRegistrationLoadFailed] = useState(false);
  const [registrationSearch, setRegistrationSearch] = useState("");
  const [registrationStatus, setRegistrationStatus] = useState("");
  const [registrationDecision, setRegistrationDecision] = useState<{id: string; name: string; decision: "APPROVED" | "CORRECTION_REQUIRED"} | null>(null);
  const [reviewingRegistration, setReviewingRegistration] = useState(false);
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const reviewPending = useRef(false);
  const [guardians, setGuardians] = useState<AdminGuardianLinkItem[]>([]);
  const [guardianLoadFailed, setGuardianLoadFailed] = useState(false);
  const [guardianSearch, setGuardianSearch] = useState("");
  const [guardianFilter, setGuardianFilter] = useState<"" | AdminGuardianLinkItem["verification_status"]>("");
  const [guardianDecision, setGuardianDecision] = useState<{id: string; guardian: string; athlete: string; previous: AdminGuardianLinkItem["verification_status"]; next: "VERIFIED" | "REVOKED"} | null>(null);
  const [guardianSaving, setGuardianSaving] = useState(false);
  const [guardianError, setGuardianError] = useState("");
  const guardianDialog = useRef<HTMLDialogElement>(null);
  const guardianSavingRef = useRef(false);
  const [academies, setAcademies] = useState<
    Array<{ academy_id: string; code: string; name: string }>
  >([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [competitions, setCompetitions] = useState<CompetitionItem[]>([]);
  const [byocRequests, setByocRequests] = useState<CoachByocItem[]>([]);
  const [venueQrs, setVenueQrs] = useState<VenueQrItem[]>([]);
  const [results, setResults] = useState<CompetitionResultItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [transfers, setTransfers] = useState<AcademyTransferItem[]>([]);
  const [personalCoaching, setPersonalCoaching] = useState<PersonalCoachingItem[]>([]);
  const [memberships, setMemberships] = useState<StudentMembershipDetail[]>([]);
  const [membershipsFailed, setMembershipsFailed] = useState(false);
  const [incidents, setIncidents] = useState<SafetyIncidentItem[]>([]);
  const [incidentListFailed, setIncidentListFailed] = useState(false);
  const [incidentView, setIncidentView] = useState<"review" | "escalated" | "resolved">("review");
  const [incidentNote, setIncidentNote] = useState("");
  const [seasonListFailed, setSeasonListFailed] = useState(false);
  const [teamListFailed, setTeamListFailed] = useState(false);
  const [safetyLeagueAction, setSafetyLeagueAction] = useState<string | null>(null);
  const [safetyLeagueDialogError, setSafetyLeagueDialogError] = useState("");
  const [safetyLeagueDecision, setSafetyLeagueDecision] = useState<
    { type: "roster"; id: string; name: string } |
    { type: "incident"; id: string; name: string; previous: string; next: "ESCALATED_SUPER_ADMIN" | "RESOLVED" } | null
  >(null);
  const safetyLeagueDialog = useRef<HTMLDialogElement>(null);
  const safetyLeaguePending = useRef(false);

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
  const [assignmentOverview, setAssignmentOverview] = useState<AssignmentOverviewData | null>(null);
  const [studentSortBy, setStudentSortBy] = useState<"awaiting" | "name" | "code" | "skate" | "skill">("awaiting");
  const [studentFilter, setStudentFilter] = useState<"all" | "awaiting">("all");
  const [studentSearch, setStudentSearch] = useState("");
  const [studentAssignBatchId, setStudentAssignBatchId] = useState("");
  const [batchCity, setBatchCity] = useState("");
  const [regTypeFilter, setRegTypeFilter] = useState<"ALL" | "STUDENT" | "COACH">("ALL");
  const [schedDays, setSchedDays] = useState<string[]>(["Mon", "Wed", "Fri"]);
  const [schedStart, setSchedStart] = useState("17:00");
  const [schedEnd, setSchedEnd] = useState("18:30");
  const [customBatchSchedule, setCustomBatchSchedule] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);
  const creatingBatch = useRef(false);

  const updateScheduleFromBuilder = (days: string[], start: string, end: string) => {
    setSchedDays(days);
    setSchedStart(start);
    setSchedEnd(end);
    setBatchForm((prev) => ({
      ...prev,
      schedule_summary: buildBatchSchedule(days, start, end),
    }));
  };
  const [paymentQueue, setPaymentQueue] = useState<
    Array<{
      payment_id: string;
      invoice_id: string;
      invoice_number: string | null;
      user_code: string | null;
      person_email: string | null;
      transaction_ref: string;
      method: string;
      amount_minor: number;
      currency: string;
      proof_ref: string | null;
      status: string;
      duplicate_warning: boolean;
      verified_by_account_id: string | null;
      settled_at: string | null;
      created_at: string;
    }>
  >([]);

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
  const [businessView, setBusinessView] = useState<BusinessView>("sponsors");
  const [businessFailures, setBusinessFailures] = useState({ sponsors: false, contracts: false, conflicts: false, files: false });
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

  const [eventPane, setEventPane] = useState<"schedule" | "qr" | "results" | "byoc">("schedule");
  const [eventAction, setEventAction] = useState<string | null>(null);
  const eventActionPending = useRef(false);
  const [eventReadFailures, setEventReadFailures] = useState({ qr: false, protests: false, byoc: false });
  const [compForm, setCompForm] = useState({
    event_code: "",
    title: "",
    venue: "",
    starts_at: "",
    ends_at: "",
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

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const has = (permissions: readonly string[]) => adminHas(user, permissions);
    const read = <T, F>(allowed: boolean, request: () => Promise<T>, fallback: F): Promise<T | F> =>
      allowed ? request().catch(() => fallback) : Promise.resolve(fallback);
    try {
      const [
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
        assignOv,
        payQ,
        byocs,
      ] = await Promise.all([
        read(has(ADMIN_SCOPE.registrations), () => adminOpsApi.listRegistrations(token), null),
        read(has(ADMIN_SCOPE.guardians), () => adminOpsApi.listGuardianLinks(token), null),
        read(has(ADMIN_SCOPE.academy) || has(ADMIN_SCOPE.league), () => adminOpsApi.listActiveAcademies(token), []),
        read(has(ADMIN_SCOPE.academy) || has(ADMIN_SCOPE.assignments), () => adminOpsApi.listBatches(token), []),
        read(has(ADMIN_SCOPE.competitions), () => adminOpsApi.listCompetitions(token), null),
        read(has(ADMIN_SCOPE.competitions), () => adminOpsApi.listVenueQrs(token), null),
        read(has(ADMIN_SCOPE.competitions), () => adminOpsApi.listResults(token), null),
        read(has(ADMIN_SCOPE.finance), () => adminOpsApi.listInvoices(token), null),
        read(has(ADMIN_SCOPE.academy), () => orgApi.listTransfers(token), []),
        read(has(ADMIN_SCOPE.academy), () => orgApi.listPersonalCoaching(token), []),
        read(has(ADMIN_SCOPE.membership), () => membershipApi.listMemberships(token), null),
        read(has(ADMIN_SCOPE.incidents), () => safeLeaApi.listIncidents(token), null),
        read(has(ADMIN_SCOPE.league), () => safeLeaApi.listSeasons(token), null),
        read(has(ADMIN_SCOPE.league), () => safeLeaApi.listTeams(token), null),
        read(has(ADMIN_SCOPE.competitions), () => evtResApi.listProtests(token), null),
        read(has(ADMIN_SCOPE.finance), () => bilFinSpnApi.listRefunds(token), null),
        read(has(ADMIN_SCOPE.finance), () => bilFinSpnApi.reconciliation(token), null),
        read(has(["sponsors.manage", "sponsors.proposals.manage"]), () => bilFinSpnApi.listSponsors(token), null),
        read(has(["sponsors.manage", "sponsors.proposals.manage"]), () => bilFinSpnApi.listSponsorContracts(token), null),
        read(has(["privacy.requests.review"]), () => comPrvOffApi.listPrivacyRequests(token), null),
        read(has(ADMIN_SCOPE.business), () => comPrvOffApi.listSyncConflicts(token), null),
        read(has(ADMIN_SCOPE.business), () => filesApi.listMyFiles(token), null),
        read(has(ADMIN_SCOPE.assignments), () => orgApi.getAssignmentOverview(token), null),
        read(hasMembershipPaymentReview(user), () => bilFinSpnApi.listPaymentVerificationQueue(token), null),
        read(has(ADMIN_SCOPE.competitions), () => evtResApi.listByocRequests(token), null),
      ]);
      setEventReadFailures({ qr: qr === null, protests: prots === null, byoc: byocs === null });
      setBusinessFailures({ sponsors: sps === null, contracts: ctrs === null, conflicts: confs === null, files: filesList === null });
      setDashboardFailures({ events: co === null, results: res === null, invoices: inv === null, refunds: refs === null, payments: payQ === null, privacy: preqs === null });
      setRegistrations(reg ?? []);
      setRegistrationLoadFailed(reg === null);
      setGuardians(gl ?? []);
      setGuardianLoadFailed(gl === null);
      setAcademies(ac);
      setBatches(ba);
      setCompetitions(co ?? []);
      setByocRequests(byocs ?? []);
      setVenueQrs(qr ?? []);
      setResults(res ?? []);
      setInvoices(inv ?? []);
      setTransfers(trns);
      setPersonalCoaching(pcs);
      setMemberships(mems ?? []);
      setMembershipsFailed(mems === null);
      setIncidents(incs ?? []);
      setIncidentListFailed(incs === null);
      setAssignmentOverview(assignOv);
      setPaymentQueue(payQ ?? []);
      setSeasons(seas ?? []);
      setSeasonListFailed(seas === null);
      setTeams(tms ?? []);
      setTeamListFailed(tms === null);
      setProtests(prots ?? []);
      setRefunds(refs ?? []);
      setReconcile(rec);
      setSponsors(sps ?? []);
      setContracts(ctrs ?? []);
      setPrivacyReqs(preqs ?? []);
      setSyncConflicts(confs ?? []);
      setStoredFiles(filesList ?? []);

      if (ac.length > 0 && !batchForm.academy_id) {
        setBatchForm((prev) => ({ ...prev, academy_id: ac[0].academy_id }));
        setTeamForm((prev) => ({ ...prev, academy_id: ac[0].academy_id }));
      }
      if (seas?.length && !teamForm.season_id) {
        setTeamForm((prev) => ({ ...prev, season_id: seas[0].season_id }));
      }
      if (ba.length > 0) {
        setCoachAssignForm((prev) => prev.batch_id ? prev : { ...prev, batch_id: ba[0].batch_id });
      }

      try {
        const taskList = await adminOpsApi.listTasks(token);
        setTasks(taskList);
        setTaskQueueFailed(false);
      } catch {
        setTasks([]);
        setTaskQueueFailed(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Admin operations.");
    } finally {
      setLoading(false);
    }
  }, [token, batchForm.academy_id, teamForm.season_id, user]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  async function handleVerifyRegistration(
    applicationId: string,
    decision: "APPROVED" | "REJECTED" | "CORRECTION_REQUIRED"
  ) {
    if (reviewPending.current) return false;
    reviewPending.current = true;
    setReviewingRegistration(true);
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
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification action failed.");
      return false;
    } finally {
      reviewPending.current = false;
      setReviewingRegistration(false);
    }
  }

  const batchIssue = !batchCity ? "Choose a city." : !batchForm.name.trim() ? "Enter a batch name."
    : !batchForm.category.trim() ? "Enter a category."
    : !Number.isFinite(batchForm.capacity) || batchForm.capacity < 1 ? "Enter a valid capacity (at least 1)."
    : !batchForm.academy_id && !academies.length ? "No academy is available for this batch." : "";

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    if (batchIssue || creatingBatch.current) return;
    creatingBatch.current = true;
    setSavingBatch(true);
    setError(null);
    setNotice(null);
    try {
      const baseName = batchForm.name.trim();
      const cityName = batchCity.trim();
      const fullBatchName =
        cityName && !baseName.toLowerCase().includes(cityName.split(" ")[0].toLowerCase())
          ? `${cityName} — ${baseName}`
          : baseName;
      const cityFirst = cityName.split(" ")[0].toLowerCase();
      const matchedAcademy =
        (cityFirst
          ? academies.find((a) => a.name.toLowerCase().includes(cityFirst))
          : undefined) || academies[0];
      const targetAcademyId = batchForm.academy_id || matchedAcademy?.academy_id || "";
      const created = await adminOpsApi.createBatch(token, {
        ...batchForm,
        academy_id: targetAcademyId,
        name: fullBatchName,
        category: batchForm.category.trim(),
        schedule_summary: "To be set by coach",
        coach_user_code: batchForm.coach_user_code.trim() || undefined,
      });
      setNotice(`Batch "${created.name}" created.`);
      setBatchCity("");
      setBatchForm((prev) => ({ ...prev, name: "", coach_user_code: "" }));
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create batch.");
    } finally {
      creatingBatch.current = false;
      setSavingBatch(false);
    }
  }

  async function runEventAction(key: string, action: () => Promise<unknown>, notice: string) {
    if (loading || eventActionPending.current) return;
    eventActionPending.current = true;
    setEventAction(key);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(notice);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Competition action failed.");
    } finally {
      eventActionPending.current = false;
      setEventAction(null);
    }
  }

  async function handleCreateCompetition(e: React.FormEvent) {
    e.preventDefault();
    if (loading || eventActionPending.current || !adminHas(user, ["events.manage"])) return;
    const starts = new Date(compForm.starts_at + ":00+05:30");
    const ends = new Date(compForm.ends_at + ":00+05:30");
    if (!Number.isFinite(starts.getTime()) || !Number.isFinite(ends.getTime()) || ends <= starts) {
      setNotice(null);
      setError("Enter both times in IST. The end must be after the start.");
      return;
    }
    const values = {
      event_code: compForm.event_code.trim(),
      title: compForm.title.trim(),
      venue: compForm.venue.trim(),
    };
    if (Object.values(values).some(value => value.length < 3)) {
      setNotice(null);
      setError("Event code, title, and venue must each have at least 3 characters.");
      return;
    }
    await runEventAction("schedule", async () => {
      await adminOpsApi.createCompetition(token, { ...values, starts_at: starts.toISOString(), ends_at: ends.toISOString(), event_tier: "ORDINARY" });
      setCompForm({ event_code: "", title: "", venue: "", starts_at: "", ends_at: "" });
    }, "Competition scheduled. Publish it from the schedule when ready.");
  }

  async function handleCreateVenueQr(e: React.FormEvent) {
    e.preventDefault();
    if (loading || issuingQr || eventActionPending.current || !adminHas(user, ["events.external_qr.manage", "events.manage"])) return;
    const event_code = qrForm.event_code.trim();
    const event_title = qrForm.event_title.trim();
    if (event_code.length < 3 || event_title.length < 3) {
      setNotice(null);
      setError("Enter an event code and title of at least 3 characters each.");
      return;
    }
    setError(null);
    setNotice(null);
    setIssuingQr(true);
    try {
      const created = await adminOpsApi.createVenueQr(token, { ...qrForm, event_code, event_title });
      setIssuedQr({
        ...created,
        event_code: qrForm.event_code.trim(),
        event_title: qrForm.event_title.trim(),
        participant_type: qrForm.participant_type,
      });
      setNotice("External venue QR issued.");
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create venue QR.");
    } finally {
      setIssuingQr(false);
    }
  }

  const academyOverview = tab === "overview" && enabledTabs.some(({ key }) => key === "create_batch" || key === "registrations" || key === "guardians" || key === "membership");
  const opsOverview = tab === "overview" && enabledTabs.some(({ key }) => key === "safeguarding" || key === "payment_review" || key === "cms_prv_off" || key === "support");
  const dashboardDestination = useRef<{ key: TabKey; intent?: "awaiting-batch" | "privacy-queue" } | null>(null);
  const openDashboardTab = (key: TabKey, intent?: "awaiting-batch" | "privacy-queue") => {
    if (academyOverview || opsOverview) dashboardDestination.current = { key, intent };
    if (key === "safeguarding") setIncidentView("review");
    if (key === "cms_prv_off") setBusinessView(intent === "privacy-queue" ? "privacy" : "sponsors");
    if (intent === "awaiting-batch") {
      setStudentSearch("");
      setStudentSortBy("awaiting");
      setStudentFilter("awaiting");
      setStudentAssignBatchId("");
    }
    onSwitchTab(key);
  };
  useEffect(() => {
    const destination = dashboardDestination.current;
    if (!destination || destination.key !== tab || (destination.intent === "awaiting-batch" && loading)) return;
    dashboardDestination.current = null;
    const heading = destination.intent === "awaiting-batch" ? document.getElementById("admin-queue-students") :
      destination.intent === "privacy-queue" ? document.getElementById("admin-privacy-queue-heading") : null;
    if (heading) {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start", behavior: "instant" });
    } else {
      document.getElementById("portal-content")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [tab, loading]);

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div className={academyOverview || opsOverview || tab === "membership" || tab === "events" || tab === "finance" || tab === "safeguarding" || tab === "cms_prv_off" || tab === "support" ? "admin-compact-identity" : undefined}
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
            Admin ID: <strong style={{ color: "#5F1D00" }}>{user.user_code}</strong>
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
          onClick={() => { if (tab === "security") setSecurityRefresh((current) => current + 1); if (tab === "support") setSupportRefresh((current) => current + 1); void refreshAll(); }}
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
          {loading ? "Refreshing..." : "Refresh Data"}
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
        const nextEvent = enabledTabs.some((item) => item.key === "events")
          ? [...competitions].filter((event) => event.status === "PUBLISHED" && Date.parse(event.starts_at) >= Date.now())
            .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0] ?? null : null;
        return <AdminRoleDashboard enabledTabs={enabledTabs} onOpen={openDashboardTab} data={{
          loading,
          taskCount: taskQueueFailed ? null : tasks.filter(({ status }) => status === "OPEN" || status === "CLAIMED").length,
          intake: registrationLoadFailed ? null : registrations.filter(({ status }) => status === "SUBMITTED" || status === "UNDER_VERIFICATION").length,
          waiting: assignmentOverview?.students.filter(({ awaiting_assignment }) => awaiting_assignment).length ?? null,
          nextEvent,
          eventsFailed: dashboardFailures.events,
          provisional: dashboardFailures.results ? null : results.filter(({ result_status }) => result_status === "PROVISIONAL").length,
          teams: teamListFailed ? null : teams.length,
          invoices: dashboardFailures.invoices ? null : invoices.filter(({ status }) => status === "PENDING").length,
          refunds: dashboardFailures.refunds ? null : refunds.filter(({ status }) => status === "REQUESTED").length,
          reconcile,
          incidents: incidentListFailed ? null : incidents.filter(({ status }) => status !== "RESOLVED" && status !== "ESCALATED_SUPER_ADMIN").length,
          payments: dashboardFailures.payments ? null : paymentQueue.filter(({ status }) => status === "PENDING_VERIFICATION").length,
          canReviewPrivacy: adminHas(user, ["privacy.requests.review"]),
          privacy: dashboardFailures.privacy ? null : privacyReqs.filter(({ status }) => status === "SUBMITTED").length,
        }} />;
      })()}

      {tab === "create_batch" && (
        <section className="admin-batch-setup" aria-labelledby="admin-batch-title">
          <div className="admin-batch-workflow">
            <header><h2 id="admin-batch-title">Create training batch</h2><p>Set the city, name, category, and batch capacity. The coach adjusts the training schedule.</p></header>
            <form onSubmit={handleCreateBatch} aria-busy={savingBatch}>
              <fieldset disabled={savingBatch}>
                <legend>1. Batch details</legend>
                <div className="admin-batch-grid">
                  <label>City
                    <select required value={batchCity} onChange={(e) => {
                      setBatchCity(e.target.value);
                      setBatchForm((prev) => ({ ...prev, coach_user_code: "" }));
                    }}>
                      <option value="">Select a Maharashtra city</option>
                      {MAHARASHTRA_CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
                    </select>
                  </label>
                  <label>Batch name
                    <input required value={batchForm.name} placeholder="e.g. Morning Sprint"
                      onChange={(e) => setBatchForm((prev) => ({ ...prev, name: e.target.value }))} />
                  </label>
                  <label>Category
                    <input required value={batchForm.category} placeholder="e.g. Inline Junior"
                      onChange={(e) => setBatchForm((prev) => ({ ...prev, category: e.target.value }))} />
                  </label>
                  <label>Capacity
                    <input
                      required
                      type="number"
                      min={1}
                      max={500}
                      value={batchForm.capacity}
                      onChange={(e) =>
                        setBatchForm((prev) => ({
                          ...prev,
                          capacity: Math.max(1, Number.parseInt(e.target.value || "0", 10) || 1),
                        }))
                      }
                    />
                  </label>
                </div>
              </fieldset>
              <footer className="admin-batch-preview">
                <div><span>Batch summary</span><strong>{batchForm.name.trim() || "New training batch"}</strong>
                  <small>Capacity: {batchForm.capacity} · Schedule set by coach{batchIssue ? " | " + batchIssue : ""}</small></div>
                <button type="submit" disabled={savingBatch || Boolean(batchIssue)}>{savingBatch ? "Creating..." : "Create batch"}</button>
              </footer>
            </form>
          </div>
          <section className="admin-batch-list" aria-labelledby="admin-batch-list-title">
            <header><h3 id="admin-batch-list-title">Existing batches</h3><span>{batches.length}</span></header>
            {batches.length ? <ul>{batches.map((batch) => <li key={batch.batch_id}>
              <div><strong>{batch.name}</strong><small>{batch.category}</small></div>
              <div><strong>{batch.schedule_summary}</strong><small>Capacity: {batch.capacity}</small></div>
              <span className="admin-batch-coach">{batch.coach_user_code ? "Coach: " + batch.coach_user_code : "Coach unassigned"}</span>
            </li>)}</ul> : <p>{loading ? "Loading batches..." : "No batches created yet."}</p>}
          </section>
        </section>
      )}

      {tab === "summary" && (() => {
        const assignedBatches = batches.filter((b) => Boolean(b.coach_user_code)).length;
        const unassignedBatches = batches.length - assignedBatches;
        const totalStudents = assignmentOverview?.students?.length ?? 0;
        const awaitingStudents = (assignmentOverview?.students ?? []).filter((s) => s.awaiting_assignment).length;
        const totalCapacity = batches.reduce((sum, b) => sum + (Number(b.capacity) || 0), 0);
        return (
          <section className="admin-batch-setup" aria-labelledby="admin-summary-title">
            <div className="admin-batch-workflow">
              <header>
                <h2 id="admin-summary-title">Summary Report</h2>
                <p>Overview of created batches, coach assignments, capacities, and coach-managed schedules.</p>
              </header>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: 12, marginTop: 14 }}>
                <div style={{ background: "#FFFFFF", border: "1px solid var(--border)", borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", fontWeight: 700 }}>Total Batches</div>
                  <div style={{ fontSize: "1.9rem", fontWeight: 800, color: "#5F1D00", marginTop: 4 }}>{batches.length}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>Capacity: {totalCapacity}</div>
                </div>
                <div style={{ background: "#E66B35", borderRadius: 14, padding: 16, color: "#FFFFFF" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, opacity: 0.92 }}>Coach Assigned</div>
                  <div style={{ fontSize: "1.9rem", fontWeight: 800, marginTop: 4 }}>{assignedBatches}</div>
                  <div style={{ fontSize: "0.78rem", opacity: 0.92 }}>Active coaches: {assignmentOverview?.coaches?.length ?? 0}</div>
                </div>
                <div style={{ background: "#FFFFFF", border: "1px solid var(--border)", borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", fontWeight: 700 }}>Unassigned Batches</div>
                  <div style={{ fontSize: "1.9rem", fontWeight: 800, color: "#5F1D00", marginTop: 4 }}>{unassignedBatches}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>Pending coach</div>
                </div>
                <div style={{ background: "#5F1D00", borderRadius: 14, padding: 16, color: "#FCF8F5" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, opacity: 0.9 }}>Students</div>
                  <div style={{ fontSize: "1.9rem", fontWeight: 800, marginTop: 4 }}>{totalStudents}</div>
                  <div style={{ fontSize: "0.78rem", opacity: 0.85 }}>Awaiting batch: {awaitingStudents}</div>
                </div>
              </div>
            </div>
            <section className="admin-batch-list" aria-labelledby="admin-summary-batches-title">
              <header><h3 id="admin-summary-batches-title">Batch &amp; Coach Schedule Summary</h3><span>{batches.length}</span></header>
              {batches.length ? (
                <ul>
                  {batches.map((batch) => (
                    <li key={batch.batch_id}>
                      <div>
                        <strong>{batch.name}</strong>
                        <small>{batch.category}</small>
                      </div>
                      <div>
                        <strong>{batch.schedule_summary || "To be set by coach"}</strong>
                        <small>Capacity: {batch.capacity}</small>
                      </div>
                      <span className="admin-batch-coach">
                        {batch.coach_user_code ? "Coach: " + batch.coach_user_code : "Coach unassigned"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{loading ? "Loading summary..." : "No batches created yet."}</p>
              )}
            </section>
          </section>
        );
      })()}

      {tab === "tasks" && (() => {
        const canManageAssignments =
          user.role === "SUPER_ADMIN" ||
          Boolean(
            user.permissions["student.assignment.manage"] ||
              user.permissions["coach.assignment.manage"] ||
              user.permissions["batch.manage"] ||
              user.permissions["academy.ops"]
          );

        const targetBatchObj = batches.find((b) => b.batch_id === studentAssignBatchId);
        const targetBatchCity = extractCityKeyword(targetBatchObj?.name);
        const q = studentSearch.trim().toLowerCase();
        const sortedStudents = [...(assignmentOverview?.students ?? [])]
          .filter((s) => {
            if (studentFilter === "awaiting" && !s.awaiting_assignment) return false;
            if (targetBatchCity && !cityMatches(s.city, targetBatchObj?.name)) return false;
            if (q && !s.full_name.toLowerCase().includes(q) && !s.user_code.toLowerCase().includes(q))
              return false;
            return true;
          })
          .sort((a, b) => {
            if (studentSortBy === "name") return a.full_name.localeCompare(b.full_name);
            if (studentSortBy === "code") return a.user_code.localeCompare(b.user_code);
            if (studentSortBy === "skate")
              return (a.skate_type || "").localeCompare(b.skate_type || "");
            if (studentSortBy === "skill")
              return (a.skill_level || "").localeCompare(b.skill_level || "");
            return Number(b.awaiting_assignment) - Number(a.awaiting_assignment);
          });

        const batchLabel = (batch: typeof batches[number]) => batch.name + " (" + batch.category + ")";
        const coachBatch = batches.find((batch) => batch.batch_id === coachAssignForm.batch_id);
        const coachBatchCity = extractCityKeyword(coachBatch?.name);
        const candidateCoaches = coachBatch ? (assignmentOverview?.coaches ?? []).filter((coach) =>
          !coachBatchCity || cityMatches(coach.city, coachBatch.name)) : [];
        const coachSelection = candidateCoaches.find((coach) => coach.user_code === coachAssignForm.coach_user_code);
        const matchingCity = targetBatchCity ? MAHARASHTRA_CITIES.find((city) => city.split(" ")[0].toLowerCase() === targetBatchCity) : "";
        const matchingCoachCity = coachBatchCity ? MAHARASHTRA_CITIES.find((city) => city.split(" ")[0].toLowerCase() === coachBatchCity) : "";
        const label = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^\w/, (first) => first.toUpperCase());
        const busy = queueAction !== null;
        const runQueueAction = async (key: string, perform: () => Promise<unknown>, success: string, fallback: string) => {
          if (queueActionRef.current) return;
          queueActionRef.current = true;
          setQueueAction(key);
          setError(null);
          setNotice(null);
          try {
            await perform();
            setNotice(success);
            await refreshAll();
          } catch (err) {
            setError(err instanceof Error ? err.message : fallback);
          } finally {
            queueActionRef.current = false;
            setQueueAction(null);
          }
        };

        return (
          <div className="admin-queue">
            <section className="admin-queue-tasks" aria-labelledby="admin-queue-heading">
              <header className="admin-queue-banner">
                <div><h2 id="admin-queue-heading">Task queue</h2><p>Claim, review, or escalate tasks from this workspace.</p></div>
                {!taskQueueFailed && <span>{tasks.length} {tasks.length === 1 ? "task" : "tasks"}</span>}
              </header>
              {loading ? <p className="admin-queue-empty" role="status">Loading tasks...</p>
                : taskQueueFailed ? <p className="admin-queue-empty" role="status">The task queue couldn&apos;t be loaded. Use Refresh Data to try again.</p>
                : tasks.length ? <ul>
                  {tasks.map((task) => (
                    <li key={task.task_id}>
                      <div><strong>{label(task.task_type)}</strong><small>{task.object_id} | Version {task.version}</small></div>
                      <span className="admin-queue-badge">{label(task.status)}</span>
                      <div className="admin-queue-actions">
                        {task.status === "OPEN" && <button type="button" disabled={busy} onClick={() => void runQueueAction(
                          task.task_id, () => adminOpsApi.claimTask(token, task.task_id, task.version), "Task claimed.", "Claim failed."
                        )}>Claim</button>}
                        {task.status === "CLAIMED" && <button type="button" disabled={busy} onClick={() => void runQueueAction(
                          task.task_id, () => adminOpsApi.decideTask(token, task.task_id, task.version, "APPROVED", "Verified by Admin"), "Task approved.", "Decision failed."
                        )}>Approve</button>}
                        {(task.status === "OPEN" || task.status === "CLAIMED") && <button type="button" className="admin-queue-secondary" disabled={busy}
                          onClick={() => void runQueueAction(task.task_id,
                            () => adminOpsApi.escalateTask(token, task.task_id, task.version, "Escalated by Central Admin for Super Admin review"),
                            "Task escalated to Super Admin.", "Escalation failed."
                          )}>Escalate</button>}
                      </div>
                    </li>
                  ))}
                </ul> : <p className="admin-queue-empty">No tasks in the queue.</p>}
            </section>

            {canManageAssignments && !assignmentOverview && <p className="admin-queue-empty" role="status">
              {loading ? "Loading assignments..." : "Assignment lists couldn’t be loaded. Use Refresh Data to try again."}
            </p>}
            {canManageAssignments && assignmentOverview && <>
              <section aria-labelledby="admin-queue-students">
                <header className="admin-queue-subheading"><div><h3 id="admin-queue-students" tabIndex={-1}>Student assignments</h3>
                  <p>{targetBatchObj ? matchingCity ? "Showing students registered in " + matchingCity + "." : "Showing students whose registered location matches the selected batch." : "Choose a target batch to assign students."}</p></div>
                  <span className="admin-queue-badge" role="status">{sortedStudents.length} shown of {assignmentOverview.students.length}</span>
                </header>
                <div className="admin-queue-filters">
                  <label>Target batch<select value={studentAssignBatchId} disabled={loading || busy} onChange={(e) => setStudentAssignBatchId(e.target.value)}>
                    <option value="">No batch selected (view all students)</option>
                    {batches.map((batch) => <option key={batch.batch_id} value={batch.batch_id}>{batchLabel(batch)}</option>)}
                  </select></label>
                  <label>Search students<input type="search" value={studentSearch} placeholder="Name or user ID" onChange={(e) => setStudentSearch(e.target.value)} /></label>
                  <label>Assignment status<select value={studentFilter} onChange={(e) => setStudentFilter(e.target.value as typeof studentFilter)}>
                    <option value="all">All students</option><option value="awaiting">Awaiting assignment</option>
                  </select></label>
                  <label>Sort by<select value={studentSortBy} onChange={(e) => setStudentSortBy(e.target.value as typeof studentSortBy)}>
                    <option value="awaiting">Awaiting assignment first</option><option value="name">Name (A-Z)</option>
                    <option value="code">User ID</option><option value="skate">Skate type</option><option value="skill">Skill level</option>
                  </select></label>
                </div>
                {!sortedStudents.length ? <div className="admin-queue-empty">
                  <p>{!assignmentOverview.students.length ? "No students are available to assign yet."
                    : q || studentFilter !== "all" ? "No students match these filters. Clear the search or assignment status to see more."
                    : targetBatchObj ? "No students match this batch’s location. Choose another batch or browse all students."
                    : "No students match the current selection."}</p>
                  {(q || studentFilter !== "all" || targetBatchObj) && <button type="button" className="admin-queue-secondary"
                    disabled={busy} onClick={() => {setStudentSearch(""); setStudentFilter("all"); setStudentAssignBatchId("");}}>Clear filters</button>}
                </div> : <ul>{sortedStudents.map((student) => (
                  <li key={student.user_code}>
                    <div><strong>{student.full_name}</strong><small>{student.user_code} | {student.city || "City not set"}</small>
                      <small>{student.skate_type ? label(student.skate_type) : "Skate type not set"} | {student.skill_level ? label(student.skill_level) : "Skill not set"}</small></div>
                    <span className="admin-queue-badge">{student.awaiting_assignment ? "Awaiting batch" : "Assigned"}</span>
                    <button type="button" disabled={!targetBatchObj || busy || loading} onClick={() => {
                      if (!targetBatchObj) return;
                      void runQueueAction(student.user_code, () => orgApi.createEnrollment(token, {
                        batch_id: targetBatchObj.batch_id, target_user_code: student.user_code, enrollment_type: "PRIMARY",
                      }), "Assigned " + student.full_name + " to the batch.", "Student assignment failed.");
                    }}>{queueAction === student.user_code ? "Assigning..." : "Assign to batch"}</button>
                  </li>
                ))}</ul>}
              </section>

              <section className="admin-queue-coach" aria-labelledby="admin-queue-coaches">
                <header className="admin-queue-subheading"><div><h3 id="admin-queue-coaches">Coach assignment</h3>
                  <p>{coachBatch?.coach_user_code ? "Current coach: " + coachBatch.coach_user_code : "Choose a batch and assign a primary or substitute coach."}</p></div>
                  <span className="admin-queue-badge">{candidateCoaches.length} eligible</span></header>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (!coachBatch || !coachSelection || loading) return;
                  void runQueueAction("coach", async () => {
                    await orgApi.assignCoachToBatch(token, coachAssignForm);
                    setCoachAssignForm((prev) => ({ ...prev, coach_user_code: "", is_substitute: false }));
                  }, "Coach assigned to the batch.", "Coach assignment failed.");
                }}>
                  <div className="admin-queue-filters">
                    <label>Batch<select required value={coachAssignForm.batch_id} disabled={busy || loading}
                      onChange={(e) => setCoachAssignForm((prev) => ({ ...prev, batch_id: e.target.value, coach_user_code: "" }))}>
                      <option value="">Choose a batch</option>{batches.map((batch) => <option key={batch.batch_id} value={batch.batch_id}>{batchLabel(batch)}</option>)}
                    </select></label>
                    <label>Eligible coach<select required value={coachAssignForm.coach_user_code} disabled={busy || !candidateCoaches.length || loading}
                      onChange={(e) => setCoachAssignForm((prev) => ({ ...prev, coach_user_code: e.target.value }))}>
                      <option value="">Choose a coach</option>
                      {candidateCoaches.map((coach) => <option key={coach.user_code} value={coach.user_code}>{coach.full_name} ({coach.user_code}) | {coach.verified_active ? "Active" : label(coach.account_status)}</option>)}
                    </select></label>
                  </div>
                  <label className="admin-queue-substitute"><input type="checkbox" checked={coachAssignForm.is_substitute} disabled={busy}
                    onChange={(e) => setCoachAssignForm((prev) => ({ ...prev, is_substitute: e.target.checked }))} /> Assign as substitute</label>
                  <footer><small>{!coachBatch ? "Choose a batch first." : !candidateCoaches.length ? (matchingCoachCity ? "No coaches are registered in " + matchingCoachCity + "." : "No coaches match this batch’s location.") : coachSelection ? "Ready to assign." : "Choose a coach to continue."}</small>
                    <button type="submit" disabled={busy || loading || !coachBatch || !coachSelection}>{queueAction === "coach" ? "Assigning..." : "Assign coach"}</button></footer>
                </form>
              </section>
            </>}
          </div>
        );
      })()}

      {tab === "registrations" && (() => {
        const studentRegs = registrations.filter((record) => record.application_type === "STUDENT");
        const coachRegs = registrations.filter((record) => record.application_type === "COACH");
        const byType = regTypeFilter === "STUDENT" ? studentRegs : regTypeFilter === "COACH" ? coachRegs : registrations;
        const normalize = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^\w/, (char) => char.toUpperCase());
        const statuses = Array.from(new Set(registrations.map((record) => record.status))).sort();
        const query = registrationSearch.trim().toLowerCase();
        const visible = byType.filter((record) =>
          (!registrationStatus || record.status === registrationStatus) &&
          (!query || record.full_name.toLowerCase().includes(query) || record.application_id.toLowerCase().includes(query)));
        return (
          <section className="admin-review" aria-labelledby="admin-review-heading">
            <header className="admin-review-banner">
              <div><h2 id="admin-review-heading">Registration review</h2><p>Review student and coach applications, statuses, and duplicate flags.</p></div>
              {!loading && !registrationLoadFailed && <span>{visible.length} of {registrations.length} shown</span>}
            </header>
            <div className="admin-review-toolbar">
              <div className="admin-review-switch" role="group" aria-label="Applicant type">
                {([{ key: "ALL", label: "All", count: registrations.length }, { key: "STUDENT", label: "Students", count: studentRegs.length }, { key: "COACH", label: "Coaches", count: coachRegs.length }] as const)
                  .map((option) => <button key={option.key} type="button" aria-pressed={regTypeFilter === option.key} onClick={() => setRegTypeFilter(option.key)}>{option.label} ({option.count})</button>)}
              </div>
              <label>Search applicants<input type="search" placeholder="Name or application ID" value={registrationSearch} onChange={(e) => setRegistrationSearch(e.target.value)} /></label>
              <label>Status<select value={registrationStatus} onChange={(e) => setRegistrationStatus(e.target.value)}>
                <option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{normalize(status)}</option>)}
              </select></label>
            </div>
            {loading ? <p className="admin-review-empty" role="status">Loading registrations...</p>
              : registrationLoadFailed ? <p className="admin-review-empty" role="status">Registrations couldn&apos;t be loaded. Use Refresh Data to try again.</p>
              : visible.length === 0 ? <div className="admin-review-empty">
                <p>{registrations.length ? "No applications match these filters." : "No registration applications yet."}</p>
                {registrations.length > 0 && <button type="button" className="admin-review-secondary" onClick={() => {
                  setRegistrationSearch(""); setRegistrationStatus(""); setRegTypeFilter("ALL");
                }}>Clear filters</button>}
              </div> : (
                <ul aria-label="Applications">
                  {visible.map((record) => (
                    <li key={record.application_id}>
                      <div className="admin-review-row">
                        <div>
                          <div className="admin-review-name"><strong>{record.full_name}</strong><span>{normalize(record.application_type)}</span></div>
                          <div className="admin-review-badges">
                            <span data-status={record.status}>{normalize(record.status)}</span>
                            {record.duplicate_flag && <span className="admin-review-flag">Possible duplicate</span>}
                          </div>
                        </div>
                        {record.status !== "APPROVED" && <div className="admin-review-actions">
                          <button type="button" disabled={reviewingRegistration} onClick={() => {
                            setError(null);
                            setRegistrationDecision({ id: record.application_id, name: record.full_name, decision: "CORRECTION_REQUIRED" });
                            reviewDialog.current?.showModal();
                          }}>Request correction</button>
                          <button type="button" className="admin-review-primary" disabled={reviewingRegistration} onClick={() => {
                            setError(null);
                            setRegistrationDecision({ id: record.application_id, name: record.full_name, decision: "APPROVED" });
                            reviewDialog.current?.showModal();
                          }}>Approve &amp; issue ID</button>
                        </div>}
                      </div>
                      <details>
                        <summary>Applicant details</summary>
                        <dl><div><dt>Application ID</dt><dd>{record.application_id}</dd></div>
                          <div><dt>Email</dt><dd>{record.google_email || "Not recorded"}</dd></div>
                          <div><dt>Mobile</dt><dd>{record.mobile || "Not recorded"}</dd></div>
                          <div><dt>Duplicate flag</dt><dd>{record.duplicate_flag ? "Flagged for review" : "Not flagged"}</dd></div>
                        </dl>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
            <dialog ref={reviewDialog} aria-labelledby="admin-review-confirm" onCancel={(event) => { if (reviewingRegistration) event.preventDefault(); }}
              onClose={() => setRegistrationDecision(null)}>
              <form onSubmit={async (event) => {
                event.preventDefault();
                if (!registrationDecision || reviewingRegistration) return;
                if (await handleVerifyRegistration(registrationDecision.id, registrationDecision.decision)) reviewDialog.current?.close();
              }}>
                <h3 id="admin-review-confirm">{registrationDecision?.decision === "APPROVED" ? "Approve and issue a permanent ID?" : "Request a correction?"}</h3>
                <p>{registrationDecision?.name}</p>
                {!!error && <p role="alert" className="admin-review-error">{error}</p>}
                <div className="admin-review-actions">
                  <button autoFocus type="button" disabled={reviewingRegistration} onClick={() => reviewDialog.current?.close()}>Cancel</button>
                  <button type="submit" className="admin-review-primary" disabled={reviewingRegistration || !registrationDecision}>
                    {reviewingRegistration ? "Saving..." : registrationDecision?.decision === "APPROVED" ? "Confirm approval" : "Confirm request"}
                  </button>
                </div>
              </form>
            </dialog>
          </section>
        );
      })()}

      {tab === "guardians" && (() => {
        const query = guardianSearch.trim().toLowerCase();
        const formatStatus = (status: AdminGuardianLinkItem["verification_status"]) => status[0] + status.slice(1).toLowerCase();
        const visible = guardians.filter((link) =>
          (!guardianFilter || guardianFilter === link.verification_status) &&
          (!query || link.guardian_name.toLowerCase().includes(query) || link.athlete_name.toLowerCase().includes(query)));
        const updateLink = async (event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          if (!guardianDecision || guardianSavingRef.current || loading) return;
          const current = guardians.find((link) => link.link_id === guardianDecision.id);
          if (!current || current.verification_status !== guardianDecision.previous) {
            setGuardianError("This link changed. Close this dialog and review the current status.");
            return;
          }
          guardianSavingRef.current = true;
          setGuardianSaving(true);
          setGuardianError("");
          setError(null);
          setNotice(null);
          try {
            await adminOpsApi.updateGuardianLink(token, guardianDecision.id, guardianDecision.next);
            setNotice(guardianDecision.next === "VERIFIED" ? "Guardian link verified." : "Guardian link revoked.");
            guardianDialog.current?.close();
            await refreshAll();
          } catch (err) {
            setGuardianError(err instanceof Error ? err.message : "Could not update the guardian link.");
          } finally {
            guardianSavingRef.current = false;
            setGuardianSaving(false);
          }
        };

        return (
          <section className="admin-review admin-guardian" aria-labelledby="admin-guardian-title">
            <header className="admin-guardian-banner">
              <div><h2 id="admin-guardian-title">Guardian links</h2><p>Review relationships and their verification status.</p></div>
              {!loading && !guardianLoadFailed && <span role="status">{visible.length} of {guardians.length} shown</span>}
            </header>
            <div className="admin-review-toolbar admin-guardian-filters">
              <label>Search guardian or athlete<input type="search" value={guardianSearch} placeholder="Search by name"
                onChange={(e) => setGuardianSearch(e.target.value)} /></label>
              <label>Verification status<select value={guardianFilter} onChange={(e) => setGuardianFilter(e.target.value as typeof guardianFilter)}>
                <option value="">All statuses</option><option value="PENDING">Pending</option><option value="VERIFIED">Verified</option><option value="REVOKED">Revoked</option>
              </select></label>
            </div>
            {loading ? <p className="admin-review-empty" role="status">Loading guardian links...</p>
              : guardianLoadFailed ? <p className="admin-review-empty" role="status">Guardian links couldn&apos;t be loaded. Use Refresh Data to try again.</p>
              : !visible.length ? <div className="admin-review-empty">
                <p>{guardians.length ? "No guardian links match these filters." : "No guardian links have been added yet."}</p>
                {guardians.length > 0 && <button type="button" onClick={() => { setGuardianSearch(""); setGuardianFilter(""); }}>Clear filters</button>}
              </div>
              : <ul aria-label="Guardian links">
                {visible.map((link) => (
                  <li key={link.link_id}>
                    <div className="admin-guardian-row">
                      <div><small>Guardian</small><strong>{link.guardian_name}</strong><small>{link.relationship || "Relationship not recorded"}</small></div>
                      <div><small>Athlete</small><strong>{link.athlete_name}</strong></div>
                      <span className="admin-guardian-status" data-status={link.verification_status}>{formatStatus(link.verification_status)}</span>
                      <button type="button" className={link.verification_status === "VERIFIED" ? "admin-guardian-danger" : "admin-review-primary"} disabled={guardianSaving}
                        onClick={() => {
                          setGuardianError("");
                          setGuardianDecision({ id: link.link_id, guardian: link.guardian_name, athlete: link.athlete_name, previous: link.verification_status,
                            next: link.verification_status === "VERIFIED" ? "REVOKED" : "VERIFIED" });
                          guardianDialog.current?.showModal();
                        }}>{link.verification_status === "VERIFIED" ? "Revoke link" : "Verify link"}</button>
                    </div>
                    <details><summary>Guardian contact</summary><dl><div><dt>Email address</dt><dd>{link.guardian_email || "Not recorded"}</dd></div></dl></details>
                  </li>
                ))}
              </ul>}
            <dialog ref={guardianDialog} aria-labelledby="admin-guardian-confirm"
              onCancel={(event) => { if (guardianSaving) event.preventDefault(); }} onClose={() => setGuardianDecision(null)}>
              <form onSubmit={updateLink}>
                <h3 id="admin-guardian-confirm">{guardianDecision?.next === "REVOKED" ? "Revoke guardian link?" : "Verify guardian link?"}</h3>
                {guardianDecision && <p>{guardianDecision.guardian} and {guardianDecision.athlete}</p>}
                <p>{guardianDecision?.next === "REVOKED" ? "The link will no longer be verified." : "The link will be marked verified."}</p>
                {guardianError && <p className="admin-review-error" role="alert">{guardianError}</p>}
                <div className="admin-review-actions">
                  <button type="button" autoFocus disabled={guardianSaving} onClick={() => guardianDialog.current?.close()}>Cancel</button>
                  <button type="submit" className={guardianDecision?.next === "REVOKED" ? "admin-guardian-danger" : "admin-review-primary"}
                    disabled={!guardianDecision || guardianSaving || loading}>{guardianSaving ? "Saving..." : guardianDecision?.next === "REVOKED" ? "Confirm revocation" : "Confirm verification"}</button>
                </div>
              </form>
            </dialog>
          </section>
        );
      })()}

      {(tab === "safety_league" || tab === "safeguarding") && (() => {
        const pretty = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
        const incidentViews = [
          { key: "review", label: "Needs review" },
          { key: "escalated", label: "With Super Admin" },
          { key: "resolved", label: "Resolved" },
        ] as const;
        const severityRank: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
        const incidentGroups: Record<typeof incidentView, SafetyIncidentItem[]> = { review: [], escalated: [], resolved: [] };
        for (const report of incidents) {
          const group = report.status === "RESOLVED" ? "resolved" : report.status === "ESCALATED_SUPER_ADMIN" ? "escalated" : "review";
          incidentGroups[group].push(report);
        }
        const visibleIncidents = incidentGroups[incidentView].sort((a,b) =>
          (incidentView === "review" ? (severityRank[b.severity] ?? 0) - (severityRank[a.severity] ?? 0) : 0) ||
          (b.created_at || "").localeCompare(a.created_at || ""));
        const selectedSeason = seasons.find((item) => item.season_id === teamForm.season_id);
        const selectedAcademy = academies.find((item) => item.academy_id === teamForm.academy_id);
        const validSeason = Boolean(seasonForm.season_code.trim() && seasonForm.name.trim() && seasonForm.start_date && seasonForm.end_date && seasonForm.start_date < seasonForm.end_date);
        const validTeam = Boolean(selectedSeason && selectedAcademy && teamForm.name.trim() && teamForm.category.trim());
        const runSafetyAction = async (key: string, action: () => Promise<unknown>, notice: string, fallback: string, fromDialog = false) => {
          if (safetyLeaguePending.current) return;
          safetyLeaguePending.current = true;
          setSafetyLeagueAction(key);
          setError(null);
          setNotice(null);
          setSafetyLeagueDialogError("");
          try {
            await action();
            if (fromDialog) safetyLeagueDialog.current?.close();
            setNotice(notice);
            await refreshAll();
          } catch (err) {
            const message = err instanceof Error ? err.message : fallback;
            if (fromDialog) setSafetyLeagueDialogError(message);
            else setError(message);
          } finally {
            safetyLeaguePending.current = false;
            setSafetyLeagueAction(null);
          }
        };
        const busy = safetyLeagueAction !== null;
        return (
          <div className="admin-review admin-safe-league">
            {tab === "safeguarding" && <section className="admin-incident-workspace" aria-labelledby="admin-safety-title">
              <header className="admin-incident-heading">
                <h3 id="admin-safety-title">Safety &amp; safeguarding</h3>
                <p>Review incident reports. Athlete information and report details stay hidden until you expand a report.</p>
              </header>
              {loading ? <p className="admin-incident-state" role="status">Loading incident reports...</p> :
                incidentListFailed ? <div className="admin-incident-state" role="status"><strong>Couldn&apos;t load incident reports</strong><p>Use Refresh Data to try again.</p></div> :
                !incidents.length ? <div className="admin-incident-state" role="status"><strong>No incident reports yet</strong><p>New safety and safeguarding reports will appear here for review.</p></div> : <>
                <nav className="admin-incident-nav" aria-label="Incident status">
                  {incidentViews.map(({key, label}) => <button key={key} className="admin-incident-filter" type="button"
                    aria-pressed={incidentView === key} aria-controls="admin-incident-records"
                    onClick={() => setIncidentView(key)}>
                    {label} <span>{incidentGroups[key].length}</span>
                  </button>)}
                </nav>
                <section id="admin-incident-records" aria-label="Incident reports">
                  {!visibleIncidents.length ? <div className="admin-incident-state" role="status">
                    <strong>{incidentView === "review" ? "Nothing waiting for your review" : incidentView === "escalated" ? "No reports with Super Admin" : "No resolved reports yet"}</strong>
                    <p>{incidentView === "review" ? "Use the other views to check escalated or resolved reports." : "Reports will appear here when they reach this status."}</p>
                  </div> : <ul className="admin-incident-list">{visibleIncidents.map((incident) => {
                    const escalate = incident.is_safeguarding && incident.severity === "CRITICAL";
                    const title = incident.is_safeguarding ? "Safeguarding report" : "Safety report";
                    const date = new Date(incident.created_at);
                    return <li key={incident.incident_id} className="admin-incident-row">
                      <div className="admin-incident-row-top">
                        <div>
                          <strong>{title}</strong>
                          <small>{pretty(incident.scope_type)}{Number.isFinite(date.getTime()) ? " / " + new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(date) : ""}</small>
                        </div>
                        <div className="admin-incident-badges">
                          <span data-severity={incident.severity}>{pretty(incident.severity)}</span>
                          <span>{incident.status === "ESCALATED_SUPER_ADMIN" ? "With Super Admin" : pretty(incident.status)}</span>
                        </div>
                        {incidentView === "review" && <button type="button" className="admin-review-primary" disabled={busy || loading}
                          onClick={() => {
                            setSafetyLeagueDialogError("");
                            setIncidentNote("");
                            setSafetyLeagueDecision({ type: "incident", id: incident.incident_id, name: title, previous: incident.status, next: escalate ? "ESCALATED_SUPER_ADMIN" : "RESOLVED" });
                            safetyLeagueDialog.current?.showModal();
                          }}>{escalate ? "Review escalation" : "Review resolution"}</button>}
                      </div>
                      <details><summary>Show confidential details</summary>
                        <dl><div><dt>Athlete ID</dt><dd>{incident.athlete_user_code}</dd></div>
                          <div className="admin-safe-wide"><dt>Reported details</dt><dd>{incident.description || "Not recorded"}</dd></div>
                          {incident.resolution_notes && <div className="admin-safe-wide"><dt>Review notes</dt><dd>{incident.resolution_notes}</dd></div>}</dl>
                      </details>
                    </li>;
                  })}</ul>}
                </section>
              </>}
            </section>}

            {tab === "safety_league" && <>
            <section className="admin-safe-setup" aria-labelledby="admin-league-setup-title">
              <header><h3 id="admin-league-setup-title">League setup</h3><p>Create seasons and teams separately from incident review.</p></header>
              <details><summary>Create a season</summary>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (!validSeason || loading) return;
                  void runSafetyAction("season", () => safeLeaApi.createSeason(token, { ...seasonForm, season_code: seasonForm.season_code.trim(), name: seasonForm.name.trim() }),
                    "League season created.", "Season creation failed.");
                }}>
                  <fieldset disabled={busy}>
                    <legend>Season details</legend>
                    <label>Season code<input required value={seasonForm.season_code} onChange={(e) => setSeasonForm((prev) => ({ ...prev, season_code: e.target.value }))} /></label>
                    <label>Season name<input required value={seasonForm.name} onChange={(e) => setSeasonForm((prev) => ({ ...prev, name: e.target.value }))} /></label>
                    <label>Start date<input type="date" required value={seasonForm.start_date} onChange={(e) => setSeasonForm((prev) => ({ ...prev, start_date: e.target.value }))} /></label>
                    <label>End date<input type="date" required min={seasonForm.start_date || undefined} value={seasonForm.end_date} onChange={(e) => setSeasonForm((prev) => ({ ...prev, end_date: e.target.value }))} /></label>
                  </fieldset>
                  <button className="admin-review-primary" type="submit" disabled={!validSeason || busy || loading}>{safetyLeagueAction === "season" ? "Creating..." : "Create season"}</button>
                </form>
              </details>
              <details><summary>Create an academy team</summary>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (!validTeam || loading) return;
                  void runSafetyAction("team", async () => {
                    await safeLeaApi.createTeam(token, { ...teamForm, name: teamForm.name.trim(), category: teamForm.category.trim(), coach_user_code: teamForm.coach_user_code.trim() || undefined });
                    setTeamForm((prev) => ({ ...prev, name: "", coach_user_code: "" }));
                  }, "Academy league team created.", "Team creation failed.");
                }}>
                  <fieldset disabled={busy}>
                    <legend>Team details</legend>
                    <label>Season<select required value={teamForm.season_id} disabled={!seasons.length}
                      onChange={(e) => setTeamForm((prev) => ({ ...prev, season_id: e.target.value }))}>
                      <option value="">Choose a season</option>{seasons.map((season) => <option key={season.season_id} value={season.season_id}>{season.season_code} - {season.name}</option>)}
                    </select>{selectedSeason && <small>{selectedSeason.name}</small>}</label>
                    <label>Academy<select required value={teamForm.academy_id} disabled={!academies.length}
                      onChange={(e) => setTeamForm((prev) => ({ ...prev, academy_id: e.target.value }))}>
                      <option value="">Choose an academy</option>{academies.map((academy) => <option key={academy.academy_id} value={academy.academy_id}>{academy.name}</option>)}
                    </select>{selectedAcademy && <small>{selectedAcademy.name}</small>}</label>
                    <label>Team name<input required value={teamForm.name} onChange={(e) => setTeamForm((prev) => ({ ...prev, name: e.target.value }))} /></label>
                    <label>Category<input required value={teamForm.category} onChange={(e) => setTeamForm((prev) => ({ ...prev, category: e.target.value }))} /></label>
                  </fieldset>
                  {(!seasons.length || !academies.length) && <p role="status">{seasonListFailed ? "Seasons could not be loaded. Use Refresh Data to try again." : "A season and an academy must be available before a team can be created."}</p>}
                  <button className="admin-review-primary" type="submit" disabled={!validTeam || busy || loading}>{safetyLeagueAction === "team" ? "Creating..." : "Create academy team"}</button>
                </form>
              </details>
            </section>

            <section className="admin-safe-teams" aria-labelledby="admin-league-team-list">
              <h3 id="admin-league-team-list">League teams ({teams.length})</h3>
              {loading ? <p className="admin-review-empty" role="status">Loading teams...</p>
                : teamListFailed ? <p className="admin-review-empty">Teams could not be loaded. Use Refresh Data to try again.</p>
                : !teams.length ? <p className="admin-review-empty">No league teams have been created yet.</p>
                : <ul>{teams.map((team) => <li key={team.team_id} className="admin-review-row">
                  <div><strong>{team.name} ({team.category})</strong>
                    <small>{[team.academy_name, team.season_name].filter(Boolean).join(" | ")}</small>
                    <div className="admin-review-badges"><span>{pretty(team.status)}</span></div></div>
                  {team.status !== "LOCKED" && <button type="button" className="admin-review-primary" disabled={busy} onClick={() => {
                    setSafetyLeagueDialogError("");
                    setSafetyLeagueDecision({ type: "roster", id: team.team_id, name: team.name });
                    safetyLeagueDialog.current?.showModal();
                  }}>Approve &amp; lock roster</button>}
                </li>)}</ul>}
            </section>
            </>}

            <dialog ref={safetyLeagueDialog} aria-labelledby="admin-safety-confirm" onCancel={(event) => { if (busy) event.preventDefault(); }}
              onClose={() => setSafetyLeagueDecision(null)}>
              <form onSubmit={(event) => {
                event.preventDefault();
                if (!safetyLeagueDecision || busy || loading) return;
                const decision = safetyLeagueDecision;
                if (decision.type === "roster") {
                  const team = teams.find((item) => item.team_id === decision.id);
                  if (!team || team.status === "LOCKED") { setSafetyLeagueDialogError("The roster is no longer available to lock. Refresh and review it again."); return; }
                  void runSafetyAction("decision", () => safeLeaApi.lockTeam(token, decision.id), "Roster approved and locked.", "Roster lock failed.", true);
                } else {
                  const record = incidents.find((item) => item.incident_id === decision.id);
                  if (!record || record.status === "RESOLVED" || record.status === "ESCALATED_SUPER_ADMIN" || record.status !== decision.previous || (record.is_safeguarding && record.severity === "CRITICAL" ? "ESCALATED_SUPER_ADMIN" : "RESOLVED") !== decision.next) {
                    setSafetyLeagueDialogError("The report has changed. Close this dialog and review the current status."); return;
                  }
                  const note = incidentNote.trim();
                  if (note.length < 3) { setSafetyLeagueDialogError("Enter a review note of at least 3 characters."); return; }
                  void runSafetyAction("decision", () => safeLeaApi.actionIncident(token, decision.id, { status: decision.next, resolution_notes: note }),
                    decision.next === "RESOLVED" ? "Incident marked resolved." : "Incident escalated to Super Admin.", "Incident action failed.", true);
                }
              }}>
                <h3 id="admin-safety-confirm">{safetyLeagueDecision?.type === "roster" ? "Approve and lock this roster?"
                  : safetyLeagueDecision?.next === "ESCALATED_SUPER_ADMIN" ? "Escalate to Super Admin?" : "Mark this incident resolved?"}</h3>
                {safetyLeagueDecision && <p>{safetyLeagueDecision.name}</p>}
                {safetyLeagueDecision?.type === "incident" && <label className="admin-incident-note">
                  {safetyLeagueDecision.next === "ESCALATED_SUPER_ADMIN" ? "Reason for escalation" : "Resolution note"}
                  <textarea required minLength={3} maxLength={1000} rows={3} disabled={busy} value={incidentNote}
                    onChange={(event) => setIncidentNote(event.target.value)} />
                </label>}
                {safetyLeagueDialogError && <p className="admin-review-error" role="alert">{safetyLeagueDialogError}</p>}
                <div className="admin-review-actions">
                  <button autoFocus type="button" disabled={busy} onClick={() => safetyLeagueDialog.current?.close()}>Cancel</button>
                  <button type="submit" disabled={busy || loading || !safetyLeagueDecision} className="admin-review-primary">{busy ? "Saving..." : "Confirm"}</button>
                </div>
              </form>
            </dialog>
          </div>
        );
      })()}

      {tab === "events" && (() => {
        const label = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
        const dateTime = (raw: string) => {
          const iso = /(?:Z|[+-]\d\d:\d\d)$/.test(raw) ? raw : raw + "Z";
          const date = new Date(iso);
          return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(date) : "Not set";
        };
        const panes = [
          { key: "schedule", title: "Schedule" },
          { key: "qr", title: "Venue QR" },
          { key: "results", title: "Results & protests" },
          { key: "byoc", title: "Coach requests" },
        ] as const;
        const status = (failed: boolean, empty: string) => <p className="admin-events-empty" role="status">{loading ? "Loading..." : failed ? "Could not load. Use Refresh Data to try again." : empty}</p>;
        const badge = (value: string) => <span className="admin-events-badge" data-status={value}>{label(value)}</span>;
        const pending = Boolean(eventAction) || loading;
        return <section className="admin-events" aria-labelledby="admin-events-title">
          <header className="admin-events-head"><h3 id="admin-events-title">Competition operations</h3>
            <p>Schedule events, issue external registration QR codes, and review competition records.</p>
          </header>
          <nav className="admin-events-nav" aria-label="Competition operations">
            {panes.map(({ key, title }) => <button key={key} type="button" aria-pressed={eventPane === key} aria-controls="admin-events-panel"
              onClick={() => {setEventPane(key); setError(null); setNotice(null);}}>{title}</button>)}
          </nav>
          <section id="admin-events-panel" aria-labelledby="admin-events-panel-title" className="admin-events-panel">
            {eventPane === "schedule" && <div className="admin-events-split">
              <div><h4 id="admin-events-panel-title">Schedule a competition</h4>
                <p className="admin-events-caption">Enter the event details and both times in IST. Scheduling does not publish the event.</p>
                {adminHas(user, ["events.manage"]) && <form className="admin-events-form" onSubmit={handleCreateCompetition}>
                  <label>Event code<input required minLength={3} maxLength={64} placeholder="e.g. IRSSPL-OPEN-26"
                    value={compForm.event_code} onChange={(e) => setCompForm({ ...compForm, event_code: e.target.value })} /></label>
                  <label>Event title<input required minLength={3} maxLength={200} value={compForm.title} onChange={(e) => setCompForm({ ...compForm, title: e.target.value })} /></label>
                  <label className="admin-events-wide">Venue<input required minLength={3} maxLength={200} value={compForm.venue} onChange={(e) => setCompForm({ ...compForm, venue: e.target.value })} /></label>
                  <label>Starts (IST)<input required type="datetime-local" value={compForm.starts_at} onChange={(e) => setCompForm({ ...compForm, starts_at: e.target.value })} /></label>
                  <label>Ends (IST)<input required type="datetime-local" min={compForm.starts_at || undefined} value={compForm.ends_at} onChange={(e) => setCompForm({ ...compForm, ends_at: e.target.value })} /></label>
                  <footer className="admin-events-wide"><button type="submit" disabled={pending}>{eventAction === "schedule" ? "Scheduling..." : "Schedule competition"}</button></footer>
                </form>}
              </div>
              <section aria-label="Scheduled competitions"><h4>Competition schedule</h4>
                {loading || dashboardFailures.events || !competitions.length ? status(dashboardFailures.events, "No competitions scheduled yet.") :
                  <ul className="admin-events-list">{competitions.map((c) => <li key={c.event_id}>
                    <div><strong>{c.title}</strong><small>{c.event_code} / {c.venue}</small><small>{dateTime(c.starts_at)} IST</small></div>
                    <div className="admin-events-actions">{badge(c.status)}
                    {c.status !== "PUBLISHED" && c.status !== "CANCELLED" && adminHas(user, ["events.manage"]) &&
                      (c.event_tier !== "MAJOR" || c.status === "APPROVED" || user.role === "SUPER_ADMIN") &&
                      <button type="button" disabled={pending} onClick={() => void runEventAction("publish", () => evtResApi.publishCompetition(token, c.event_id), "Event published.")}>Publish event</button>}</div>
                  </li>)}</ul>}
              </section>
            </div>}
            {eventPane === "qr" && <div className="admin-events-split">
              <div><h4 id="admin-events-panel-title">External venue QR</h4>
                <p className="admin-events-caption">Generate a spot-registration link for visiting athletes or coaches.</p>
                {adminHas(user, ["events.external_qr.manage", "events.manage"]) && <form className="admin-events-form" onSubmit={handleCreateVenueQr}>
                  {competitions.length > 0 && <label className="admin-events-wide">Fill from scheduled competition
                    <select value="" onChange={(e) => {
                      const event = competitions.find((item) => item.event_id === e.target.value);
                      if (event) setQrForm({ ...qrForm, event_code: event.event_code, event_title: event.title });
                    }}>
                      <option value="">Choose a competition to fill in code and title</option>
                      {competitions.map((event) => <option key={event.event_id} value={event.event_id}>{event.title} ({event.event_code})</option>)}
                    </select></label>}
                  <label>Event code<input required minLength={3} maxLength={64} value={qrForm.event_code} onChange={(e) => setQrForm({ ...qrForm, event_code: e.target.value })} /></label>
                  <label>Event title<input required minLength={3} maxLength={200} value={qrForm.event_title} onChange={(e) => setQrForm({ ...qrForm, event_title: e.target.value })} /></label>
                  <label className="admin-events-wide">Participant type<select value={qrForm.participant_type} onChange={(e) =>
                    setQrForm({ ...qrForm, participant_type: e.target.value as "EXTERNAL_ATHLETE" | "EXTERNAL_COACH" })}>
                    <option value="EXTERNAL_ATHLETE">External athlete</option><option value="EXTERNAL_COACH">External coach</option>
                  </select></label>
                  <footer className="admin-events-wide"><button type="submit" disabled={issuingQr || pending}>{issuingQr ? "Issuing..." : "Issue venue QR"}</button><small>Expires after 24 hours</small></footer>
                </form>}
                {issuedQr && <div className="admin-events-issued">
                  <QrMatrixSvg value={typeof window === "undefined" ? issuedQr.spot_register_url : new URL(issuedQr.spot_register_url, window.location.origin).href}
                    size={116} label={"Venue QR for " + issuedQr.event_code} />
                  <div><strong>QR ready for {issuedQr.event_title}</strong><small>{label(issuedQr.participant_type)}</small>
                    <div className="admin-events-actions">
                      <a href={issuedQr.spot_register_url} target="_blank" rel="noreferrer">Open registration</a>
                      <button type="button" onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(new URL(issuedQr.spot_register_url, window.location.origin).href);
                          setNotice("Registration link copied.");
                        } catch { setError("Could not copy the link. Open registration and copy the address instead."); }
                      }}>Copy link</button>
                    </div>
                  </div>
                </div>}
              </div>
              <section aria-label="Previously issued QR codes"><h4>Issued codes</h4>
                {loading || eventReadFailures.qr || !venueQrs.length ? status(eventReadFailures.qr, "No venue QR codes issued yet.") :
                  <ul className="admin-events-list">{venueQrs.map((q) => <li key={q.qr_id}>
                    <div><strong>{q.event_title}</strong><small>{q.event_code} / {label(q.participant_type)}</small><small>Expires {dateTime(q.expires_at)} IST</small></div>{badge(q.status)}
                  </li>)}</ul>}
              </section>
            </div>}
            {eventPane === "results" && <>
              <h4 id="admin-events-panel-title">Results &amp; protests</h4>
              <div className="admin-events-split">
                <section aria-label="Competition results"><h5>Race results</h5>
                  {loading || dashboardFailures.results || !results.length ? status(dashboardFailures.results, "No results recorded yet.") :
                    <ul className="admin-events-list">{results.map((r) => <li key={r.result_id}>
                      <div><strong>#{r.position} {r.athlete_name}</strong>
                        <small>{r.athlete_code} / {r.category} / {(r.official_time_ms / 1000).toFixed(3)} s</small></div>
                      <div className="admin-events-actions">{badge(r.result_status)}
                        {!r.qualification_confirmed && adminHas(user, ["results.verify"]) && <button type="button" disabled={pending}
                          onClick={() => void runEventAction("result", () => adminOpsApi.confirmResult(token, r.result_id), "Result confirmed.")}>Confirm result</button>}</div>
                    </li>)}</ul>}
                </section>
                <section aria-label="Protest queue"><h5>Protest queue</h5>
                  {loading || eventReadFailures.protests || !protests.length ? status(eventReadFailures.protests, "No protests submitted.") :
                    <ul className="admin-events-list">{protests.map((pt) => <li key={pt.protest_id}>
                      <div><strong>{pt.submitted_by_user_code}</strong><small>{pt.reason}</small></div>
                      <div className="admin-events-actions">{badge(pt.status)}
                        {pt.status === "SUBMITTED" && adminHas(user, ["protests.review"]) && <button type="button" disabled={pending}
                          onClick={() => void runEventAction("protest", () => evtResApi.decideProtest(token, pt.protest_id, { status: "ACCEPTED", resolution_note: "Reviewed by Admin" }), "Protest accepted.")}>Accept protest</button>}</div>
                    </li>)}</ul>}
                </section>
              </div>
            </>}
            {eventPane === "byoc" && <>
              <h4 id="admin-events-panel-title">Bring Your Own Coach requests</h4>
              <p className="admin-events-caption">Review coach associations submitted for competitions.</p>
              {loading || eventReadFailures.byoc || !byocRequests.length ? status(eventReadFailures.byoc, "No coach requests submitted yet.") :
                <ul className="admin-events-list">{byocRequests.map((b) => <li key={b.entry_id}>
                  <div><strong>{b.event_code} / {b.category}</strong><small>Athlete {b.athlete_user_code} / Coach {b.coach_user_code}</small></div>
                  <div className="admin-events-actions">{badge(b.byoc_status)}
                    {b.byoc_status === "PENDING_COACH" && adminHas(user, ["events.byoc.manage"]) && <>
                      <button type="button" disabled={pending} onClick={() => void runEventAction("coach", () => evtResApi.decideByocRequest(token, b.entry_id, "COACH_CONFIRMED"), "Coach request approved.")}>Approve</button>
                      <button type="button" className="admin-events-secondary" disabled={pending} onClick={() => void runEventAction("coach", () => evtResApi.decideByocRequest(token, b.entry_id, "DECLINED"), "Coach request declined.")}>Decline</button>
                    </>}</div>
                </li>)}</ul>}
            </>}
          </section>
        </section>;
      })()}

      {tab === "membership" && <AdminMembershipDirectory records={memberships} loading={loading} loadFailed={membershipsFailed} user={user} token={token} onRefresh={refreshAll} />}

      {tab === "payment_review" && (

          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E7D9D0",
              borderRadius: 14,
              padding: 16,
              display: "grid",
              gap: 10,
            }}
          >
            <strong>Admin 4 — Membership Payment Verification Queue</strong>
            {paymentQueue.length === 0 ? (
              <div style={{ fontSize: "0.84rem", color: "#785747" }}>
                No payment verification items in queue.
              </div>
            ) : (
              paymentQueue.map((pq) => (
                <div
                  key={pq.payment_id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#FCF8F5",
                  }}
                >
                  <div style={{ fontSize: "0.84rem" }}>
                    <strong>
                      {pq.invoice_number || pq.invoice_id} · {pq.user_code || pq.person_email}
                    </strong>
                    <div>
                      Ref: {pq.transaction_ref} · {pq.method} · {pq.currency}{" "}
                      {(pq.amount_minor / 100).toFixed(2)} · Status: <strong>{pq.status}</strong>
                      {pq.duplicate_warning ? " · ⚠ Duplicate attempt" : ""}
                    </div>
                  </div>
                  {pq.status === "PENDING_VERIFICATION" && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        style={btnStyle}
                        onClick={() =>
                          void bilFinSpnApi
                            .verifyPaymentDecision(token, pq.payment_id, {
                              decision: "VERIFY",
                              remarks: "Verified by Admin 4",
                            })
                            .then(() => refreshAll())
                        }
                      >
                        Verify Payment
                      </button>
                      <button
                        type="button"
                        style={{ ...btnStyle, background: "#5F1D00", color: "#FFFFFF" }}
                        onClick={() =>
                          void bilFinSpnApi
                            .verifyPaymentDecision(token, pq.payment_id, {
                              decision: "REQUEST_INFO",
                              remarks: "Please upload clear transaction proof",
                            })
                            .then(() => refreshAll())
                        }
                      >
                        Request Info
                      </button>
                      <button
                        type="button"
                        style={{ ...btnStyle, background: "#9B1C1C", color: "#FFFFFF" }}
                        onClick={() =>
                          void bilFinSpnApi
                            .verifyPaymentDecision(token, pq.payment_id, {
                              decision: "REJECT",
                              remarks: "Transaction proof invalid",
                            })
                            .then(() => refreshAll())
                        }
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
      )}

      {tab === "finance" && <FinanceWorkspace user={user} token={token} invoices={invoices} refunds={refunds} reconcile={reconcile} loading={loading} failures={dashboardFailures} onRefresh={refreshAll} />}

      {tab === "cms_prv_off" && <AdminBusinessWorkspace user={user} token={token} view={businessView} onView={setBusinessView}
        loading={loading} sponsors={sponsors} contracts={contracts} privacy={privacyReqs} conflicts={syncConflicts} files={storedFiles}
        failures={{...businessFailures, privacy: dashboardFailures.privacy}} onRefresh={refreshAll} />}

      {tab === "my_work" && (() => {
        const permissions = Object.keys(user.permissions ?? {}).map(describeAdminPermission);
        const query = permissionSearch.trim().toLowerCase();
        const areas = [...ADMIN_PERMISSION_AREAS.map((area) => area.title), "Other permissions"]
          .map((title) => ({ title, permissions: permissions.filter((permission) => permission.area === title).sort((a, b) => a.label.localeCompare(b.label)) }))
          .filter((area) => area.permissions.length > 0);
        const largest = areas.reduce<typeof areas[number] | undefined>((best, area) =>
          !best || area.permissions.length > best.permissions.length ? area : best, undefined);
        const selected = areas.find((area) => area.title === permissionArea) ?? largest;
        const visible = query
          ? permissions.filter((permission) => [permission.label, permission.code, permission.area].some((value) => value.toLowerCase().includes(query)))
            .sort((a, b) => a.area.localeCompare(b.area) || a.label.localeCompare(b.label))
          : selected?.permissions ?? [];
        const chooseArea = (title: string) => { setPermissionArea(title); setPermissionSearch(""); };
        return (
          <section className="admin-work-access" aria-labelledby="admin-work-title">
            <header className="admin-work-titlebar">
              <div><h2 id="admin-work-title">Permission directory</h2><p>Browse your access by work area.</p></div>
              <div className="admin-work-meta"><span>{permissions.length} {permissions.length === 1 ? "permission" : "permissions"}</span>
                <span className="admin-work-status" data-status={user.status}>{user.status.toLowerCase().replace(/_/g, " ")}</span></div>
            </header>
            {permissions.length === 0 ? <p className="admin-work-empty">No individual permissions are listed for this account.</p> : (
              <div className="admin-work-directory">
                <aside aria-label="Work areas" className="admin-work-area-list">
                  <h3>Work areas</h3>
                  {areas.map((area) => <button type="button" key={area.title} aria-pressed={!query && selected?.title === area.title}
                    onClick={() => chooseArea(area.title)}><span>{area.title}</span><small>{area.permissions.length}</small></button>)}
                </aside>
                <div className="admin-work-results">
                  <div className="admin-work-toolbar">
                    <label className="admin-work-mobile-area">Work area
                      <select value={query ? "" : selected?.title ?? ""} onChange={(e) => chooseArea(e.target.value)}>
                        {query && <option value="">Searching all areas</option>}
                        {areas.map((area) => <option value={area.title} key={area.title}>{area.title} ({area.permissions.length})</option>)}
                      </select>
                    </label>
                    <label className="admin-work-search">Search all permissions
                      <input type="search" value={permissionSearch} placeholder="Name, work area, or code"
                        onChange={(e) => setPermissionSearch(e.target.value)} />
                    </label>
                    <label className="admin-work-codes"><input type="checkbox" checked={showPermissionCodes}
                      onChange={(e) => setShowPermissionCodes(e.target.checked)} /> Show codes</label>
                  </div>
                  <header className="admin-work-result-heading">
                    <h3>{query ? "Search results" : selected?.title}</h3>
                    <span role="status">{visible.length} {visible.length === 1 ? "permission" : "permissions"}</span>
                  </header>
                  {visible.length ? <ul aria-label="Visible permissions">{visible.map((permission) => <li key={permission.code}>
                    <div><strong>{permission.label}</strong>{query && <small>{permission.area}</small>}</div>
                    {showPermissionCodes && <code>{permission.code}</code>}
                  </li>)}</ul> : <p className="admin-work-empty">No permissions match this search.</p>}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {tab === "support" && <AdminSupportQueue token={token} refreshSignal={supportRefresh} />}
      {tab === "security" && <section className="admin-security" aria-label="Admin account security"><MemberSecurityPanel user={user} token={token} refreshSignal={securityRefresh} /></section>}
    </div>
  );
}

export default function AdminPortalPage() {
  return (
    <ProtectedPortalGate
      portalName="IRSSPL Central Admin Portal"
      roleLabel="CENTRAL ADMIN"
      expectedRole="ADMIN"
      subtitle="Sign in with your Admin User ID or email and password."
      navItems={TABS}
      getNavItems={getAdminNavItems}
      defaultNavKey="overview"
    >
      {(user, token, activeTab, setActiveNavKey) => (
        <AdminWorkspace user={user} token={token} activeTab={activeTab as TabKey} onSwitchTab={(next) => setActiveNavKey(next)} />
      )}
    </ProtectedPortalGate>
  );
}

