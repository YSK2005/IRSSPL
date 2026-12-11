"use client";

import { useCallback, useEffect, useState } from "react";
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
  { key: "fees", label: "Membership, Fees & Limits" },
  { key: "rulebooks", label: "Rulebooks, Scoring & Eligibility" },
  { key: "settings", label: "Master Settings" },
  { key: "governance", label: "Templates, Events & Sponsors" },
  { key: "approvals", label: "Critical Results & Approvals" },
  { key: "audit", label: "Audit & Launch Control" },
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
  padding: "9px 16px",
  borderRadius: 999,
  border: "none",
  background: "#5C1E2E",
  color: "#EFE6D8",
  fontWeight: 700,
  fontSize: "0.86rem",
  cursor: "pointer",
};

function SuperAdminWorkspace({
  user,
  token,
  activeTab,
}: {
  user: AuthUser;
  token: string;
  activeTab: TabKey;
}) {
  const tab = activeTab;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<SuperAdminOverview | null>(null);
  const [academies, setAcademies] = useState<AcademyItem[]>([]);
  const [admins, setAdmins] = useState<AdminAccountItem[]>([]);
  const [feePlans, setFeePlans] = useState<FeePlanItem[]>([]);
  const [rulebooks, setRulebooks] = useState<RulebookItem[]>([]);
  const [settings, setSettings] = useState<MasterSettingItem[]>([]);
  const [approvals, setApprovals] = useState<CriticalApprovalItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [templates, setTemplates] = useState<CategoryTemplateItem[]>([]);
  const [competitions, setCompetitions] = useState<CompetitionItem[]>([]);
  const [contracts, setContracts] = useState<SponsorContractItem[]>([]);
  const [incidents, setIncidents] = useState<SafetyIncidentItem[]>([]);
  const [sysHealth, setSysHealth] = useState<HealthResponse | null>(null);
  const [tplForm, setTplForm] = useState({
    template_code: "",
    name: "",
    age_group: "U14",
    gender: "OPEN" as "MALE" | "FEMALE" | "OPEN",
    skate_type: "INLINE" as "QUAD" | "INLINE",
    default_distance_m: 300,
    race_format: "HEAT" as "TIME_TRIAL" | "SPRINT" | "HEAT" | "ELIMINATION" | "POINTS" | "RELAY",
  });
  const [reopenCode, setReopenCode] = useState("2026-12");

  const [academyForm, setAcademyForm] = useState({
    code: "",
    name: "",
    address: "",
    city: "",
    district: "",
    state: "",
    pin_code: "",
    capacity: 120,
  });

  const [adminForm, setAdminForm] = useState({
    full_name: "",
    email: "",
    permissions: ["registration.review", "admin.tasks.manage"],
  });

  const ADMIN_TASK_PRESETS = [
    {
      label: "Admin 1 — Registration & Membership",
      permissions: ["registration.review", "admin.tasks.manage"],
    },
    {
      label: "Admin 2 — Academy & Training",
      permissions: ["academy.ops", "admin.tasks.manage"],
    },
    {
      label: "Admin 3 — Competition & Race",
      permissions: ["events.manage", "results.verify", "admin.tasks.manage"],
    },
    {
      label: "Admin 4 — Finance & Billing",
      permissions: ["finance.routine", "admin.tasks.manage"],
    },
    {
      label: "Admin 5 — Sponsorship & Reporting",
      permissions: ["finance.routine", "events.manage", "admin.tasks.manage"],
    },
    {
      label: "Admin N — Support, Safety & Other Duties",
      permissions: ["admin.tasks.manage"],
    },
  ];

  const PERMISSION_OPTIONS = [
    { code: "registration.review", label: "Registration & Membership Review" },
    { code: "admin.tasks.manage", label: "Central Admin Task Queue" },
    { code: "academy.ops", label: "Academies, Batches & Transfers" },
    { code: "events.manage", label: "Competitions & External QR" },
    { code: "results.verify", label: "Race Timing & Results Verification" },
    { code: "finance.routine", label: "Routine Finance, Invoices & Refunds" },
  ];

  const [feeForm, setFeeForm] = useState({
    plan_code: "",
    title: "",
    applies_to: "STUDENT_MEMBERSHIP",
    amount_minor: 250000,
    currency: "INR",
    billing_cycle: "ANNUAL",
  });

  const [rulebookForm, setRulebookForm] = useState({
    version_code: "",
    title: "",
    discipline: "SPEED_TRACK",
    points_first: 10,
  });

  const [settingForm, setSettingForm] = useState({
    setting_key: "minor_age_threshold",
    value_json: '{"years": 18}',
    description: "Minimum age for adult independent profile",
  });

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, ac, ad, fp, rb, st, ap, al, tpls, comps, ctrs, incs, hlth] = await Promise.all([
        superAdminApi.overview(token),
        superAdminApi.listAcademies(token),
        superAdminApi.listAdmins(token),
        superAdminApi.listFeePlans(token),
        superAdminApi.listRulebooks(token),
        superAdminApi.listSettings(token),
        superAdminApi.listApprovals(token),
        superAdminApi.listAuditLogs(token),
        evtResApi.listCategoryTemplates(token).catch(() => []),
        adminOpsApi.listCompetitions(token).catch(() => []),
        bilFinSpnApi.listSponsorContracts(token).catch(() => []),
        safeLeaApi.listIncidents(token).catch(() => []),
        fetchApiHealth(getApiBaseUrl()).catch(() => null),
      ]);
      setOverview(ov);
      setAcademies(ac);
      setAdmins(ad);
      setFeePlans(fp);
      setRulebooks(rb);
      setSettings(st);
      setApprovals(ap);
      setAuditLogs(al);
      setTemplates(tpls);
      setCompetitions(comps);
      setContracts(ctrs);
      setIncidents(incs);
      setSysHealth(hlth);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Super Admin data.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  async function handleCreateAcademy(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await superAdminApi.createAcademy(token, academyForm);
      setNotice(`Academy ${created.code} created.`);
      setAcademyForm({
        code: "",
        name: "",
        address: "",
        city: "",
        district: "",
        state: "",
        pin_code: "",
        capacity: 120,
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create academy.");
    }
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await superAdminApi.createAdmin(token, adminForm);
      setNotice(
        `Admin ${created.user_code} created. Onboarding setup token: ${created.setup_token}`
      );
      setAdminForm({
        full_name: "",
        email: "",
        permissions: ["registration.review", "admin.tasks.manage"],
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create admin account.");
    }
  }

  async function handleCreateFeePlan(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await superAdminApi.createFeePlan(token, feeForm);
      setNotice(`Fee plan ${created.plan_code} created.`);
      setFeeForm({
        plan_code: "",
        title: "",
        applies_to: "STUDENT_MEMBERSHIP",
        amount_minor: 250000,
        currency: "INR",
        billing_cycle: "ANNUAL",
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create fee plan.");
    }
  }

  async function handleCreateRulebook(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await superAdminApi.createRulebook(token, {
        version_code: rulebookForm.version_code,
        title: rulebookForm.title,
        discipline: rulebookForm.discipline,
        scoring_rules: { first_place_points: rulebookForm.points_first },
      });
      setNotice(`Rulebook ${created.version_code} created as DRAFT.`);
      setRulebookForm({ version_code: "", title: "", discipline: "SPEED_TRACK", points_first: 10 });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create rulebook.");
    }
  }

  async function handleUpsertSetting(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const parsed = JSON.parse(settingForm.value_json) as Record<string, unknown>;
      await superAdminApi.upsertSetting(token, settingForm.setting_key, {
        setting_value: parsed,
        description: settingForm.description,
      });
      setNotice(`Master setting "${settingForm.setting_key}" saved.`);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON or failed to save setting.");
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
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>
            Governance Console · {user.full_name}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "#6B2D3D" }}>
            MFA Verified: <strong>{user.mfa_verified ? "Yes" : "No"}</strong> · User ID:{" "}
            <strong>{user.user_code}</strong>
          </p>
        </div>
        <button type="button" onClick={() => void refreshAll()} style={btnStyle}>
          {loading ? "Refreshing..." : "Refresh Data"}
        </button>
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
            fontSize: "0.9rem",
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
            fontSize: "0.9rem",
          }}
        >
          {notice}
        </div>
      )}

      {tab === "overview" && overview && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: 12,
          }}
        >
          {[
            ["Active Academies", `${overview.academies_active} / ${overview.academies_total}`],
            ["Central Admins", String(overview.admin_accounts)],
            ["Active Fee Plans", String(overview.active_fee_plans)],
            ["Published Rulebooks", String(overview.published_rulebooks)],
            ["Pending Approvals", String(overview.pending_approvals)],
            ["Audit Events", String(overview.audit_events)],
          ].map(([label, val]) => (
            <div
              key={label}
              style={{
                background: "#FAF6F0",
                border: "1px solid rgba(74, 20, 34, 0.16)",
                borderRadius: 14,
                padding: 14,
              }}
            >
              <div style={{ fontSize: "0.78rem", color: "#6B2D3D", fontWeight: 600 }}>
                {label}
              </div>
              <div style={{ fontSize: "1.45rem", fontWeight: 800, marginTop: 4 }}>{val}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "academies" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleCreateAcademy}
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
              placeholder="Code (e.g. ACAD-DEL-01)"
              style={inputStyle}
              value={academyForm.code}
              onChange={(e) => setAcademyForm({ ...academyForm, code: e.target.value })}
            />
            <input
              required
              placeholder="Academy Name"
              style={inputStyle}
              value={academyForm.name}
              onChange={(e) => setAcademyForm({ ...academyForm, name: e.target.value })}
            />
            <input
              required
              placeholder="Address"
              style={inputStyle}
              value={academyForm.address}
              onChange={(e) => setAcademyForm({ ...academyForm, address: e.target.value })}
            />
            <input
              required
              placeholder="City"
              style={inputStyle}
              value={academyForm.city}
              onChange={(e) => setAcademyForm({ ...academyForm, city: e.target.value })}
            />
            <input
              required
              placeholder="District"
              style={inputStyle}
              value={academyForm.district}
              onChange={(e) => setAcademyForm({ ...academyForm, district: e.target.value })}
            />
            <input
              required
              placeholder="State"
              style={inputStyle}
              value={academyForm.state}
              onChange={(e) => setAcademyForm({ ...academyForm, state: e.target.value })}
            />
            <input
              required
              placeholder="PIN Code"
              style={inputStyle}
              value={academyForm.pin_code}
              onChange={(e) => setAcademyForm({ ...academyForm, pin_code: e.target.value })}
            />
            <input
              type="number"
              min={10}
              required
              style={inputStyle}
              value={academyForm.capacity}
              onChange={(e) =>
                setAcademyForm({ ...academyForm, capacity: Number(e.target.value) || 100 })
              }
            />
            <button type="submit" style={btnStyle}>
              Create Academy
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {academies.map((a) => (
              <div
                key={a.academy_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#FAF6F0",
                  border: "1px solid rgba(74, 20, 34, 0.14)",
                }}
              >
                <div>
                  <strong>
                    {a.code} — {a.name}
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                    {a.city}, {a.district}, {a.state} · Capacity {a.capacity} · Status:{" "}
                    <strong>{a.status}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  style={btnStyle}
                  onClick={() =>
                    void superAdminApi
                      .updateAcademyStatus(
                        token,
                        a.academy_id,
                        a.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
                      )
                      .then(() => refreshAll())
                  }
                >
                  {a.status === "ACTIVE" ? "Deactivate" : "Activate"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "admins" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleCreateAdmin}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 10,
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Admin Full Name"
              style={inputStyle}
              value={adminForm.full_name}
              onChange={(e) => setAdminForm({ ...adminForm, full_name: e.target.value })}
            />
            <input
              required
              type="email"
              placeholder="Admin Email"
              style={inputStyle}
              value={adminForm.email}
              onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Create Central Admin
            </button>
            <div style={{ gridColumn: "1 / -1", display: "grid", gap: 8, marginTop: 4 }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#4A1422" }}>
                Quick-Assign Central Admin Task Allocation Presets (IRSSPL v1.1)
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {ADMIN_TASK_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setAdminForm({ ...adminForm, permissions: [...preset.permissions] })
                    }
                    style={{
                      borderRadius: 999,
                      border: "1px solid rgba(74, 20, 34, 0.28)",
                      background: "#FFFFFF",
                      color: "#4A1422",
                      padding: "6px 12px",
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 4 }}>
                {PERMISSION_OPTIONS.map((opt) => {
                  const checked = adminForm.permissions.includes(opt.code);
                  return (
                    <label
                      key={opt.code}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: "0.8rem",
                        color: "#4A1422",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? Array.from(new Set([...adminForm.permissions, opt.code]))
                            : adminForm.permissions.filter((p) => p !== opt.code);
                          setAdminForm({ ...adminForm, permissions: next });
                        }}
                      />
                      {opt.label} ({opt.code})
                    </label>
                  );
                })}
              </div>
            </div>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {admins.map((ad) => (
              <div
                key={ad.account_id}
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#FAF6F0",
                  border: "1px solid rgba(74, 20, 34, 0.14)",
                }}
              >
                <strong>
                  {ad.user_code} · {ad.full_name}
                </strong>{" "}
                <span style={{ fontSize: "0.84rem", color: "#6B2D3D" }}>
                  ({ad.email || "no-email"}) · {ad.status} · MFA:{" "}
                  {ad.mfa_enabled ? "Enabled" : "Pending"}
                </span>
                <div style={{ fontSize: "0.8rem", color: "#6B2D3D", marginTop: 4 }}>
                  Permissions: {Object.keys(ad.permissions).join(", ") || "None"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "fees" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleCreateFeePlan}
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
              placeholder="Plan Code (e.g. MEM-ST-2026)"
              style={inputStyle}
              value={feeForm.plan_code}
              onChange={(e) => setFeeForm({ ...feeForm, plan_code: e.target.value })}
            />
            <input
              required
              placeholder="Title"
              style={inputStyle}
              value={feeForm.title}
              onChange={(e) => setFeeForm({ ...feeForm, title: e.target.value })}
            />
            <select
              style={inputStyle}
              value={feeForm.applies_to}
              onChange={(e) => setFeeForm({ ...feeForm, applies_to: e.target.value })}
            >
              <option value="STUDENT_MEMBERSHIP">STUDENT_MEMBERSHIP</option>
              <option value="COACH_MEMBERSHIP">COACH_MEMBERSHIP</option>
              <option value="COMPETITION_ENTRY">COMPETITION_ENTRY</option>
              <option value="TRAINING_BATCH">TRAINING_BATCH</option>
            </select>
            <input
              type="number"
              min={0}
              required
              placeholder="Amount (paise)"
              style={inputStyle}
              value={feeForm.amount_minor}
              onChange={(e) =>
                setFeeForm({ ...feeForm, amount_minor: Number(e.target.value) || 0 })
              }
            />
            <select
              style={inputStyle}
              value={feeForm.billing_cycle}
              onChange={(e) => setFeeForm({ ...feeForm, billing_cycle: e.target.value })}
            >
              <option value="ANNUAL">ANNUAL</option>
              <option value="ONE_TIME">ONE_TIME</option>
              <option value="MONTHLY">MONTHLY</option>
            </select>
            <button type="submit" style={btnStyle}>
              Add Fee Plan
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {feePlans.map((fp) => (
              <div
                key={fp.fee_plan_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#FAF6F0",
                }}
              >
                <div>
                  <strong>
                    {fp.plan_code} — {fp.title}
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                    {fp.applies_to} · {fp.currency} {(fp.amount_minor / 100).toFixed(2)} (
                    {fp.billing_cycle}) · {fp.is_active ? "ACTIVE" : "INACTIVE"}
                  </div>
                </div>
                <button
                  type="button"
                  style={btnStyle}
                  onClick={() =>
                    void superAdminApi
                      .toggleFeePlan(token, fp.fee_plan_id, !fp.is_active)
                      .then(() => refreshAll())
                  }
                >
                  {fp.is_active ? "Disable" : "Enable"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "rulebooks" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleCreateRulebook}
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
              placeholder="Version (e.g. RB-2026.1)"
              style={inputStyle}
              value={rulebookForm.version_code}
              onChange={(e) =>
                setRulebookForm({ ...rulebookForm, version_code: e.target.value })
              }
            />
            <input
              required
              placeholder="Rulebook Title"
              style={inputStyle}
              value={rulebookForm.title}
              onChange={(e) => setRulebookForm({ ...rulebookForm, title: e.target.value })}
            />
            <select
              style={inputStyle}
              value={rulebookForm.discipline}
              onChange={(e) =>
                setRulebookForm({ ...rulebookForm, discipline: e.target.value })
              }
            >
              <option value="SPEED_TRACK">SPEED_TRACK</option>
              <option value="SLALOM">SLALOM</option>
              <option value="ROAD">ROAD</option>
              <option value="ALL">ALL</option>
            </select>
            <button type="submit" style={btnStyle}>
              Create Draft Rulebook
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {rulebooks.map((rb) => (
              <div
                key={rb.rule_version_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#FAF6F0",
                }}
              >
                <div>
                  <strong>
                    {rb.version_code} — {rb.title}
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                    {rb.discipline} · Status: <strong>{rb.status}</strong>
                  </div>
                </div>
                {rb.status !== "PUBLISHED" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void superAdminApi
                        .publishRulebook(token, rb.rule_version_id)
                        .then(() => refreshAll())
                    }
                  >
                    Publish
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "settings" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleUpsertSetting}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 10,
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Setting Key"
              style={inputStyle}
              value={settingForm.setting_key}
              onChange={(e) =>
                setSettingForm({ ...settingForm, setting_key: e.target.value })
              }
            />
            <input
              required
              placeholder='JSON Value (e.g. {"years": 18})'
              style={inputStyle}
              value={settingForm.value_json}
              onChange={(e) =>
                setSettingForm({ ...settingForm, value_json: e.target.value })
              }
            />
            <input
              placeholder="Description"
              style={inputStyle}
              value={settingForm.description}
              onChange={(e) =>
                setSettingForm({ ...settingForm, description: e.target.value })
              }
            />
            <button type="submit" style={btnStyle}>
              Save Setting
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {settings.map((s) => (
              <div
                key={s.setting_key}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0" }}
              >
                <strong>{s.setting_key}</strong>: <code>{JSON.stringify(s.setting_value)}</code>
                <div style={{ fontSize: "0.8rem", color: "#6B2D3D" }}>{s.description}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "governance" && (
        <div style={{ display: "grid", gap: 18 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void evtResApi
                .createCategoryTemplate(token, tplForm)
                .then(() => {
                  setNotice("Category template created.");
                  setTplForm((prev) => ({ ...prev, template_code: "", name: "" }));
                  return refreshAll();
                })
                .catch((err) => setError(err instanceof Error ? err.message : "Template creation failed."));
            }}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: 10,
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Template Code (e.g. U14-IN-300)"
              style={inputStyle}
              value={tplForm.template_code}
              onChange={(e) => setTplForm({ ...tplForm, template_code: e.target.value })}
            />
            <input
              required
              placeholder="Template Name"
              style={inputStyle}
              value={tplForm.name}
              onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
            />
            <input
              required
              placeholder="Age Group"
              style={inputStyle}
              value={tplForm.age_group}
              onChange={(e) => setTplForm({ ...tplForm, age_group: e.target.value })}
            />
            <select
              style={inputStyle}
              value={tplForm.skate_type}
              onChange={(e) => setTplForm({ ...tplForm, skate_type: e.target.value as "QUAD" | "INLINE" })}
            >
              <option value="INLINE">INLINE</option>
              <option value="QUAD">QUAD</option>
            </select>
            <button type="submit" style={btnStyle}>
              Create Category Template
            </button>
          </form>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", background: "#FAF6F0", padding: 14, borderRadius: 14 }}>
            <input
              placeholder="Period Code (YYYY-MM)"
              style={{ ...inputStyle, width: 180 }}
              value={reopenCode}
              onChange={(e) => setReopenCode(e.target.value)}
            />
            <button
              type="button"
              style={btnStyle}
              onClick={() =>
                void bilFinSpnApi
                  .reopenPeriod(token, reopenCode)
                  .then(() => setNotice(`Financial period ${reopenCode} reopened.`))
                  .catch((err) => setError(err instanceof Error ? err.message : "Reopen failed."))
              }
            >
              Reopen Closed Financial Period
            </button>
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <strong>Category Templates ({templates.length})</strong>
            {templates.map((t) => (
              <div key={t.template_id} style={{ padding: "8px 12px", borderRadius: 10, background: "#FAF6F0", fontSize: "0.84rem" }}>
                <strong>{t.template_code}</strong> — {t.name} ({t.age_group} · {t.skate_type} · {t.default_distance_m}m)
              </div>
            ))}

            <strong style={{ marginTop: 6 }}>Major Competitions Pending Approval</strong>
            {competitions
              .filter((c) => c.event_tier === "MAJOR")
              .map((c) => (
                <div
                  key={c.event_id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 14px",
                    borderRadius: 12,
                    background: "#FAF6F0",
                  }}
                >
                  <div>
                    <strong>
                      {c.event_code} — {c.title}
                    </strong>{" "}
                    · {c.status}
                  </div>
                  {c.status !== "APPROVED" && c.status !== "PUBLISHED" && (
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void evtResApi.approveMajorCompetition(token, c.event_id).then(() => refreshAll())
                      }
                    >
                      Approve Major Event
                    </button>
                  )}
                </div>
              ))}

            <strong style={{ marginTop: 6 }}>Sponsor Contracts ({contracts.length})</strong>
            {contracts.map((c) => (
              <div
                key={c.contract_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "#FAF6F0",
                }}
              >
                <div>
                  <strong>{c.contract_code}</strong> · {c.sponsor_name} ({c.industry}) ·{" "}
                  <strong>{c.status}</strong>
                </div>
                {c.status === "REVIEW" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void bilFinSpnApi.approveSponsorContract(token, c.contract_id).then(() => refreshAll())
                    }
                  >
                    Approve Sponsor Contract
                  </button>
                )}
              </div>
            ))}

            <strong style={{ marginTop: 6 }}>Escalated Safeguarding Cases</strong>
            {incidents
              .filter((i) => i.is_safeguarding)
              .map((i) => (
                <div
                  key={i.incident_id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 14px",
                    borderRadius: 12,
                    background: "#FAF6F0",
                  }}
                >
                  <div>
                    <strong>
                      [{i.severity}] {i.athlete_user_code}
                    </strong>{" "}
                    · {i.description} · <strong>{i.status}</strong>
                  </div>
                  {i.status !== "RESOLVED" && (
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void safeLeaApi
                          .actionIncident(token, i.incident_id, {
                            status: "RESOLVED",
                            resolution_notes: "Resolved by Super Admin safeguarding officer",
                          })
                          .then(() => refreshAll())
                      }
                    >
                      Resolve Safeguarding Case
                    </button>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {tab === "approvals" && (
        <div style={{ display: "grid", gap: 8 }}>
          {approvals.length === 0 ? (
            <p style={{ margin: 0, color: "#6B2D3D" }}>No approval tasks recorded yet.</p>
          ) : (
            approvals.map((ap) => (
              <div
                key={ap.task_id}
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
                    {ap.task_type} ({ap.object_id})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                    Status: <strong>{ap.status}</strong> · Version {ap.version}
                    {ap.decision_reason ? ` · ${ap.decision_reason}` : ""}
                  </div>
                </div>
                {(ap.status === "OPEN" || ap.status === "CLAIMED") && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      style={btnStyle}
                      onClick={() =>
                        void superAdminApi
                          .decideApproval(
                            token,
                            ap.task_id,
                            "APPROVED",
                            "Super Admin governance approval"
                          )
                          .then(() => refreshAll())
                      }
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      style={{ ...btnStyle, background: "#7A1C24" }}
                      onClick={() =>
                        void superAdminApi
                          .decideApproval(
                            token,
                            ap.task_id,
                            "REJECTED",
                            "Rejected by Super Admin governance"
                          )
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

      {tab === "audit" && (
        <div style={{ display: "grid", gap: 12 }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              padding: "12px 16px",
              borderRadius: 14,
              background: "#FAF6F0",
              border: "1px solid rgba(74, 20, 34, 0.16)",
            }}
          >
            <div style={{ fontSize: "0.86rem" }}>
              <strong>Infrastructure Health:</strong>{" "}
              DB <strong>{sysHealth?.database ?? "checking"}</strong> · Rate Limiter{" "}
              <strong>{sysHealth?.rate_limiter_backend ?? "memory"}</strong> · Storage{" "}
              <strong>{sysHealth?.object_storage_backend ?? "local_volume"}</strong> (
              {sysHealth?.environment ?? "development"})
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                style={btnStyle}
                onClick={() => {
                  setError(null);
                  void superAdminApi
                    .runRetention(token)
                    .then((res) => {
                      setNotice(
                        `Retention run completed (${res.retention_days}d): purged ${res.purged_expired_sessions} expired sessions, ${res.purged_expired_tokens} tokens (${res.active_legal_holds_skipped} legal hold(s) protected).`
                      );
                      return refreshAll();
                    })
                    .catch((err) =>
                      setError(err instanceof Error ? err.message : "Retention run failed.")
                    );
                }}
              >
                Run Data Retention Purge
              </button>
              <button
                type="button"
                style={{
                  ...btnStyle,
                  background: "#FAF6F0",
                  color: "#5C1E2E",
                  border: "1px solid rgba(92,30,46,0.3)",
                }}
                onClick={() => {
                  const rows = [
                    ["audit_id", "action", "entity_type", "entity_id", "created_at", "details"],
                    ...auditLogs.map((l) => [
                      l.audit_id,
                      l.action,
                      l.entity_type,
                      l.entity_id,
                      l.created_at,
                      JSON.stringify(l.details),
                    ]),
                  ];
                  const csv = rows
                    .map((r) =>
                      r.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")
                    )
                    .join("\n");
                  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `irsspl-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Export Audit CSV
              </button>
            </div>
          </div>
          {auditLogs.map((log) => (
            <div
              key={log.audit_id}
              style={{
                padding: "10px 14px",
                borderRadius: 12,
                background: "#FAF6F0",
                fontSize: "0.85rem",
              }}
            >
              <strong>{log.action}</strong> · {log.entity_type}:{log.entity_id}
              <div style={{ color: "#6B2D3D", fontSize: "0.78rem", marginTop: 2 }}>
                {log.created_at} · {JSON.stringify(log.details)}
              </div>
            </div>
          ))}
        </div>
      )}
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
      {(user, token, activeTab) => (
        <SuperAdminWorkspace user={user} token={token} activeTab={activeTab as TabKey} />
      )}
    </ProtectedPortalGate>
  );
}
