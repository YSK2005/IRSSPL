"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminOpsApi,
  bilFinSpnApi,
  evtResApi,
  fetchApiHealth,
  getApiBaseUrl,
  safeLeaApi,
  superAdminApi,
  type AcademyItem,
  type AdminAccountItem,
  type AuditLogItem,
  type AuthUser,
  type CategoryTemplateItem,
  type CompetitionItem,
  type CriticalApprovalItem,
  type FeePlanItem,
  type HealthResponse,
  type MasterSettingItem,
  type PricingPolicies,
  type RulebookItem,
  type SafetyIncidentItem,
  type SponsorContractItem,
  type SuperAdminOverview,
} from "@irsspl/shared";
import { ProtectedPortalGate } from "@irsspl/ui";

type TabKey =
  | "overview"
  | "academies"
  | "admins"
  | "fees"
  | "rulebooks"
  | "settings"
  | "governance"
  | "approvals"
  | "audit";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Executive Dashboard & Governance" },
  { key: "academies", label: "Create Academies & Master Data" },
  { key: "admins", label: "Admin Accounts & Permissions" },
  { key: "fees", label: "Pricing & Fee Management" },
  { key: "rulebooks", label: "Rulebooks, Scoring & Eligibility" },
  { key: "settings", label: "Master Settings" },
  { key: "governance", label: "Templates, Events & Sponsors" },
  { key: "approvals", label: "Critical Results & Approvals" },
  { key: "audit", label: "Audit & Launch Control" },
];

const secondaryBtnStyle: React.CSSProperties = {
  padding: "9px 16px",
  borderRadius: 999,
  border: "1px solid #E66B35",
  background: "#FFFFFF",
  color: "#5F1D00",
  fontWeight: 700,
  fontSize: "0.84rem",
  cursor: "pointer",
};

function SuperAdminAcademies({ token, entries, loading, loadFailed, onRefresh }: {
  token: string;
  entries: AcademyItem[];
  loading: boolean;
  loadFailed: boolean;
  onRefresh: () => Promise<void>;
}) {
  const blank = { code: "", name: "", address: "", city: "", district: "", state: "", pin_code: "", capacity: "" };
  const [form, setForm] = useState(blank);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"ALL" | AcademyItem["status"]>("ALL");
  const [showForm, setShowForm] = useState(false);
  const [target, setTarget] = useState<AcademyItem | null>(null);
  const [notice, setNotice] = useState("");
  const [issue, setIssue] = useState("");
  const [dialogIssue, setDialogIssue] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const term = query.trim().toLowerCase();
  const visible = entries.filter((item) =>
    (filter === "ALL" || item.status === filter) &&
    (!term || [item.name, item.code, item.city, item.district, item.state].some((value) => value.toLowerCase().includes(term))));
  const location = (item: AcademyItem) => [item.city, item.district, item.state]
    .filter((value, i, list) => value && list.findIndex((entry) => entry?.toLowerCase() === value.toLowerCase()) === i).join(", ");

  useEffect(() => { if (showForm) codeInput.current?.focus(); }, [showForm]);

  async function run(action: () => Promise<void>, onError: (message: string) => void) {
    if (pending.current || loading || loadFailed) return;
    pending.current = true;
    setSaving(true);
    setNotice("");
    onError("");
    try {
      await action();
      await onRefresh();
    } catch (error) {
      onError(error instanceof Error ? error.message : "The academy change could not be saved.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = { code: form.code.trim().toUpperCase(), name: form.name.trim(), address: form.address.trim(), city: form.city.trim(),
      district: form.district.trim(), state: form.state.trim(), pin_code: form.pin_code.trim(), capacity: Number(form.capacity) };
    if (payload.code.length < 3 || payload.name.length < 3 || payload.address.length < 4 ||
      [payload.city,payload.district,payload.state].some((value) => value.length < 2) ||
      payload.pin_code.length < 4 || !Number.isInteger(payload.capacity) || payload.capacity < 10 || payload.capacity > 10000) {
      setIssue("Complete the academy details and enter a whole-number capacity from 10 to 10,000.");
      return;
    }
    if (entries.some((item) => item.code.toUpperCase() === payload.code)) {
      setIssue("That academy code is already in use.");
      codeInput.current?.focus();
      return;
    }
    void run(async () => {
      const created = await superAdminApi.createAcademy(token, payload);
      setNotice(created.code + " added to the academy directory.");
      setForm(blank);
      setShowForm(false);
      setFilter("ALL");
      setQuery("");
      heading.current?.focus({preventScroll:true});
    }, setIssue);
  }
  function changeStatus(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return;
    const current = entries.find((item) => item.academy_id === target.academy_id);
    if (!current || current.status !== target.status) {
      setDialogIssue("This academy has changed. Close this dialog and review its current status.");
      return;
    }
    const next = current.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    void run(async () => {
      await superAdminApi.updateAcademyStatus(token, current.academy_id, next);
      setNotice(current.name + (next === "INACTIVE" ? " deactivated." : " reactivated."));
      dialog.current?.close();
      heading.current?.focus({preventScroll:true});
    }, setDialogIssue);
  }

  return <section className="sa-academy-workspace" aria-labelledby="sa-academy-title">
    <header className="sa-academy-heading">
      <div><h3 id="sa-academy-title" tabIndex={-1} ref={heading}>Academy directory</h3>
        <p>Create academies and manage which locations appear in active listings.</p></div>
      <button type="button" ref={newButton} aria-expanded={showForm} aria-controls={showForm ? "sa-academy-form" : undefined}
        disabled={loading || loadFailed || saving}
        onClick={() => {setShowForm(!showForm); setIssue("");}}> {showForm ? "Hide form" : "New academy"}</button>
    </header>
    {showForm && <form id="sa-academy-form" onSubmit={create}>
      <fieldset disabled={saving || loading}>
        <legend>Academy details</legend>
        <label>Academy code<input required minLength={3} maxLength={32} ref={codeInput} placeholder="e.g. ACAD-PUN-01" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></label>
        <label>Academy name<input required minLength={3} maxLength={160} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Capacity (skaters)<input required type="number" min={10} max={10000} step={1} placeholder="e.g. 120" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></label>
      </fieldset>
      <fieldset disabled={saving || loading}>
        <legend>Location</legend>
        <label className="sa-academy-full">Street address<input required minLength={4} maxLength={500} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
        <label>City<input required minLength={2} maxLength={80} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
        <label>District<input required minLength={2} maxLength={80} value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} /></label>
        <label>State<input required minLength={2} maxLength={80} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></label>
        <label>Postal / PIN code<input required minLength={4} maxLength={16} value={form.pin_code} onChange={(e) => setForm({ ...form, pin_code: e.target.value })} /></label>
      </fieldset>
      {issue && <p className="sa-academy-error" role="alert">{issue}</p>}
      <footer>
        <button type="submit" disabled={saving || loading || loadFailed}>{saving ? "Saving..." : "Create academy"}</button>
        <button className="sa-academy-secondary" type="button" disabled={saving} onClick={() => {setShowForm(false);setIssue("");newButton.current?.focus();}}>Back to directory</button>
      </footer>
    </form>}
    {notice && <p role="status" className="sa-academy-state">{notice}</p>}
    {loading ? <p className="sa-academy-state" role="status">Loading academies...</p> :
      loadFailed ? <p className="sa-academy-state" role="status">Could not load the academy directory. Use Refresh Data to try again.</p> :
      !entries.length ? <p className="sa-academy-state" role="status">No academies yet. Select New academy to add a location.</p> : <>
      <div className="sa-academy-filters">
        <label>Find an academy<input type="search" placeholder="Name, code, or location" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <label>Academy status<select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
        </select></label>
      </div>
      <p className="sa-academy-count" role="status">{visible.length} of {entries.length} academies</p>
      {!visible.length ? <p className="sa-academy-state">No academies match your filters.</p> : <ul>
        {visible.map((item) => <li key={item.academy_id} className="sa-academy-row">
          <div><strong>{item.name}</strong><small>{item.code}{location(item) ? " / " + location(item) : ""}</small></div>
          <div className="sa-academy-meta"><span>{new Intl.NumberFormat("en-IN").format(item.capacity)} skaters</span>
            <span className="sa-academy-status" data-status={item.status}>{item.status === "ACTIVE" ? "Active" : "Inactive"}</span></div>
          <button type="button" className="sa-academy-secondary" disabled={saving}
            onClick={() => {setTarget(item);setDialogIssue("");dialog.current?.showModal();}}>
            {item.status === "ACTIVE" ? "Deactivate" : "Reactivate"}</button>
        </li>)}
      </ul>}
    </>}
    <dialog ref={dialog} aria-labelledby="sa-academy-confirm" onCancel={(event) => {if (pending.current) event.preventDefault();}}
      onClose={(event) => {if (!event.currentTarget.open) {setTarget(null);setDialogIssue("");}}}>
      <form onSubmit={changeStatus}>
        <h4 id="sa-academy-confirm">{target?.status === "ACTIVE" ? "Deactivate this academy?" : "Reactivate this academy?"}</h4>
        {target && <p><strong>{target.name}</strong> ({target.code})</p>}
        <p>{target?.status === "ACTIVE"
          ? "This will hide the academy from the public directory and active academy pickers. It will not delete the academy record."
          : "This will return the academy to the public directory and active academy pickers."}</p>
        {dialogIssue && <p className="sa-academy-error" role="alert">{dialogIssue}</p>}
        <footer>
          <button type="button" className="sa-academy-secondary" autoFocus disabled={saving} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className={target?.status === "ACTIVE" ? "sa-academy-danger" : undefined} disabled={saving || loading || !target}>{saving ? "Saving..." : target?.status === "ACTIVE" ? "Confirm deactivation" : "Confirm reactivation"}</button>
        </footer>
      </form>
    </dialog>
  </section>;
}

const ADMIN_STARTER_GRANTS = [
  { label: "Academy & membership", permissions: ["registration.review", "academy.ops", "admin.tasks.manage"] },
  { label: "Competition & league", permissions: ["events.manage", "results.verify", "admin.tasks.manage"] },
  { label: "Finance & accounting", permissions: ["finance.routine", "admin.tasks.manage"] },
  { label: "Business, support & compliance", permissions: ["admin.tasks.manage"] },
];

const ADMIN_GRANT_OPTIONS = [
  { code: "registration.review", label: "Review registrations" },
  { code: "admin.tasks.manage", label: "Manage the central task queue" },
  { code: "academy.ops", label: "Academies, batches & transfers" },
  { code: "events.manage", label: "Manage competitions" },
  { code: "results.verify", label: "Verify results" },
  { code: "finance.routine", label: "Routine invoices, payments & refunds" },
];

