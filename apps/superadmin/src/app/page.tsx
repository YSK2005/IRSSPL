"use client";

import { useCallback, useEffect, useState } from "react";
import {
  superAdminApi,
  type AcademyItem,
  type AdminAccountItem,
  type AuditLogItem,
  type AuthUser,
  type CriticalApprovalItem,
  type FeePlanItem,
  type MasterSettingItem,
  type RulebookItem,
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
  | "approvals"
  | "audit";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "academies", label: "Academies" },
  { key: "admins", label: "Admin Accounts" },
  { key: "fees", label: "Fee Rules" },
  { key: "rulebooks", label: "Rulebooks" },
  { key: "settings", label: "Master Settings" },
  { key: "approvals", label: "Critical Approvals" },
  { key: "audit", label: "Audit Log" },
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

function SuperAdminWorkspace({ user, token }: { user: AuthUser; token: string }) {
  const [tab, setTab] = useState<TabKey>("overview");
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
    permissions: ["registration:review", "competition:manage"],
  });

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
      const [ov, ac, ad, fp, rb, st, ap, al] = await Promise.all([
        superAdminApi.overview(token),
        superAdminApi.listAcademies(token),
        superAdminApi.listAdmins(token),
        superAdminApi.listFeePlans(token),
        superAdminApi.listRulebooks(token),
        superAdminApi.listSettings(token),
        superAdminApi.listApprovals(token),
        superAdminApi.listAuditLogs(token),
      ]);
      setOverview(ov);
      setAcademies(ac);
      setAdmins(ad);
      setFeePlans(fp);
      setRulebooks(rb);
      setSettings(st);
      setApprovals(ap);
      setAuditLogs(al);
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
        permissions: ["registration:review", "competition:manage"],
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
        <div style={{ display: "grid", gap: 8 }}>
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
      roleLabel="SUPER ADMIN (MFA REQUIRED)"
      expectedRole="SUPER_ADMIN"
      subtitle="Sign in with your Super Admin User ID, password, and TOTP MFA."
    >
      {(user, token) => <SuperAdminWorkspace user={user} token={token} />}
    </ProtectedPortalGate>
  );
}
