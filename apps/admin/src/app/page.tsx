"use client";

import { useCallback, useEffect, useState } from "react";
import {
  adminOpsApi,
  type AdminGuardianLinkItem,
  type AdminOverview,
  type AdminRegistrationItem,
  type AdminTaskItem,
  type AuthUser,
  type BatchItem,
  type CompetitionItem,
  type CompetitionResultItem,
  type InvoiceItem,
  type VenueQrItem,
} from "@irsspl/shared";
import { ProtectedPortalGate } from "@irsspl/ui";

type TabKey =
  | "overview"
  | "tasks"
  | "registrations"
  | "guardians"
  | "batches"
  | "events"
  | "finance";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "tasks", label: "Task Queue" },
  { key: "registrations", label: "Verifications" },
  { key: "guardians", label: "Guardian Links" },
  { key: "batches", label: "Batches & Coaches" },
  { key: "events", label: "Events, QR & Results" },
  { key: "finance", label: "Finance" },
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
  padding: "9px 15px",
  borderRadius: 999,
  border: "none",
  background: "#5C1E2E",
  color: "#EFE6D8",
  fontWeight: 700,
  fontSize: "0.84rem",
  cursor: "pointer",
};

function AdminWorkspace({ user, token }: { user: AuthUser; token: string }) {
  const [tab, setTab] = useState<TabKey>("overview");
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
      const [ov, reg, gl, ac, ba, co, qr, res, inv] = await Promise.all([
        adminOpsApi.overview(token),
        adminOpsApi.listRegistrations(token),
        adminOpsApi.listGuardianLinks(token),
        adminOpsApi.listActiveAcademies(token),
        adminOpsApi.listBatches(token),
        adminOpsApi.listCompetitions(token),
        adminOpsApi.listVenueQrs(token),
        adminOpsApi.listResults(token),
        adminOpsApi.listInvoices(token),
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

      if (ac.length > 0 && !batchForm.academy_id) {
        setBatchForm((prev) => ({ ...prev, academy_id: ac[0].academy_id }));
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
  }, [token, batchForm.academy_id]);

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
    try {
      const created = await adminOpsApi.createVenueQr(token, qrForm);
      setNotice(`External-only Venue QR issued: ${created.spot_register_url}`);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create venue QR.");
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
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>
            Central Admin Operations · {user.full_name}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "#6B2D3D" }}>
            Permissions: <strong>{Object.keys(user.permissions).join(", ") || "Base Admin"}</strong>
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
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: 12,
          }}
        >
          {[
            ["Pending Verifications", String(overview.pending_registrations)],
            ["Guardian Links", String(overview.guardian_links)],
            ["Active Batches", String(overview.active_batches)],
            ["Competitions", String(overview.competitions)],
            ["Pending Invoices", String(overview.pending_invoices)],
            ["Open Admin Tasks", String(overview.open_tasks)],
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

      {tab === "tasks" && (
        <div style={{ display: "grid", gap: 8 }}>
          {tasks.length === 0 ? (
            <p style={{ margin: 0, color: "#6B2D3D" }}>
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
                  background: "#FAF6F0",
                }}
              >
                <div>
                  <strong>
                    {t.task_type} ({t.object_id})
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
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
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "registrations" && (
        <div style={{ display: "grid", gap: 10 }}>
          {registrations.length === 0 ? (
            <p style={{ margin: 0, color: "#6B2D3D" }}>No registration applications yet.</p>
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
                  background: "#FAF6F0",
                }}
              >
                <div>
                  <strong>
                    [{r.application_type}] {r.full_name}
                  </strong>{" "}
                  <span style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                    ({r.google_email} · {r.mobile})
                  </span>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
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
                background: "#FAF6F0",
              }}
            >
              <div>
                <strong>
                  {gl.guardian_name} ({gl.relationship}) → {gl.athlete_name}
                </strong>
                <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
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
              background: "#FAF6F0",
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
                style={{ padding: "12px 14px", borderRadius: 12, background: "#FAF6F0" }}
              >
                <strong>
                  {b.name} ({b.category})
                </strong>
                <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                  {b.schedule_summary} · Capacity {b.capacity} · Coach:{" "}
                  <strong>{b.coach_user_code || "Unassigned"}</strong>
                </div>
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
              background: "#FAF6F0",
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
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <input
              required
              placeholder="Event Code for QR"
              style={inputStyle}
              value={qrForm.event_code}
              onChange={(e) => setQrForm({ ...qrForm, event_code: e.target.value })}
            />
            <input
              required
              placeholder="Event Title"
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
            <button type="submit" style={btnStyle}>
              Issue External Venue QR
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {competitions.map((c) => (
              <div
                key={c.event_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0" }}
              >
                <strong>
                  {c.event_code} — {c.title}
                </strong>
                <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                  {c.venue} · {c.status}
                </div>
              </div>
            ))}
            {venueQrs.map((q) => (
              <div
                key={q.qr_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0" }}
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
                  background: "#FAF6F0",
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
              background: "#FAF6F0",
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
                  background: "#FAF6F0",
                }}
              >
                <div>
                  <strong>
                    {inv.invoice_number} — {inv.description}
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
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
        </div>
      )}
    </div>
  );
}

export default function AdminPortalPage() {
  return (
    <ProtectedPortalGate
      portalName="IRSSPL Central Admin Portal"
      roleLabel="CENTRAL ADMIN (MFA REQUIRED)"
      expectedRole="ADMIN"
      subtitle="Sign in with your central Admin User ID, password, and TOTP MFA."
    >
      {(user, token) => <AdminWorkspace user={user} token={token} />}
    </ProtectedPortalGate>
  );
}