function SuperAdminAccounts({ token, accounts, loading, loadFailed, onRefresh }: {
  token: string;
  accounts: AdminAccountItem[];
  loading: boolean;
  loadFailed: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState({ full_name: "", email: "", permissions: [] as string[] });
  const [preset, setPreset] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const [review, setReview] = useState<typeof draft | null>(null);
  const [created, setCreated] = useState<{userCode: string; setup: string | null} | null>(null);
  const pending = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const openForm = useRef<HTMLButtonElement>(null);
  const term = query.trim().toLowerCase();
  const matching = accounts.filter((account) =>
    !term || [account.full_name, account.email, account.user_code, ...Object.keys(account.permissions ?? {})].some((value) => value?.toLowerCase().includes(term)));
  const pretty = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const grantLabel = (code: string) => ADMIN_GRANT_OPTIONS.find((g) => g.code === code)?.label || code;
  useEffect(() => { if (showForm) nameInput.current?.focus(); }, [showForm]);

  function reviewAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending.current || loading || loadFailed) return;
    const name = draft.full_name.trim();
    const email = draft.email.trim();
    if (name.length < 2 || !email) { setIssue("Enter a name and email address."); return; }
    setIssue("");
    setReview({ full_name: name, email, permissions: [...draft.permissions] });
    dialog.current?.showModal();
  }
  async function createAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!review || pending.current || loading || loadFailed) return;
    pending.current = true;
    setBusy(true);
    setIssue("");
    try {
      const result = await superAdminApi.createAdmin(token, review);
      setCreated({userCode: result.user_code, setup: result.password_setup_token || result.setup_token || null});
      setDraft({full_name:"",email:"",permissions:[]});
      setPreset(null);
      setQuery("");
      setShowForm(false);
      dialog.current?.close();
      heading.current?.focus({preventScroll:true});
      await onRefresh();
    } catch (error) {
      setIssue(error instanceof Error ? error.message : "Could not create the account.");
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  return <section className="sa-admin-directory" aria-labelledby="sa-admin-directory-title">
    <header className="sa-admin-directory-head">
      <div><h3 id="sa-admin-directory-title" ref={heading} tabIndex={-1}>Admin accounts &amp; permissions</h3>
        <p>Review existing access or create an account with a specific set of grants.</p></div>
      <button type="button" ref={openForm} disabled={busy || loading || loadFailed} aria-expanded={showForm} onClick={() => {setShowForm(!showForm);setIssue("");}}>
        {showForm ? "Hide form" : "New admin account"}
      </button>
    </header>
    {created && <section className="sa-admin-setup" aria-label="New account setup">
      <strong>Admin account {created.userCode} created</strong>
      {created.setup ? <details><summary>Show password setup token</summary>
        <p>Keep this token private. Provide it only to the intended recipient through a secure channel.</p><code>{created.setup}</code>
      </details> : <p>The server did not return a setup token.</p>}
      <button className="sa-admin-secondary" type="button" onClick={() => setCreated(null)}>Dismiss</button>
    </section>}
    {showForm && <form className="sa-admin-form" onSubmit={reviewAccount}>
      <fieldset disabled={busy}>
        <legend>Account details</legend>
        <label>Full name<input required minLength={2} maxLength={160} ref={nameInput} value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} /></label>
        <label>Email<input required type="email" maxLength={255} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
      </fieldset>
      <fieldset disabled={busy} className="sa-admin-grants">
        <legend>Choose access</legend>
        <p>These presets are starter grants, not full role assignments. Review the exact permissions before creating the account.</p>
        <div className="sa-admin-presets" aria-label="Starter permission presets">
          {ADMIN_STARTER_GRANTS.map((group,index) => <button key={group.label} type="button" aria-pressed={preset === index} className="sa-admin-secondary"
            onClick={() => {setPreset(index);setDraft({ ...draft, permissions: [...group.permissions] });}}>{group.label}</button>)}
        </div>
        <div className="sa-admin-checks">
          {ADMIN_GRANT_OPTIONS.map(({code,label}) => <label key={code}>
            <input type="checkbox" checked={draft.permissions.includes(code)} onChange={(e) => {
              setPreset(null);
              setDraft({ ...draft, permissions: e.target.checked ? [...draft.permissions, code] : draft.permissions.filter((p) => p !== code) });
            }} />
            <span>{label}<small><code>{code}</code></small></span>
          </label>)}
        </div>
        <p role="status">{draft.permissions.length} selected</p>
        {draft.permissions.includes("admin.tasks.manage") && <p className="sa-admin-warning">Central task queue access spans departments. Leave it unchecked if the account should not manage that queue.</p>}
      </fieldset>
      {issue && !review && <p className="sa-admin-error" role="alert">{issue}</p>}
      <footer><button type="submit" disabled={busy || loading || loadFailed}>Review account</button>
        <button type="button" className="sa-admin-secondary" disabled={busy} onClick={() => {setShowForm(false);openForm.current?.focus();}}>Back to directory</button>
      </footer>
    </form>}
    {loading ? <p className="sa-admin-state" role="status">Loading admin accounts...</p> : loadFailed ?
      <p className="sa-admin-state" role="status">Could not load admin accounts. Use Refresh Data to try again.</p> : !accounts.length ?
        <p className="sa-admin-state" role="status">No admin accounts yet.</p> : <>
        <label className="sa-admin-search">Find an admin<input type="search" placeholder="Name, email, user ID, or permission code" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <p className="sa-admin-count" role="status">{matching.length} of {accounts.length} admin accounts</p>
        {!matching.length ? <p className="sa-admin-state">No accounts match your search.</p> : <ul className="sa-admin-accounts">
          {matching.map((account) => {
            const grants = Object.keys(account.permissions ?? {}).sort();
            return <li key={account.account_id}>
              <div className="sa-admin-row-head">
                <div><strong>{account.full_name}</strong><small>{account.user_code}{account.email ? " / " + account.email : ""}</small></div>
                <div className="sa-admin-badges">
                  <span>{pretty(account.status)}</span><span>MFA {account.mfa_enabled ? "enabled" : "not enabled"}</span>
                </div>
              </div>
              <details><summary>Permissions ({grants.length})</summary>
                {grants.length ? <ul className="sa-admin-permission-list">{grants.map((code) => <li key={code}><code>{code}</code></li>)}</ul> : <p>No permissions assigned.</p>}
              </details>
            </li>;
          })}
        </ul>}
      </>}
    <dialog ref={dialog} aria-labelledby="sa-admin-review-title"
      onClose={(event) => {if (!event.currentTarget.open) {setReview(null);setIssue("");}}}
      onCancel={(event) => {if (pending.current) event.preventDefault();}}>
      <form onSubmit={createAccount}>
        <h4 id="sa-admin-review-title">Create this admin account?</h4>
        {review && <>
          <p><strong>{review.full_name}</strong> ({review.email})</p>
          {review.permissions.length ? <ul>{review.permissions.map((code) => <li key={code}>{grantLabel(code)} <code>{code}</code></li>)}</ul> : <p>No permissions will be granted.</p>}
        </>}
        {issue && <p className="sa-admin-error" role="alert">{issue}</p>}
        <footer><button type="button" className="sa-admin-secondary" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={busy || loading || !review}>{busy ? "Creating..." : "Create admin account"}</button></footer>
      </form>
    </dialog>
  </section>;
}

const FEE_CATEGORIES = [
  ["STUDENT_MEMBERSHIP","Student membership"],["COACH_MEMBERSHIP","Coach membership"],["TRAINING_BATCH","Academy training"],
  ["PERSONAL_COACHING","Personal coaching"],["COMPETITION_ENTRY","Competition entry"],["EXTERNAL_PARTICIPANT","External participant"],
  ["CAMP_WORKSHOP","Camp or workshop"],["PHYSICAL_ID_CARD","Physical ID card"],["SPONSORSHIP_PACKAGE","Sponsorship"],
  ["DISCOUNT_SCHOLARSHIP","Discount or scholarship"],["LATE_PAYMENT_FEE","Late payment charge"],
] as const;
const FEE_CYCLES = [["ANNUAL","Annual"],["MONTHLY","Monthly"],["ONE_TIME","One time"],["PER_EVENT","Per event"],["PER_SESSION","Per session"]] as const;
function feeMoney(minor: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN",{style:"currency",currency:/^[A-Z]{3}$/.test(currency) ? currency : "INR"}).format(minor/100);
}
function feeMinor(value: string) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2,"0"));
  return minor <= 100_000_000 ? minor : null;
}
function PricingPolicyFields({ value, disabled, onReview }: { value: PricingPolicies; disabled: boolean; onReview: (value: PricingPolicies) => void }) {
  const [mode, setMode] = useState(value.late_payment.late_fee_type);
  const [issue, setIssue] = useState("");
  const late = value.late_payment;
  const discounts = value.discounts_scholarships;
  const refund = value.refund_policy;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    const n = (key: string) => Number(text(key));
    const processing = feeMinor(text("processing"));
    const lateValue = mode === "FIXED" ? feeMinor(text("late_value")) : text("late_value") ? n("late_value") : null;
    if (processing === null || lateValue === null || !Number.isFinite(lateValue) || (mode === "PERCENT" && (lateValue < 0 || lateValue > 100))) {
      setIssue("Check the fee amounts. Use up to two decimal places for rupees and 0–100 for percentages.");
      return;
    }
    setIssue("");
    onReview({
      discounts_scholarships:{...discounts,sibling_discount_pct:n("sibling"),merit_scholarship_pct:n("merit"),max_discount_cap_pct:n("cap")},
      late_payment:{...late,grace_period_days:n("grace"),late_fee_type:mode,late_fee_value:lateValue},
      refund_policy:{...refund,full_refund_before_days:n("full_days"),partial_refund_pct:n("partial"),processing_fee_minor:processing},
    });
  }
  return <form className="sa-fees-policy-form" onSubmit={submit}>
    <fieldset disabled={disabled}><legend>Discounts &amp; scholarships</legend>
      <label>Sibling discount (%)<input name="sibling" type="number" min={0} max={100} required defaultValue={discounts.sibling_discount_pct} /></label>
      <label>Merit scholarship (%)<input name="merit" type="number" min={0} max={100} required defaultValue={discounts.merit_scholarship_pct} /></label>
      <label>Maximum discount (%)<input name="cap" type="number" min={0} max={100} required defaultValue={discounts.max_discount_cap_pct} /></label>
    </fieldset>
    <fieldset disabled={disabled}><legend>Late payment</legend>
      <label>Grace period (days)<input name="grace" type="number" min={0} required defaultValue={late.grace_period_days} /></label>
      <label>Late fee type<select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
        <option value="FIXED">Fixed amount</option><option value="PERCENT">Percentage</option>
      </select></label>
      <label>{mode === "FIXED" ? "Late fee in rupees (INR)" : "Late fee (%)"}
        <input key={mode} name="late_value" type={mode === "PERCENT" ? "number" : "text"} min={mode === "PERCENT" ? 0 : undefined}
          max={mode === "PERCENT" ? 100 : undefined} step={mode === "PERCENT" ? "any" : undefined} inputMode="decimal" required
          defaultValue={mode === late.late_fee_type ? (mode === "FIXED" ? (late.late_fee_value / 100).toFixed(2) : late.late_fee_value) : ""} />
      </label>
    </fieldset>
    <fieldset disabled={disabled}><legend>Refunds</legend>
      <label>Full refund window (days before)<input name="full_days" type="number" min={0} required defaultValue={refund.full_refund_before_days} /></label>
      <label>Partial refund (%)<input name="partial" type="number" min={0} max={100} required defaultValue={refund.partial_refund_pct} /></label>
      <label>Processing fee in rupees (INR)<input name="processing" inputMode="decimal" required defaultValue={(refund.processing_fee_minor/100).toFixed(2)} /></label>
    </fieldset>
    {issue && <p role="alert" className="sa-fees-error">{issue}</p>}
    <footer><button type="submit" disabled={disabled}>Review policy changes</button></footer>
  </form>;
}

function SuperAdminFees({ token, plans, academies, policies, loading, plansFailed, academyUnavailable, onRefresh }: {
  token:string; plans:FeePlanItem[]; academies:AcademyItem[]; policies:PricingPolicies|null; loading:boolean;
  plansFailed:boolean; academyUnavailable:boolean; onRefresh:()=>Promise<void>;
}) {
  const blank = { code:"",title:"",category:"STUDENT_MEMBERSHIP",cycle:"ANNUAL",scope:"",amount:"",start:"",end:"",notes:"" };
  const [view,setView]=useState<"plans"|"policies">("plans");
  const [editor,setEditor]=useState<"new"|FeePlanItem|null>(null);
  const [form,setForm]=useState(blank);
  const [query,setQuery]=useState("");
  const [issue,setIssue]=useState("");
  const [modalIssue,setModalIssue]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [decision,setDecision]=useState<{kind:"toggle";plan:FeePlanItem}|{kind:"policy";value:PricingPolicies;original:PricingPolicies}|null>(null);
  const lock=useRef(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const editorForm=useRef<HTMLFormElement>(null);
  useEffect(()=>{if (editor && view==="plans") editorForm.current?.focus();},[editor,view]);
  const date=(text:string)=>text ? new Date(text).toISOString() : null;
  const cycleLabel=(value:string)=>FEE_CYCLES.find(([key])=>key===value)?.[1] ?? value;
  const categoryLabel=(value:string)=>FEE_CATEGORIES.find(([key])=>key===value)?.[1] ?? value.replace(/_/g," ").toLowerCase();
  const term=query.trim().toLowerCase();
  const visible=plans.filter((plan)=>!term || [plan.plan_code,plan.title,plan.academy_name,plan.academy_code].some((value)=>value?.toLowerCase().includes(term)));
  const edit=editor !== "new" ? editor : null;
  const currency=edit?.currency ?? "INR";
  function open(plan:FeePlanItem|"new") {
    setEditor(plan); setIssue(""); setNotice("");
    setForm(plan==="new" ? blank : {code:plan.plan_code,title:plan.title,category:plan.applies_to,cycle:plan.billing_cycle,
      scope:plan.academy_id ?? "",amount:(plan.amount_minor/100).toFixed(2),start:plan.effective_from?.slice(0,10) ?? "",end:plan.effective_to?.slice(0,10) ?? "",notes:plan.notes ?? ""});
  }
  function review(next:NonNullable<typeof decision>) {
    setDecision(next);setModalIssue("");setNotice("");dialog.current?.showModal();
  }
  async function run(action:()=>Promise<void>, onError:(value:string)=>void) {
    if(loading || lock.current) return;
    lock.current=true;setBusy(true);onError("");setNotice("");
    try {await action();await onRefresh();}
    catch(error){onError(error instanceof Error ? error.message : "Could not save pricing changes.");}
    finally{lock.current=false;setBusy(false);}
  }
  function savePlan(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!editor || plansFailed || academyUnavailable) return;
    const amount=feeMinor(form.amount.trim());
    if(amount===null || (editor==="new" && (form.code.trim().length<3 || form.title.trim().length<3))) {
      setIssue("Enter a plan code and title, and an amount up to 10,00,000 with at most two decimals.");return;
    }
    const start=form.start ? (edit?.effective_from?.slice(0,10)===form.start ? edit.effective_from : date(form.start)) : edit?.effective_from ?? null;
    const end=form.end ? (edit?.effective_to?.slice(0,10)===form.end ? edit.effective_to : date(form.end)) : null;
    if(start && end && Date.parse(end)<Date.parse(start)){setIssue("The end date cannot be before the start date.");return;}
    void run(async()=>{
      if(editor==="new"){
        const plan=await superAdminApi.createFeePlan(token,{plan_code:form.code.trim(),title:form.title.trim(),applies_to:form.category,billing_cycle:form.cycle,currency,
          amount_minor:amount,academy_id:form.scope || null,effective_from:start,effective_to:end,notes:form.notes.trim()});
        setNotice("Fee plan " + plan.plan_code + " created.");
      } else {
        await superAdminApi.updateFeePlan(token,editor.fee_plan_id,{amount_minor:amount,academy_id:form.scope || null,clear_academy:!form.scope,
          effective_from:start,effective_to:end,clear_effective_to:!form.end,notes:form.notes.trim()});
        setNotice("Fee plan updated.");
      }
      setEditor(null);
      heading.current?.focus({preventScroll:true});
    },setIssue);
  }
  function confirm(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();if(!decision)return;
    void run(async()=>{
      if(decision.kind==="policy"){
        if(!policies || JSON.stringify(policies)!==JSON.stringify(decision.original))throw new Error("The saved policies changed. Close this dialog and review the current values again.");
        await superAdminApi.updatePricingPolicies(token,decision.value);
        setNotice("Pricing policies updated.");
      } else {
        const current=plans.find((plan)=>plan.fee_plan_id===decision.plan.fee_plan_id);
        if(!current || current.is_active!==decision.plan.is_active)throw new Error("This fee plan changed. Refresh the list and review it again.");
        await superAdminApi.toggleFeePlan(token,current.fee_plan_id,!current.is_active);
        setNotice(current.is_active ? "Fee plan disabled." : "Fee plan enabled.");
      }
      dialog.current?.close();
      heading.current?.focus({preventScroll:true});
    },setModalIssue);
  }
  return <section className="sa-fees" aria-labelledby="sa-fees-title">
    <header><h3 id="sa-fees-title" ref={heading} tabIndex={-1}>Pricing &amp; fees</h3><p>Manage individual fee plans and the league-wide policies that apply to them.</p></header>
    <nav aria-label="Pricing views">
      <button type="button" aria-pressed={view==="plans"} onClick={()=>{setView("plans");setNotice("");}}>Fee plans</button>
      <button type="button" aria-pressed={view==="policies"} onClick={()=>{setView("policies");setNotice("");}}>Pricing policies</button>
    </nav>
    {notice && <p className="sa-fees-state" role="status">{notice}</p>}
    {view==="plans" ? <section className="sa-fees-view" aria-labelledby="sa-fee-plans-title">
      <div className="sa-fees-title-row"><h4 id="sa-fee-plans-title">Fee plans</h4><button type="button" disabled={busy || loading || plansFailed || academyUnavailable} onClick={()=>open("new")}>New fee plan</button></div>
      {academyUnavailable && !loading && <p className="sa-fees-state" role="status">Academy scope couldn&apos;t be loaded. Refresh Data before creating or editing a plan.</p>}
      {editor && <form className="sa-fees-editor" tabIndex={-1} ref={editorForm} aria-label={edit ? "Edit fee plan" : "New fee plan"} onSubmit={savePlan}>
        <fieldset disabled={busy || loading || academyUnavailable}><legend>{edit ? "Edit " + edit.plan_code : "New fee plan"}</legend>
          {!edit && <>
            <label>Plan code<input required minLength={3} maxLength={48} value={form.code} onChange={(e)=>setForm({...form,code:e.target.value})} /></label>
            <label>Plan title<input required minLength={3} maxLength={160} value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})} /></label>
            <label>Category<select value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})}>{FEE_CATEGORIES.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
            <label>Billing cycle<select value={form.cycle} onChange={(e)=>setForm({...form,cycle:e.target.value})}>{FEE_CYCLES.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          </>}
          <label>{currency==="INR" ? "Price in rupees (INR)" : "Price (" + currency + ")"}<input required inputMode="decimal" placeholder="e.g. 2500.00" value={form.amount} onChange={(e)=>setForm({...form,amount:e.target.value})} /></label>
          <label>Academy scope<select value={form.scope} onChange={(e)=>setForm({...form,scope:e.target.value})}>
            <option value="">All academies (global)</option>
            {edit?.academy_id && !academies.some((academy)=>academy.academy_id===edit.academy_id) && <option value={edit.academy_id}>{edit.academy_name || edit.academy_code || "Current academy (unavailable)"}</option>}
            {academies.map((academy)=><option key={academy.academy_id} value={academy.academy_id}>{academy.name}</option>)}
          </select></label>
          <label>Effective from (optional)<input type="date" value={form.start} onChange={(e)=>setForm({...form,start:e.target.value})} /></label>
          <label>Effective until (optional)<input type="date" min={form.start || undefined} value={form.end} onChange={(e)=>setForm({...form,end:e.target.value})} /></label>
          <label className="sa-fees-full">Notes (optional)<input maxLength={255} value={form.notes} onChange={(e)=>setForm({...form,notes:e.target.value})} /></label>
        </fieldset>
        {edit && <p>Leaving the start date blank keeps the existing start date.</p>}
        {issue && <p className="sa-fees-error" role="alert">{issue}</p>}
        <footer><button type="submit" disabled={busy || loading || academyUnavailable}>{edit ? "Save fee plan" : "Create fee plan"}</button>
          <button type="button" className="sa-fees-secondary" disabled={busy} onClick={()=>{setEditor(null);setIssue("");}}>Cancel</button></footer>
      </form>}
      {!loading && !plansFailed && plans.length>0 && <label className="sa-fees-search">Find fee plans<input type="search" placeholder="Code, name, or academy" value={query} onChange={(e)=>setQuery(e.target.value)} /></label>}
      {loading || plansFailed || !visible.length ? <p className="sa-fees-state" role="status">{loading ? "Loading fee plans..." : plansFailed ? "Could not load fee plans. Use Refresh Data to try again." : plans.length ? "No matching fee plans." : "No fee plans yet."}</p> :
        <ul>{visible.map((plan)=><li key={plan.fee_plan_id} className="sa-fees-row">
          <div><strong>{plan.title}</strong><small>{[plan.plan_code,categoryLabel(plan.applies_to),plan.academy_name || plan.academy_code || "Global"].join(" / ")}</small>
            {(plan.effective_from || plan.effective_to) && <small>{plan.effective_from ? "From "+plan.effective_from.slice(0,10) : "No start date"}{plan.effective_to ? " to "+plan.effective_to.slice(0,10) : ""}</small>}
          </div>
          <div className="sa-fees-amount"><strong>{feeMoney(plan.amount_minor,plan.currency)}</strong><small>{cycleLabel(plan.billing_cycle)} / {plan.is_active ? "Active" : "Inactive"}</small></div>
          <div className="sa-fees-actions"><button type="button" className="sa-fees-secondary" disabled={busy || academyUnavailable} onClick={()=>open(plan)}>Edit price &amp; dates</button>
            <button type="button" className="sa-fees-secondary" disabled={busy} onClick={()=>review({kind:"toggle",plan})}>{plan.is_active ? "Disable" : "Enable"}</button></div>
        </li>)}</ul>}
    </section> : <section className="sa-fees-view" aria-labelledby="sa-fee-policy-title">
      <h4 id="sa-fee-policy-title">League-wide pricing policies</h4>
      {loading || !policies ? <p className="sa-fees-state" role="status">{loading ? "Loading pricing policies..." : "Could not load the saved policies. Refresh Data before editing."}</p> :
        <PricingPolicyFields key={JSON.stringify(policies)} value={policies} disabled={busy} onReview={(value)=>review({kind:"policy",value,original:policies})} />}
    </section>}
    <dialog ref={dialog} aria-labelledby="sa-fee-confirm-title" onCancel={(e)=>{if(lock.current)e.preventDefault();}}
      onClose={(e)=>{if(!e.currentTarget.open){setDecision(null);setModalIssue("");}}}>
      <form onSubmit={confirm}>
        <h4 id="sa-fee-confirm-title">{decision?.kind==="policy" ? "Save league-wide pricing policies?" : decision?.plan.is_active ? "Disable this fee plan?" : "Enable this fee plan?"}</h4>
        {decision?.kind==="policy" ? <dl className="sa-fees-review">
          <div><dt>Sibling / scholarship / discount cap</dt><dd>{decision.value.discounts_scholarships.sibling_discount_pct}% / {decision.value.discounts_scholarships.merit_scholarship_pct}% / {decision.value.discounts_scholarships.max_discount_cap_pct}%</dd></div>
          <div><dt>Late fee / grace period</dt><dd>{decision.value.late_payment.late_fee_type==="FIXED" ? feeMoney(decision.value.late_payment.late_fee_value) : decision.value.late_payment.late_fee_value+"%"} / {decision.value.late_payment.grace_period_days} days</dd></div>
          <div><dt>Full refund window / partial refund / processing fee</dt><dd>{decision.value.refund_policy.full_refund_before_days} days / {decision.value.refund_policy.partial_refund_pct}% / {feeMoney(decision.value.refund_policy.processing_fee_minor)}</dd></div>
        </dl> : decision && <p>{decision.plan.title} ({decision.plan.plan_code})</p>}
        {modalIssue && <p className="sa-fees-error" role="alert">{modalIssue}</p>}
        <footer><button type="button" className="sa-fees-secondary" autoFocus disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={busy || loading || !decision}>{busy ? "Saving..." : "Confirm change"}</button></footer>
      </form>
    </dialog>
  </section>;
}

function SuperAdminRulebooks({token, entries, loading, loadFailed, onRefresh}: {
  token:string;entries:RulebookItem[];loading:boolean;loadFailed:boolean;onRefresh:()=>Promise<void>;
}) {
  const empty = {version:"",title:"",discipline:"SPEED_TRACK",points:"10"};
  const [form,setForm]=useState(empty);
  const [draftOpen,setDraftOpen]=useState(false);
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("ALL");
  const [target,setTarget]=useState<RulebookItem|null>(null);
  const [notice,setNotice]=useState("");
  const [issue,setIssue]=useState("");
  const [dialogIssue,setDialogIssue]=useState("");
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const versionInput=useRef<HTMLInputElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const disciplines={SPEED_TRACK:"Speed track",SLALOM:"Slalom",ROAD:"Road",ALL:"All disciplines"} as Record<string,string>;
  const pretty=(value:string)=>value.toLowerCase().replace(/_/g," ").replace(/^./,(c)=>c.toUpperCase());
  const discipline=(value:string)=>disciplines[value] ?? pretty(value);
  const points=(item:RulebookItem)=>typeof item.scoring_rules?.first_place_points==="number" ? item.scoring_rules.first_place_points : null;
  const search=query.trim().toLowerCase();
  const visible=entries.filter((entry)=>(filter==="ALL"||entry.status===filter)&&
    [entry.title,entry.version_code,discipline(entry.discipline)].some((value)=>value.toLowerCase().includes(search)));
  const earlier=target ? entries.filter((entry)=>entry.status==="PUBLISHED"&&entry.discipline===target.discipline&&entry.rule_version_id!==target.rule_version_id) : [];
  useEffect(()=>{if(draftOpen)versionInput.current?.focus();},[draftOpen]);
  async function commit(action:()=>Promise<void>, onError:(value:string)=>void) {
    if(loading||loadFailed||pending.current)return;
    pending.current=true;setBusy(true);setNotice("");onError("");
    try {await action();await onRefresh();}
    catch(error){onError(error instanceof Error ? error.message : "Could not save the rulebook.");}
    finally {pending.current=false;setBusy(false);}
  }
  function createDraft(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const version_code=form.version.trim().toUpperCase(), title=form.title.trim(), value=Number(form.points);
    if(version_code.length<3 || title.length<3 || !form.points.trim() || !Number.isSafeInteger(value) || value<0){
      setIssue("Enter a version and title of at least 3 characters, and a non-negative whole number of points.");return;
    }
    if(entries.some((entry)=>entry.version_code.toUpperCase()===version_code)){setIssue("This version code already exists.");return;}
    void commit(async()=>{
      const created=await superAdminApi.createRulebook(token,{version_code,title,discipline:form.discipline,scoring_rules:{first_place_points:value}});
      setNotice(created.version_code+" saved as a draft. It is not published.");
      setForm(empty);setDraftOpen(false);setQuery("");setFilter("DRAFT");
      heading.current?.focus({preventScroll:true});
    },setIssue);
  }
  function publish(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!target)return;
    const current=entries.find((item)=>item.rule_version_id===target.rule_version_id);
    if(!current||current.status!==target.status||current.status==="PUBLISHED"){setDialogIssue("This rulebook changed. Close this dialog and review its current status.");return;}
    void commit(async()=>{
      await superAdminApi.publishRulebook(token,current.rule_version_id);
      dialog.current?.close();setFilter("PUBLISHED");setQuery("");
      setNotice(current.version_code+" published.");
      heading.current?.focus({preventScroll:true});
    },setDialogIssue);
  }
  return <section className="sa-rulebooks" aria-labelledby="sa-rulebooks-title">
    <header className="sa-rule-head">
      <div><h3 id="sa-rulebooks-title" ref={heading} tabIndex={-1}>Rulebook versions</h3><p>Review scoring settings, prepare drafts, and publish rulebook versions by discipline.</p></div>
      <button type="button" aria-expanded={draftOpen} disabled={busy||loading||loadFailed}
        onClick={()=>{setDraftOpen(!draftOpen);setIssue("");}}>{draftOpen ? "Hide draft form" : "New rulebook draft"}</button>
    </header>
    {notice && <p className="sa-rule-state" role="status">{notice}</p>}
    {draftOpen && <form className="sa-rule-form" onSubmit={createDraft}>
      <fieldset disabled={busy||loading}>
        <legend>Draft details</legend>
        <label>Version code<input ref={versionInput} required minLength={3} maxLength={32} placeholder="e.g. RB-2026.2" value={form.version} onChange={(e)=>setForm({...form,version:e.target.value})} /></label>
        <label>Rulebook title<input required minLength={3} maxLength={160} value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})} /></label>
        <label>Discipline<select value={form.discipline} onChange={(e)=>setForm({...form,discipline:e.target.value})}>{Object.entries(disciplines).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label>First-place points<input required type="number" min={0} step={1} value={form.points} onChange={(e)=>setForm({...form,points:e.target.value})} /></label>
      </fieldset>
      {issue && <p role="alert" className="sa-rule-error">{issue}</p>}
      <footer><button type="submit" disabled={busy||loading||loadFailed}>{busy ? "Saving..." : "Save draft"}</button><small>Saving a draft does not change published rules.</small></footer>
    </form>}
    {loading ? <p className="sa-rule-state" role="status">Loading rulebooks...</p> :
      loadFailed ? <p className="sa-rule-state" role="status">Could not load rulebooks. Use Refresh Data to try again.</p> :
      !entries.length ? <p className="sa-rule-state" role="status">No rulebooks yet. Create a draft to get started.</p> : <>
      <div className="sa-rule-filters">
        <label>Find rulebooks<input type="search" placeholder="Version, title, or discipline" value={query} onChange={(e)=>setQuery(e.target.value)} /></label>
        <label>Status<select value={filter} onChange={(e)=>setFilter(e.target.value)}><option value="ALL">All versions</option>
          <option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></select></label>
      </div>
      <p className="sa-rule-count" role="status">{visible.length} of {entries.length} versions</p>
      {!visible.length ? <p className="sa-rule-state">No rulebooks match these filters.</p> : <ul>{visible.map((item)=><li key={item.rule_version_id}>
        <div className="sa-rule-row">
          <div><strong>{item.title}</strong><small>{item.version_code} / {discipline(item.discipline)}</small></div>
          <div className="sa-rule-meta"><span data-status={item.status}>{pretty(item.status)}</span>
            {item.effective_from && <small>Effective from {item.effective_from.slice(0,10)}</small>}</div>
          {item.status!=="PUBLISHED" && <button type="button" className="sa-rule-secondary" disabled={busy}
            onClick={()=>{setTarget(item);setDialogIssue("");dialog.current?.showModal();}}>
            {item.status==="ARCHIVED" ? "Review republish" : "Review publication"}</button>}
        </div>
        <details><summary>Scoring details</summary><p>{points(item)===null ? "First-place points are not specified for this version." : "First place: "+points(item)+" points"}</p></details>
      </li>)}</ul>}
    </>}
    <dialog ref={dialog} aria-labelledby="sa-rule-confirm" onCancel={(e)=>{if(pending.current)e.preventDefault();}}
      onClose={(e)=>{if(!e.currentTarget.open){setTarget(null);setDialogIssue("");}}}>
      <form onSubmit={publish}>
        <h4 id="sa-rule-confirm">{target?.status==="ARCHIVED" ? "Republish this rulebook?" : "Publish this rulebook?"}</h4>
        {target && <><p><strong>{target.title}</strong> ({target.version_code}) / {discipline(target.discipline)}</p>
          {points(target)!==null && <p>First-place points: {points(target)}</p>}
          <p>{earlier.length ? "This archives the currently published " + (earlier.length===1 ? "version: " : "versions: ") + earlier.map((item)=>item.version_code).join(", ") + "." : "This makes the selected version published for its discipline."}</p></>}
        {dialogIssue && <p role="alert" className="sa-rule-error">{dialogIssue}</p>}
        <footer><button className="sa-rule-secondary" type="button" autoFocus disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={!target||busy||loading||loadFailed}>{busy ? "Publishing..." : "Confirm publication"}</button></footer>
      </form>
    </dialog>
  </section>;
}

function SuperAdminSettings({token, entries, loading, loadFailed, onRefresh}: {
  token:string; entries:MasterSettingItem[]; loading:boolean; loadFailed:boolean; onRefresh:()=>Promise<void>;
}) {
  const ageKey="minor_age_threshold";
  const [query,setQuery]=useState("");
  const [editor,setEditor]=useState<"age"|"json"|null>(null);
  const [editing,setEditing]=useState<MasterSettingItem|null>(null);
  const [form,setForm]=useState({key:"",description:"",json:"{}",years:""});
  const [decision,setDecision]=useState<{key:string;description:string;value:Record<string,unknown>;before:MasterSettingItem|null}|null>(null);
  const [busy,setBusy]=useState(false);
  const [issue,setIssue]=useState("");
  const [dialogIssue,setDialogIssue]=useState("");
  const [notice,setNotice]=useState("");
  const pending=useRef(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const editHeading=useRef<HTMLHeadingElement>(null);
  const age=entries.find((entry)=>entry.setting_key===ageKey);
  const term=query.trim().toLowerCase();
  const visible=entries.filter((entry)=>[entry.setting_key,entry.description].some((value)=>value?.toLowerCase().includes(term)));
  const asJson=(value:Record<string,unknown>)=>JSON.stringify(value,null,2);
  const name=(key:string)=>key===ageKey?"Minor age threshold":key;
  useEffect(()=>{if(editor)editHeading.current?.focus();},[editor]);
  function open(current?:MasterSettingItem, useAge=false){
    setEditing(current??null);setIssue("");setNotice("");
    setEditor(useAge || current?.setting_key===ageKey ? "age" : "json");
    setForm({key:current?.setting_key??(useAge?ageKey:""),description:current?.description??(useAge?"Minor age threshold in years":""),
      json:current?asJson(current.setting_value):"{}",years:typeof current?.setting_value.years==="number"?String(current.setting_value.years):""});
  }
  function review(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!editor||loading||loadFailed||pending.current)return;
    const key=form.key.trim().toLowerCase();
    if(!key||key.length>64||/\//.test(key)){setIssue("Enter a setting key up to 64 characters without slashes.");return;}
    const current=entries.find((entry)=>entry.setting_key===key)??null;
    if(!editing&&current){setIssue("This key already exists. Open that setting to edit it.");return;}
    if(editing && (!current || editing.updated_at!==current.updated_at)){setIssue("The saved setting changed. Open it again to review the latest value.");return;}
    let value:Record<string,unknown>;
    if(editor==="age"){
      const years=Number(form.years);
      if(!form.years.trim()||!Number.isInteger(years)||years<1||years>120){setIssue("Enter a whole number between 1 and 120 years.");return;}
      value={...editing?.setting_value,years};
    } else {
      try {
        const parsed:unknown=JSON.parse(form.json);
        if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("Expected object");
        value=parsed as Record<string,unknown>;
      } catch {setIssue("Enter a valid JSON object, for example { \"enabled\": true }. Arrays and single values are not supported.");return;}
      if(key===ageKey){setIssue("Use the Minor age threshold editor for this setting.");return;}
    }
    setDecision({key,description:form.description.trim(),value,before:current});
    setIssue("");setDialogIssue("");
    dialog.current?.showModal();
  }
  async function save(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!decision||loading||loadFailed||pending.current)return;
    const current=entries.find((entry)=>entry.setting_key===decision.key)??null;
    if((current?.updated_at??null)!==(decision.before?.updated_at??null)){
      setDialogIssue("This setting changed while you were reviewing it. Close the dialog and open the latest version.");return;
    }
    pending.current=true;setBusy(true);setDialogIssue("");setNotice("");
    try{
      await superAdminApi.upsertSetting(token,decision.key,{setting_value:decision.value,description:decision.description});
      dialog.current?.close();setEditor(null);setQuery("");
      setNotice(name(decision.key)+" saved.");heading.current?.focus({preventScroll:true});await onRefresh();
    }catch(error){setDialogIssue(error instanceof Error ? error.message : "Could not save the setting.");}
    finally{pending.current=false;setBusy(false);}
  }

  return <section className="sa-settings" aria-labelledby="sa-settings-title">
    <header className="sa-settings-header">
      <div><h3 id="sa-settings-title" ref={heading} tabIndex={-1}>Master settings</h3><p>Review league configuration and confirm changes before saving.</p></div>
      <button type="button" className="sa-settings-secondary" disabled={busy||loading||loadFailed} onClick={()=>open()}>Add custom setting</button>
    </header>
    {notice && <p className="sa-settings-state" role="status">{notice}</p>}
    {loading ? <p className="sa-settings-state" role="status">Loading settings...</p> :
      loadFailed ? <p className="sa-settings-state" role="status">Couldn&apos;t load saved settings. Use Refresh Data before editing.</p> : <>
      <section className="sa-settings-highlight" aria-label="Common settings">
        <div><h4>Minor age threshold</h4><p>{typeof age?.setting_value.years==="number" ? "Saved value: " + age.setting_value.years + " years" : age ? "Saved value needs review" : "Not saved in Master Settings"}</p></div>
        <button type="button" disabled={busy} onClick={()=>open(age,true)}>{age ? "Edit age threshold" : "Set age threshold"}</button>
      </section>
      {editor && <form className="sa-settings-editor" onSubmit={review}>
        <h4 tabIndex={-1} ref={editHeading}>{editor==="age" ? "Minor age threshold" : editing ? "Edit custom setting" : "New custom setting"}</h4>
        <fieldset disabled={busy}>
          {editor==="age" ? <label>Age threshold (years)<input type="number" min={1} max={120} step={1} required value={form.years} onChange={(e)=>setForm({...form,years:e.target.value})}/></label> : <>
            <label>Setting key<input required maxLength={64} placeholder="e.g. league_display" readOnly={Boolean(editing)} value={form.key} onChange={(e)=>setForm({...form,key:e.target.value})}/></label>
            <label className="sa-settings-full">Value (JSON object)<textarea required rows={5} spellCheck={false} value={form.json} onChange={(e)=>setForm({...form,json:e.target.value})}/></label>
          </>}
          <label className="sa-settings-full">Description (optional)<input maxLength={255} value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})}/></label>
        </fieldset>
        {issue && <p role="alert" className="sa-settings-error">{issue}</p>}
        <footer><button type="submit" disabled={busy}>Review change</button>
          <button type="button" className="sa-settings-secondary" disabled={busy} onClick={()=>{setEditor(null);setIssue("");}}>Cancel</button></footer>
      </form>}
      <section className="sa-settings-directory" aria-labelledby="sa-settings-saved">
        <h4 id="sa-settings-saved">Saved settings</h4>
        {!entries.length ? <p className="sa-settings-state">No settings are saved here yet.</p> : <>
          <label className="sa-settings-search">Find a setting<input type="search" placeholder="Key or description" value={query} onChange={(e)=>setQuery(e.target.value)}/></label>
          {!visible.length ? <p className="sa-settings-state">No saved settings match your search.</p> :
            <ul>{visible.map((entry)=><li key={entry.setting_key}>
              <div className="sa-settings-row"><div><strong>{name(entry.setting_key)}</strong>
                {entry.description && <small>{entry.description}</small>}</div>
                <button type="button" className="sa-settings-secondary" disabled={busy} onClick={()=>open(entry)}>Edit setting</button></div>
              <details><summary>View stored value</summary><pre>{asJson(entry.setting_value)}</pre></details>
            </li>)}</ul>}
        </>}
      </section>
    </>}
    <dialog ref={dialog} aria-labelledby="sa-settings-confirm"
      onCancel={(e)=>{if(pending.current)e.preventDefault();}}
      onClose={(e)=>{if(!e.currentTarget.open){setDecision(null);setDialogIssue("");}}}>
      <form onSubmit={save}>
        <h4 id="sa-settings-confirm">{decision?.before ? "Save this setting change?" : "Create this setting?"}</h4>
        {decision && <><p><strong>{name(decision.key)}</strong></p>
          <div className="sa-settings-comparison">
            <div><strong>Current value</strong>{decision.before ? <pre>{asJson(decision.before.setting_value)}</pre> : <p>Not saved</p>}</div>
            <div><strong>Proposed value</strong><pre>{asJson(decision.value)}</pre></div>
          </div>
          {decision.description && <p>Proposed description: {decision.description}</p>}</>}
        {dialogIssue && <p role="alert" className="sa-settings-error">{dialogIssue}</p>}
        <footer><button type="button" className="sa-settings-secondary" autoFocus disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={busy||loading||loadFailed||!decision}>{busy?"Saving...":"Confirm save"}</button></footer>
      </form>
    </dialog>
  </section>;
}


type GovernanceDecision = { kind: "event" | "sponsor" | "case" | "period"; id: string; title: string };
function SuperAdminGovernance({token, templates, competitions, contracts, incidents, loading, onRefresh}: {
  token: string; templates: CategoryTemplateItem[] | null; competitions: CompetitionItem[] | null;
  contracts: SponsorContractItem[] | null; incidents: SafetyIncidentItem[] | null;
  loading: boolean; onRefresh: () => Promise<void>;
}) {
  const initial = {template_code:"",name:"",age_group:"U14",gender:"OPEN",skate_type:"INLINE",default_distance_m:"300",race_format:"HEAT"};
  const [form,setForm]=useState(initial);
  const [view,setView]=useState<"templates"|"events"|"sponsors"|"safety"|"finance">("templates");
  const [creating,setCreating]=useState(false);
  const [period,setPeriod]=useState("");
  const [note,setNote]=useState("");
  const [decision,setDecision]=useState<GovernanceDecision|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [dialogError,setDialogError]=useState("");
  const [notice,setNotice]=useState("");
  const dialog=useRef<HTMLDialogElement>(null);
  const pending=useRef(false);
  const sectionHeading=useRef<HTMLHeadingElement>(null);
  const major=(competitions??[]).filter(x=>x.event_tier==="MAJOR");
  const cases=(incidents??[]).filter(x=>x.is_safeguarding && x.status==="ESCALATED_SUPER_ADMIN");
  const needsApproval=(event:CompetitionItem)=>["SCHEDULED","DRAFT","PENDING_APPROVAL"].includes(event.status);
  const groups=[
    ["templates","Category templates",null],["events","Major events",competitions && major.filter(needsApproval).length],
    ["sponsors","Sponsor contracts",contracts && contracts.filter(x=>x.status==="REVIEW").length],
    ["safety","Safeguarding",incidents && cases.length],["finance","Financial periods",null],
  ] as const;
  const label=groups.find(x=>x[0]===view)?.[1];
  const choose=(item:GovernanceDecision)=>{
    if(pending.current||dialog.current?.open)return;
    setDecision(item);setNote("");setDialogError("");setNotice("");dialog.current?.showModal();
  };
  const statusText=(value:string)=>value.toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
  const actionLabel=decision?.kind==="period"?"Reopen period":decision?.kind==="case"?"Resolve case":decision?.kind==="event"?"Approve event":"Approve contract";
  const saveTemplate=async()=>{
    if(pending.current)return;
    setError("");setNotice("");
    const template_code=form.template_code.trim(), name=form.name.trim(), age_group=form.age_group.trim();
    const distance=Number(form.default_distance_m);
    if(template_code.length<3||name.length<3||age_group.length<2||!Number.isInteger(distance)||distance<50||distance>50000) {
      setError("Check the code, name, age group and distance (50 to 50,000 metres).");return;
    }
    if(templates?.some(x=>x.template_code.toLowerCase()===template_code.toLowerCase())){
      setError("A template already uses that code.");return;
    }
    pending.current=true;setBusy(true);
    try{
      await evtResApi.createCategoryTemplate(token,{template_code,name,age_group,
        default_distance_m:distance,gender:form.gender as "OPEN"|"MALE"|"FEMALE",skate_type:form.skate_type as "INLINE"|"QUAD",
        race_format:form.race_format as "TIME_TRIAL"|"SPRINT"|"HEAT"|"ELIMINATION"|"POINTS"|"RELAY"});
      setNotice("Category template created.");setCreating(false);setForm(initial);sectionHeading.current?.focus();await onRefresh();
    }catch(err){setError(err instanceof Error ? err.message : "Template could not be created.");}
    finally{pending.current=false;setBusy(false);}
  };
  const confirm=async()=>{
    if(!decision||pending.current||loading)return;
    setDialogError("");
    if(decision.kind==="case" && note.trim().length<3){setDialogError("Enter a resolution note before closing this case.");return;}
    pending.current=true;setBusy(true);
    try{
      if(decision.kind==="event") await evtResApi.approveMajorCompetition(token,decision.id);
      if(decision.kind==="sponsor") await bilFinSpnApi.approveSponsorContract(token,decision.id);
      if(decision.kind==="case") await safeLeaApi.actionIncident(token,decision.id,{status:"RESOLVED",resolution_notes:note.trim()});
      if(decision.kind==="period") {await bilFinSpnApi.reopenPeriod(token,decision.id);setPeriod("");}
      setNotice(decision.kind==="event"?"Major event approved.":decision.kind==="sponsor"?"Sponsor contract approved.":decision.kind==="case"?"Safeguarding case resolved.":"Financial period reopened.");
      dialog.current?.close();sectionHeading.current?.focus();await onRefresh();
    }catch(err){setDialogError(err instanceof Error ? err.message : "The action could not be completed.");}
    finally{pending.current=false;setBusy(false);}
  };
  const state=(rows:unknown[]|null, empty:string)=>loading
    ? <p className="sa-settings-state" role="status">Loading {label?.toLowerCase()}...</p>
    : rows===null ? <p className="sa-settings-state" role="alert">Could not load {label?.toLowerCase()}. Use Refresh Data to try again.</p>
    : rows.length===0 ? <p className="sa-settings-state">{empty}</p> : null;
  const textField=(key:keyof typeof form,title:string, minLength:number,maxLength:number,placeholder?:string)=><label>{title}<input required minLength={minLength} maxLength={maxLength} placeholder={placeholder} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>;
  const selectField=(key:"gender"|"skate_type"|"race_format",title:string,options:string[])=><label>{title}<select value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}>{options.map(x=><option key={x} value={x}>{statusText(x)}</option>)}</select></label>;
  return <section className="sa-settings sa-governance" aria-labelledby="sa-governance-title">
    <header className="sa-settings-header"><div><h3 id="sa-governance-title">Templates, Events &amp; Sponsors</h3><p>Manage race categories and review items that need Super Admin action.</p></div></header>
    <nav aria-label="Governance sections" className="sa-governance-nav">
      {groups.map(([key,title,count])=><button type="button" key={key} aria-pressed={view===key} className="sa-settings-secondary" disabled={busy}
        onClick={()=>{setView(key);setError("");setNotice("");}}>{title}{!loading && !!count && <span>{count} pending</span>}</button>)}
    </nav>
    <div className="sa-governance-body" aria-busy={loading}>
      <header className="sa-settings-header"><h4 tabIndex={-1} ref={sectionHeading}>{label}</h4>
        {view==="templates" && <button type="button" aria-expanded={creating} disabled={busy||loading||templates===null} onClick={()=>{setCreating(!creating);setError("");}}>{creating?"Close form":"New category template"}</button>}
      </header>
      {notice && <p className="sa-settings-state" role="status">{notice}</p>}
      {view==="templates" && <>
        {creating && <form className="sa-settings-editor" onSubmit={e=>{e.preventDefault();void saveTemplate();}}>
          <fieldset disabled={busy||loading||templates===null}>
            {textField("template_code","Template code",3,48,"e.g. U14-IN-300")}
            {textField("name","Template name",3,160)}
            {textField("age_group","Age group",2,48)}
            {selectField("skate_type","Skate type",["INLINE","QUAD"])}
            {selectField("gender","Gender category",["OPEN","FEMALE","MALE"])}
            {selectField("race_format","Race format",["TIME_TRIAL","SPRINT","HEAT","ELIMINATION","POINTS","RELAY"])}
            <label>Default distance (metres)<input type="number" required min={50} max={50000} step={1} value={form.default_distance_m} onChange={e=>setForm({...form,default_distance_m:e.target.value})}/></label>
          </fieldset>
          {error && <p className="sa-settings-error" role="alert">{error}</p>}
          <footer><button disabled={busy||loading||templates===null} type="submit">{busy?"Creating...":"Create template"}</button></footer>
        </form>}
        {state(templates,"No category templates yet.")}
        {!loading && !!templates?.length && <ul>{templates.map(t=><li key={t.template_id}><strong>{t.name}</strong><p>{t.template_code} / {t.age_group} / {statusText(t.skate_type)} / {t.default_distance_m} m / {statusText(t.race_format)} / {statusText(t.gender)}</p></li>)}</ul>}
      </>}
      {view==="events" && <>
        {state(competitions && major,"No major events to review.")}
        {!loading && !!major.length && <ul>{[...major].sort((a,b)=>Number(needsApproval(b))-Number(needsApproval(a))).map(c=><li className="sa-settings-row" key={c.event_id}>
          <div><strong>{c.title}</strong><p>{c.event_code} / {c.venue} / {statusText(c.status)}</p></div>
          {needsApproval(c) && <button type="button" disabled={busy} onClick={()=>choose({kind:"event",id:c.event_id,title:c.title+" ("+c.event_code+")"})}>Review approval</button>}
        </li>)}</ul>}
      </>}
      {view==="sponsors" && <>
        {state(contracts,"No sponsor contracts yet.")}
        {!loading && !!contracts?.length && <ul>{[...contracts].sort((a,b)=>Number(b.status==="REVIEW")-Number(a.status==="REVIEW")).map(c=><li className="sa-settings-row" key={c.contract_id}>
          <div><strong>{c.sponsor_name||"Sponsor contract"}</strong><p>{c.contract_code} / {c.industry} / {statusText(c.status)}</p></div>
          {c.status==="REVIEW" && <button type="button" disabled={busy} onClick={()=>choose({kind:"sponsor",id:c.contract_id,title:(c.sponsor_name ? c.sponsor_name+" / " : "")+c.contract_code})}>Review contract</button>}
        </li>)}</ul>}
      </>}
      {view==="safety" && <>
        {state(incidents && cases,"No safeguarding cases escalated to Super Admin.")}
        {!loading && !!cases.length && <ul>{cases.map(i=><li key={i.incident_id}><details>
          <summary>{statusText(i.severity)} severity / Escalated case / {i.incident_id.slice(0,8)}</summary>
          <div className="sa-governance-case"><p><strong>Athlete:</strong> {i.athlete_user_code}</p><p>{i.description}</p>
          <button type="button" disabled={busy} onClick={()=>choose({kind:"case",id:i.incident_id,title:"Case "+i.incident_id.slice(0,8)})}>Review resolution</button></div>
        </details></li>)}</ul>}
      </>}
      {view==="finance" && <form className="sa-settings-editor" onSubmit={e=>{
        e.preventDefault();setError("");if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period.trim())){setError("Enter a valid period in YYYY-MM format.");return;}
        choose({kind:"period",id:period.trim(),title:period.trim()});
      }}>
        <p>Reopen a closed month only when a ledger correction is needed.</p>
        <label className="sa-settings-search">Period code<input required placeholder="YYYY-MM" maxLength={7} value={period} onChange={e=>setPeriod(e.target.value)}/></label>
        {error && <p className="sa-settings-error" role="alert">{error}</p>}
        <footer><button type="submit" disabled={busy||loading}>Review reopening</button></footer>
      </form>}
    </div>
    <dialog ref={dialog} aria-labelledby="sa-governance-confirm" onCancel={e=>{if(pending.current)e.preventDefault();}} onClose={e=>{if(!e.currentTarget.open)setDecision(null);}}>
      <form onSubmit={e=>{e.preventDefault();void confirm();}}>
        <h4 id="sa-governance-confirm">{actionLabel}?</h4>
        {decision && <><strong>{decision.title}</strong>
          <p>{decision.kind==="period"?"New entries can be posted to this month after it reopens.":decision.kind==="case"?"This moves the case out of the escalated queue.":decision.kind==="event"?"This approves the major event. It does not publish it.":"This changes the contract status to approved."}</p>
          {decision.kind==="case" && <label>Resolution note<textarea required minLength={3} maxLength={1000} rows={3} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>}
        </>}
        {dialogError && <p className="sa-settings-error" role="alert">{dialogError}</p>}
        <footer><button type="button" className="sa-settings-secondary" autoFocus disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={!decision||busy||loading}>{busy?"Saving...":actionLabel}</button></footer>
      </form>
    </dialog>
  </section>;
}


const reviewableApproval = (item: CriticalApprovalItem) => item.status === "OPEN" || item.status === "CLAIMED";
const approvalLabel = (value: string) => value.toLowerCase().replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
const approvalDate = new Intl.DateTimeFormat("en-IN", {dateStyle:"medium", timeZone:"Asia/Kolkata"});

function SuperAdminApprovals({token, entries, loading, onRefresh}: {
  token:string; entries:CriticalApprovalItem[] | null; loading:boolean; onRefresh:()=>Promise<void>;
}) {
  const [view,setView]=useState<"pending"|"history">("pending");
  const [query,setQuery]=useState("");
  const [target,setTarget]=useState<CriticalApprovalItem|null>(null);
  const [decision,setDecision]=useState<"" | "APPROVED" | "REJECTED" | "CORRECTION_REQUIRED">("");
  const [reason,setReason]=useState("");
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const submitting=useRef(false);
  const pending=(entries??[]).filter(reviewableApproval);
  const history=(entries??[]).filter(a=>!reviewableApproval(a));
  const current=view==="pending"?pending:history;
  const search=query.trim().toLowerCase();
  const visible=current.filter(a=>[approvalLabel(a.task_type),a.task_type,a.object_id,a.task_id,approvalLabel(a.status)].some(field=>field.toLowerCase().includes(search)));
  const action={APPROVED:"Approve",REJECTED:"Reject",CORRECTION_REQUIRED:"Record correction required"};
  const save=async()=>{
    if(!target||!decision||loading||submitting.current)return;
    setError("");
    if(reason.trim().length<3){setError("Enter a decision reason of at least 3 characters.");return;}
    submitting.current=true;setBusy(true);
    try{
      const fresh=(await superAdminApi.listApprovals(token)).find(a=>a.task_id===target.task_id);
      if(!fresh||!reviewableApproval(fresh)||fresh.version!==target.version){
        await onRefresh();setError("This request changed. Close this review and open the latest version before deciding.");return;
      }
      await superAdminApi.decideApproval(token,target.task_id,decision,reason.trim());
      setNotice("Decision saved: "+approvalLabel(decision)+".");
      dialog.current?.close();heading.current?.focus();await onRefresh();
    }catch(err){setError(err instanceof Error ? err.message : "Could not save the decision.");}
    finally{submitting.current=false;setBusy(false);}
  };
  return <section className="sa-settings sa-governance sa-approvals" aria-labelledby="sa-approvals-title">
    <header className="sa-settings-header"><div><h3 id="sa-approvals-title" tabIndex={-1} ref={heading}>Critical Results &amp; Approvals</h3>
      <p>Review approval requests and record the reason for each decision.</p></div></header>
    <nav className="sa-governance-nav" aria-label="Approval views">
      <button type="button" className="sa-settings-secondary" aria-pressed={view==="pending"} onClick={()=>{setView("pending");setQuery("");}}>Needs review{!loading&&entries&&<span>{pending.length}</span>}</button>
      <button type="button" className="sa-settings-secondary" aria-pressed={view==="history"} onClick={()=>{setView("history");setQuery("");}}>History{!loading&&entries&&<span>{history.length}</span>}</button>
    </nav>
    {notice&&<p className="sa-settings-state" role="status">{notice}</p>}
    {loading ? <p role="status" className="sa-settings-state">Loading approval requests...</p> : entries===null ?
      <p role="alert" className="sa-settings-state">Could not load approval requests. Use Refresh Data to try again.</p> :
      !current.length ? <div className="sa-settings-highlight"><div>
        <h4>{view==="pending"?"No requests need review":"No approval history yet"}</h4>
        <p>{view==="pending"?"New requests will appear here.": "Requests and their recorded decisions will appear here after review."}</p>
      </div>{view==="pending"&&history.length>0&&<button type="button" className="sa-settings-secondary" onClick={()=>{setView("history");setQuery("");}}>View history</button>}</div> :
      <>
        <label className="sa-settings-search">Search requests<input type="search" placeholder="Request type, reference or status" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        {!visible.length ? <p className="sa-settings-state" role="status">No requests match your search.</p> :
          <ul aria-label={view==="pending"?"Requests needing review":"Approval history"}>{visible.map(item=>{
            const date=new Date(item.created_at);
            return <li className="sa-settings-row" key={item.task_id}>
              <div className="sa-approval-entry"><h4>{approvalLabel(item.task_type)}</h4>
                <p>Reference: {item.object_id} / Version {item.version}{Number.isNaN(date.getTime())?"":" / "+approvalDate.format(date)}</p>
                {item.decision_reason&&<details><summary>Recorded reason</summary><p>{item.decision_reason}</p></details>}
              </div>
              <div className="sa-approval-actions"><span className="sa-approval-status">{approvalLabel(item.status)}</span>
                {reviewableApproval(item)&&<button type="button" className="sa-settings-secondary" aria-label={"Review request "+item.object_id} disabled={busy} onClick={()=>{
                  if(submitting.current||dialog.current?.open)return;
                  setTarget(item);setDecision("");setReason("");setError("");setNotice("");dialog.current?.showModal();
                }}>Review request</button>}</div>
            </li>;
          })}</ul>}
      </>}
    <dialog ref={dialog} aria-labelledby="sa-approval-confirm" onCancel={e=>{if(submitting.current)e.preventDefault();}} onClose={e=>{if(!e.currentTarget.open)setTarget(null);}}>
      <form onSubmit={e=>{e.preventDefault();void save();}}>
        <h4 id="sa-approval-confirm">Review approval request</h4>
        {target&&<p>{approvalLabel(target.task_type)} / Reference: {target.object_id} / Version {target.version}</p>}
        <label>Decision<select value={decision} required disabled={busy} onChange={e=>setDecision(e.target.value as typeof decision)}>
          <option value="">Choose a decision</option><option value="APPROVED">Approve</option><option value="REJECTED">Reject</option><option value="CORRECTION_REQUIRED">Correction required</option>
        </select></label>
        <label>Decision reason<textarea required minLength={3} maxLength={500} rows={3} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
        <p>The decision and reason are recorded in the audit log.</p>
        {error&&<p className="sa-settings-error" role="alert">{error}</p>}
        <footer><button type="button" className="sa-settings-secondary" autoFocus disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={busy||loading||!decision||reason.trim().length<3}>{busy?"Saving...":decision?action[decision]:"Save decision"}</button></footer>
      </form>
    </dialog>
  </section>;
}


function SuperAdminAudit({token, logs, health, loading, onRefresh}: {
  token:string; logs:AuditLogItem[] | null; health:HealthResponse|null; loading:boolean; onRefresh:()=>Promise<void>;
}) {
  const [view,setView]=useState<"logs"|"health"|"retention">("logs");
  const [query,setQuery]=useState("");
  const [type,setType]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [busy,setBusy]=useState(false);
  const [issue,setIssue]=useState("");
  const [result,setResult]=useState<Awaited<ReturnType<typeof superAdminApi.runRetention>>|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const pending=useRef(false);
  const retentionHeading=useRef<HTMLHeadingElement>(null);
  const title=(value:string)=>value.toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
  const types=[...new Set((logs??[]).map(row=>row.entity_type))].sort();
  const needle=query.trim().toLowerCase();
  const visible=(logs??[]).filter(row=>(!type||row.entity_type===type)&&[row.action,title(row.action),row.entity_type,row.entity_id].some(field=>field.toLowerCase().includes(needle)));
  const formatter=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"medium"});
  const dateLabel=(value:string)=>{
    const date=new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)?value:value+"Z");
    return Number.isNaN(date.getTime())?value:formatter.format(date)+" IST";
  };
  const exportCsv=()=>{
    const rows=[
      ["audit_id","action","entity_type","entity_id","created_at","details"],
      ...visible.map(row=>[row.audit_id,row.action,row.entity_type,row.entity_id,row.created_at,JSON.stringify(row.details)]),
    ];
    const csv=rows.map(row=>row.map(raw=>{
      const value=String(raw??"");
      const safe=/^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/.test(value)?"'"+value:value;
      return '"'+safe.replace(/"/g,'""')+'"';
    }).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8;"}));
    const link=document.createElement("a");
    link.href=url;link.download="irsspl-audit-"+new Date().toISOString().slice(0,10)+".csv";
    document.body.appendChild(link);link.click();link.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const run=async()=>{
    if(pending.current||confirmation!=="PURGE")return;
    pending.current=true;setBusy(true);setIssue("");setResult(null);
    try{
      const response=await superAdminApi.runRetention(token);
      setResult(response);dialog.current?.close();retentionHeading.current?.focus();await onRefresh();
    }catch(err){setIssue(err instanceof Error ? err.message : "The retention purge could not be completed.");}
    finally{pending.current=false;setBusy(false);}
  };
  return <section className="sa-settings sa-governance sa-audit" aria-labelledby="sa-audit-title">
    <header className="sa-settings-header"><div><h3 id="sa-audit-title">Audit &amp; Launch Control</h3><p>Review recent activity, check system health, and manage retention.</p></div></header>
    <nav className="sa-governance-nav" aria-label="Audit and operations views">
      {([["logs","Audit log"],["health","System health"],["retention","Data retention"]] as const).map(([key,label])=>
      <button key={key} type="button" className="sa-settings-secondary" aria-pressed={key===view} disabled={busy} onClick={()=>setView(key)}>{label}</button>)}
    </nav>
    {view==="logs"&& <>
      {loading?<p role="status" className="sa-settings-state">Loading audit events...</p>:logs===null?
        <p role="alert" className="sa-settings-state">Could not load audit events. Use Refresh Data to try again.</p>:!logs.length?
        <p className="sa-settings-state">No audit events recorded yet.</p>:<>
        <div className="sa-audit-controls">
          <label>Search audit log<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Action or record reference"/></label>
          <label>Record type<select value={type} onChange={e=>setType(e.target.value)}><option value="">All record types</option>
            {types.map(t=><option key={t} value={t}>{title(t)}</option>)}</select></label>
        </div>
        <div className="sa-settings-header"><p role="status">{visible.length} of {logs.length} loaded events. Searches cover the latest 50.</p>
          <button type="button" className="sa-settings-secondary" disabled={!visible.length} onClick={exportCsv}>Export matching CSV</button></div>
        <p><small>The CSV includes full details for matching events. Keep it private.</small></p>
        {!visible.length?<p className="sa-settings-state">No events match your filters.</p>:<ul aria-label="Audit events">
          {visible.map(row=><li key={row.audit_id}>
            <div className="sa-settings-row"><h4>{title(row.action)}</h4><small><time dateTime={row.created_at}>{dateLabel(row.created_at)}</time></small></div>
            <p>{title(row.entity_type)}</p>
            <details><summary>View event details</summary><p>Reference: {row.entity_id}</p><pre>{JSON.stringify(row.details,null,2)}</pre></details>
          </li>)}
        </ul>}
        </>}
    </>}
    {view==="health"&& <div className="sa-governance-body">
      <h4>Infrastructure status</h4>
      {loading?<p className="sa-settings-state" role="status">Checking infrastructure...</p>:!health?
        <p className="sa-settings-state" role="alert">Health check unavailable. Use Refresh Data to try again.</p>:
        <dl className="sa-audit-health">{[["Database",title(health.database)],["Environment",title(health.environment)],
          ["Rate limiter",health.rate_limiter_backend?title(health.rate_limiter_backend):"Not reported"],
          ["Object storage",health.object_storage_backend?title(health.object_storage_backend):"Not reported"]].map(([label,value])=>
          <div key={label} className="sa-settings-highlight"><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    </div>}
    {view==="retention"&& <div className="sa-governance-body">
      <h4 tabIndex={-1} ref={retentionHeading}>Expired sessions and onboarding tokens</h4>
      <p>The purge permanently removes expired sessions and onboarding tokens. It skips accounts under active legal holds and does not delete audit events.</p>
      <footer><button type="button" className="sa-settings-secondary" disabled={busy||loading} onClick={()=>{
        if(pending.current||dialog.current?.open)return;
        setConfirmation("");setIssue("");dialog.current?.showModal();
      }}>Review retention purge</button></footer>
      {result&& <p className="sa-settings-state" role="status">Purge complete. Removed {result.purged_expired_sessions} expired session(s) and {result.purged_expired_tokens} expired onboarding token(s). Active legal holds protected: {result.active_legal_holds_skipped}.</p>}
    </div>}
    <dialog ref={dialog} aria-labelledby="sa-retention-dialog" onCancel={e=>{if(pending.current)e.preventDefault();}}>
      <form onSubmit={e=>{e.preventDefault();void run();}}>
        <h4 id="sa-retention-dialog">Run retention purge?</h4>
        <p>This action is permanent. Only expired sessions and onboarding tokens are eligible. Records under active legal holds are excluded.</p>
        <label>Type PURGE to confirm<input required autoComplete="off" value={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label>
        {issue&&<p role="alert" className="sa-settings-error">{issue}</p>}
        <footer><button type="button" autoFocus className="sa-settings-secondary" disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={confirmation!=="PURGE"||busy}>{busy?"Running...":"Run purge"}</button></footer>
      </form>
    </dialog>
  </section>;
}

function SuperAdminWorkspace({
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

  const [overview, setOverview] = useState<SuperAdminOverview | null>(null);
  const [academies, setAcademies] = useState<AcademyItem[]>([]);
  const [admins, setAdmins] = useState<AdminAccountItem[]>([]);
  const [feePlans, setFeePlans] = useState<FeePlanItem[]>([]);
  const [rulebooks, setRulebooks] = useState<RulebookItem[]>([]);
  const [settings, setSettings] = useState<MasterSettingItem[]>([]);
  const [approvals, setApprovals] = useState<CriticalApprovalItem[] | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[] | null>(null);
  const [templates, setTemplates] = useState<CategoryTemplateItem[] | null>(null);
  const [competitions, setCompetitions] = useState<CompetitionItem[] | null>(null);
  const [contracts, setContracts] = useState<SponsorContractItem[] | null>(null);
  const [incidents, setIncidents] = useState<SafetyIncidentItem[] | null>(null);
  const [sysHealth, setSysHealth] = useState<HealthResponse | null>(null);
  const [academyLoading, setAcademyLoading] = useState(true);
  const [academyLoadFailed, setAcademyLoadFailed] = useState(false);

  const [adminsLoading, setAdminsLoading] = useState(true);
  const [adminsLoadFailed, setAdminsLoadFailed] = useState(false);

  const [pricingPolicies, setPricingPolicies] = useState<PricingPolicies | null>(null);
  const [feePlansFailed, setFeePlansFailed] = useState(false);

  const [rulebooksFailed, setRulebooksFailed] = useState(false);

  const [settingsFailed, setSettingsFailed] = useState(false);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAcademyLoading(true);
    const academyRequest = superAdminApi.listAcademies(token).then((rows) => {
      setAcademies(rows);
      setAcademyLoadFailed(false);
    }).catch(() => setAcademyLoadFailed(true)).finally(() => setAcademyLoading(false));
    setAdminsLoading(true);
    const adminRequest = superAdminApi.listAdmins(token).then((rows) => {
      setAdmins(rows);
      setAdminsLoadFailed(false);
    }).catch(() => setAdminsLoadFailed(true)).finally(() => setAdminsLoading(false));
    try {
      const [ov, , , fp, rb, st, ap, al, tpls, comps, ctrs, incs, hlth, pp] = await Promise.all([
        superAdminApi.overview(token),
        academyRequest,
        adminRequest,
        superAdminApi.listFeePlans(token).catch(() => null),
        superAdminApi.listRulebooks(token).catch(() => null),
        superAdminApi.listSettings(token).catch(() => null),
        superAdminApi.listApprovals(token).catch(() => null),
        superAdminApi.listAuditLogs(token).catch(() => null),
        evtResApi.listCategoryTemplates(token).catch(() => null),
        adminOpsApi.listCompetitions(token).catch(() => null),
        bilFinSpnApi.listSponsorContracts(token).catch(() => null),
        safeLeaApi.listIncidents(token).catch(() => null),
        fetchApiHealth(getApiBaseUrl()).catch(() => null),
        superAdminApi.getPricingPolicies(token).catch(() => null),
      ]);
      setOverview(ov);
      setFeePlans(fp ?? []);
      setFeePlansFailed(fp === null);
      setRulebooks(rb ?? []);
      setRulebooksFailed(rb === null);
      setSettings(st ?? []);
      setSettingsFailed(st === null);
      setApprovals(ap);
      setAuditLogs(al);
      setTemplates(tpls);
      setCompetitions(comps);
      setContracts(ctrs);
      setIncidents(incs);
      setSysHealth(hlth);
      setPricingPolicies(pp);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Super Admin data.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div className={tab === "academies" || tab === "admins" || tab === "fees" || tab === "rulebooks" || tab === "settings" || tab === "governance" || tab === "approvals" || tab === "audit" ? "admin-compact-identity" : undefined}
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
            Super Admin · MFA Verified: <strong style={{ color: "#5F1D00" }}>{user.mfa_verified ? "Yes" : "No"}</strong> · User ID:{" "}
            <strong style={{ color: "#5F1D00" }}>{user.user_code}</strong>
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
          onClick={() => void refreshAll()}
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
            fontSize: "0.9rem",
          }}
        >
          {error}
        </div>
      )}

      {tab === "overview" && overview && (
        <div style={{ display: "grid", gap: 20 }}>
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
              {/* A. Orange Performance Card: Pending Approvals */}
              <div className="irsspl-kpi-card irsspl-card-orange" style={{ color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#E66B35", display: "grid", placeItems: "center", fontWeight: 800 }}>
                  !
                </div>
                <div>
                  <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                    {overview.pending_approvals}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#FCE8DD", fontWeight: 600 }}>
                    <span>Pending Approvals</span>
                    <span>Critical</span>
                  </div>
                </div>
              </div>

              {/* B. Dark Sports Card: Active Academies */}
              <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                  <path d="M 110 120 Q 150 55 210 25" fill="none" stroke="#E66B35" strokeWidth="2.5" />
                </svg>
                <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#5F1D00", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.8rem" }}>
                  AC
                </div>
                <div style={{ position: "relative", zIndex: 1 }}>
                  <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                    {overview.academies_active} / {overview.academies_total}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#F4A27F", fontWeight: 600 }}>
                    <span>Active Academies</span>
                    <span>Master</span>
                  </div>
                </div>
              </div>

              {/* C. Clean White Card: Central Admins */}
              <div className="irsspl-kpi-card irsspl-card-clean" style={{ color: "#5F1D00", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#FCE8DD", color: "#E66B35", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.8rem" }}>
                  AD
                </div>
                <div>
                  <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                    {overview.admin_accounts}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#785747", fontWeight: 600 }}>
                    <span>Central Admins</span>
                    <span>{overview.active_fee_plans} fee plans</span>
                  </div>
                </div>
              </div>

              {/* B. Dark Sports Card: Audit Events */}
              <div className="irsspl-kpi-card irsspl-card-dark" style={{ position: "relative", overflow: "hidden", color: "#FFFFFF", padding: 18, display: "grid", gap: 14, alignContent: "space-between" }}>
                <svg aria-hidden="true" viewBox="0 0 200 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.35 }}>
                  <path d="M 105 120 Q 145 55 205 22" fill="none" stroke="#E66B35" strokeWidth="2.5" />
                </svg>
                <div style={{ position: "relative", zIndex: 1, width: 38, height: 38, borderRadius: "50%", background: "#FFFFFF", color: "#5F1D00", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.8rem" }}>
                  AU
                </div>
                <div style={{ position: "relative", zIndex: 1 }}>
                  <div style={{ fontFamily: "'Rajdhani', 'Manrope', sans-serif", fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1 }}>
                    {overview.audit_events}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.78rem", color: "#F4A27F", fontWeight: 600 }}>
                    <span>Audit Events</span>
                    <span>{overview.published_rulebooks} rulebooks</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Governance Overview */}
            <div className="irsspl-card-clean" style={{ padding: 22, display: "grid", gap: 14, alignContent: "space-between" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <strong style={{ fontFamily: "'Manrope', sans-serif", fontSize: "1.12rem", fontWeight: 800, color: "#5F1D00" }}>
                  Governance Overview
                </strong>
                <button
                  type="button"
                  onClick={() => onSwitchTab("audit")}
                  style={{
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
                  View Audit Log
                </button>
              </div>
              <div style={{ display: "grid", gap: 12 }}>
                <div style={{ borderLeft: "3px solid #E66B35", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#5F1D00" }}>
                    Active Fee Plans &amp; Rulebooks: {overview.active_fee_plans} plans · {overview.published_rulebooks} rulebooks
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#785747" }}>Organization-wide policy controls</div>
                </div>
                <div style={{ borderLeft: "3px solid #E66B35", paddingLeft: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#5F1D00" }}>
                    Critical Approvals: {overview.pending_approvals} awaiting sign-off
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#785747" }}>Major competitions, sponsorships &amp; financial overrides</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="irsspl-btn"
                  onClick={() => onSwitchTab("admins")}
                  style={{
                    borderRadius: 9999,
                    border: "none",
                    background: "var(--gradient-orange)",
                    color: "var(--text-on-primary)",
                    padding: "10px 18px",
                    fontSize: "0.84rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Manage Admins
                </button>
                <button
                  type="button"
                  className="irsspl-nav-pill"
                  onClick={() => onSwitchTab("academies")}
                  style={{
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
                  Academies
                </button>
                <button
                  type="button"
                  className="irsspl-nav-pill"
                  onClick={() => onSwitchTab("approvals")}
                  style={{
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
                  Critical Approvals
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "academies" && <SuperAdminAcademies token={token} entries={academies} loading={academyLoading} loadFailed={academyLoadFailed} onRefresh={refreshAll} />}

      {tab === "admins" && <SuperAdminAccounts token={token} accounts={admins} loading={adminsLoading} loadFailed={adminsLoadFailed} onRefresh={refreshAll} />}

      {tab === "fees" && <SuperAdminFees token={token} plans={feePlans} academies={academies} policies={pricingPolicies}
        loading={loading || academyLoading} plansFailed={feePlansFailed} academyUnavailable={academyLoadFailed} onRefresh={refreshAll} />}

      {tab === "rulebooks" && <SuperAdminRulebooks token={token} entries={rulebooks} loading={loading} loadFailed={rulebooksFailed} onRefresh={refreshAll} />}

      {tab === "settings" && <SuperAdminSettings token={token} entries={settings} loading={loading} loadFailed={settingsFailed} onRefresh={refreshAll} />}

      {tab === "governance" && <SuperAdminGovernance token={token} templates={templates} competitions={competitions} contracts={contracts} incidents={incidents} loading={loading} onRefresh={refreshAll} />}

      {tab === "approvals" && <SuperAdminApprovals token={token} entries={approvals} loading={loading} onRefresh={refreshAll} />}

      {tab === "audit" && <SuperAdminAudit token={token} logs={auditLogs} health={sysHealth} loading={loading} onRefresh={refreshAll} />}
    </div>
  );
}

export default function SuperAdminPortalPage() {
  return (
    <ProtectedPortalGate
      portalName="IRSSPL Super Admin Portal"
      roleLabel="SUPER ADMIN"
      expectedRole="SUPER_ADMIN"
      subtitle="Sign in with your Super Admin email and password."
      navItems={TABS}
      defaultNavKey="overview"
    >
      {(user, token, activeTab, setActiveNavKey) => (
        <SuperAdminWorkspace user={user} token={token} activeTab={activeTab as TabKey} onSwitchTab={(next) => setActiveNavKey(next)} />
      )}
    </ProtectedPortalGate>
  );
}

