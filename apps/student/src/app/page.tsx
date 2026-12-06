"use client";

import { useCallback, useEffect, useState } from "react";
import {
  studentApi,
  type AuthUser,
  type InvoiceItem,
  type StudentAnalyticsData,
  type StudentCompetitionsData,
  type StudentConsentData,
  type StudentMembershipDetail,
  type StudentProfileDetail,
  type StudentProfileOption,
  type StudentTrainingSummary,
} from "@irsspl/shared";
import { ProtectedPortalGate } from "@irsspl/ui";

type TabKey =
  | "profile"
  | "membership"
  | "training"
  | "analytics"
  | "competitions"
  | "invoices"
  | "consent";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "profile", label: "Profile" },
  { key: "membership", label: "Membership & Digital ID" },
  { key: "training", label: "Training & Leave" },
  { key: "analytics", label: "Performance Analytics" },
  { key: "competitions", label: "Competitions & BYOC" },
  { key: "invoices", label: "Bills & Invoices" },
  { key: "consent", label: "Privacy & Consent" },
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

function StudentWorkspace({ user, token }: { user: AuthUser; token: string }) {
  const [tab, setTab] = useState<TabKey>("profile");
  const [profiles, setProfiles] = useState<StudentProfileOption[]>([]);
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

  const refreshData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [opts, prof, mem, trn, ana, cmp, inv, cns] = await Promise.all([
        studentApi.listProfiles(token),
        studentApi.profile(token, activeCode),
        studentApi.membership(token, activeCode),
        studentApi.training(token, activeCode),
        studentApi.analytics(token, activeCode),
        studentApi.competitions(token, activeCode),
        studentApi.invoices(token, activeCode),
        studentApi.consent(token, activeCode),
      ]);
      setProfiles(opts);
      setProfile(prof);
      setMembership(mem);
      setTraining(trn);
      setAnalytics(ana);
      setCompetitions(cmp);
      setInvoices(inv);
      setConsent(cns);
      if (cmp.competitions.length > 0 && !entryForm.event_id) {
        setEntryForm((prev) => ({ ...prev, event_id: cmp.competitions[0].event_id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load student portal.");
    } finally {
      setLoading(false);
    }
  }, [token, activeCode, entryForm.event_id]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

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
        `Entered ${res.event_code}${
          res.byoc_status !== "NONE" ? ` (BYOC status: ${res.byoc_status})` : ""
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
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>
            Athlete Workspace · {profile?.full_name || user.full_name}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "#6B2D3D" }}>
            Active User ID: <strong>{activeCode}</strong>
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {profiles.length > 1 && (
            <select
              aria-label="Switch athlete profile"
              style={{ ...inputStyle, width: "auto" }}
              value={activeCode}
              onChange={(e) => setActiveCode(e.target.value)}
            >
              {profiles.map((p) => (
                <option key={p.user_code} value={p.user_code}>
                  {p.full_name} ({p.relationship})
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => void refreshData()} style={btnStyle}>
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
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

      {tab === "profile" && profile && (
        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 14,
            background: "#FAF6F0",
            padding: 16,
            borderRadius: 14,
            margin: 0,
          }}
        >
          {[
            ["User ID", profile.user_code],
            ["Full Name", profile.full_name],
            ["Account Status", profile.account_status],
            ["Discipline", profile.skate_type || "Unset"],
            ["Skill Level", profile.skill_level || "Unset"],
            ["Academy Preference", profile.academy_preference || "Unset"],
            ["Blood Group", profile.blood_group || "Restricted"],
            ["DOB", profile.dob || "Restricted"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>{k}</dt>
              <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{v}</dd>
            </div>
          ))}
        </dl>
      )}

      {tab === "membership" && membership && (
        <div
          style={{
            background: "#5C1E2E",
            color: "#EFE6D8",
            padding: 20,
            borderRadius: 16,
            display: "grid",
            gap: 8,
          }}
        >
          <div style={{ fontSize: "0.78rem", letterSpacing: "0.08em", opacity: 0.85 }}>
            IRSSPL DIGITAL IDENTITY CARD
          </div>
          <div style={{ fontSize: "1.35rem", fontWeight: 800 }}>{membership.full_name}</div>
          <div>
            User ID: <strong>{membership.user_code}</strong> · Card:{" "}
            <strong>{membership.card_number || "Pending Activation"}</strong>
          </div>
          <div>
            Membership Status: <strong>{membership.status}</strong>
            {membership.valid_until ? ` · Valid Until ${membership.valid_until}` : ""}
          </div>
          {membership.verify_url && (
            <div style={{ fontSize: "0.84rem", opacity: 0.9 }}>
              Public QR Path: <code>{membership.verify_url}</code>
            </div>
          )}
        </div>
      )}

      {tab === "training" && training && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ padding: 14, borderRadius: 12, background: "#FAF6F0" }}>
            <strong>Attendance Rate: {training.attendance_percentage}%</strong> (
            {training.attendance.length} recorded sessions)
          </div>

          <form
            onSubmit={handleSubmitLeave}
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
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0" }}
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
          <div style={{ padding: 14, borderRadius: 12, background: "#FAF6F0" }}>
            <strong>Training Stopwatch Records ({analytics.training_timings.length})</strong>
            {analytics.training_timings.map((t) => (
              <div key={t.timing_id} style={{ fontSize: "0.86rem", marginTop: 6 }}>
                {t.session_label} · {t.distance_m}m · {(t.elapsed_ms / 1000).toFixed(2)}s
              </div>
            ))}
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: "#FAF6F0" }}>
            <strong>Official Competition Results ({analytics.official_results.length})</strong>
            {analytics.official_results.map((r) => (
              <div key={r.result_id} style={{ fontSize: "0.86rem", marginTop: 6 }}>
                #{r.position} · {r.category} · {(r.official_time_ms / 1000).toFixed(2)}s ·{" "}
                {r.result_status}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "competitions" && competitions && (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleEnterCompetition}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 10,
              background: "#FAF6F0",
              padding: 16,
              borderRadius: 14,
            }}
          >
            <select
              required
              style={inputStyle}
              value={entryForm.event_id}
              onChange={(e) => setEntryForm({ ...entryForm, event_id: e.target.value })}
            >
              <option value="">Select Competition</option>
              {competitions.competitions.map((c) => (
                <option key={c.event_id} value={c.event_id}>
                  {c.event_code} — {c.title}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Category (e.g. 300m Time Trial)"
              style={inputStyle}
              value={entryForm.category}
              onChange={(e) => setEntryForm({ ...entryForm, category: e.target.value })}
            />
            <input
              placeholder="BYOC Coach User ID (optional)"
              style={inputStyle}
              value={entryForm.coach_user_code}
              onChange={(e) =>
                setEntryForm({ ...entryForm, coach_user_code: e.target.value })
              }
            />
            <button type="submit" style={btnStyle}>
              Enter Competition
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            {competitions.my_entries.map((e) => (
              <div
                key={e.entry_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0" }}
              >
                <strong>
                  {e.event_code} — {e.category}
                </strong>{" "}
                · Status: <strong>{e.status}</strong> · BYOC:{" "}
                <strong>{e.coach_user_code || "None"}</strong> ({e.byoc_status})
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "invoices" && (
        <div style={{ display: "grid", gap: 8 }}>
          {invoices.length === 0 ? (
            <p style={{ margin: 0, color: "#6B2D3D" }}>No invoices found.</p>
          ) : (
            invoices.map((inv) => (
              <div
                key={inv.invoice_id}
                style={{ padding: "12px 14px", borderRadius: 12, background: "#FAF6F0" }}
              >
                <strong>
                  {inv.invoice_number} — {inv.description}
                </strong>
                <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                  {inv.currency} {(inv.amount_minor / 100).toFixed(2)} ·{" "}
                  <strong>{inv.status}</strong>
                  {inv.payment_ref ? ` · Ref: ${inv.payment_ref}` : ""}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "consent" && consent && (
        <div
          style={{
            background: "#FAF6F0",
            padding: 16,
            borderRadius: 14,
            display: "grid",
            gap: 12,
          }}
        >
          <div style={{ fontSize: "0.84rem", color: "#6B2D3D" }}>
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
        </div>
      )}
    </div>
  );
}

export default function StudentPortalPage() {
  return (
    <ProtectedPortalGate
      portalName="IRSSPL Student & Parent Portal"
      roleLabel="STUDENT / GUARDIAN"
      expectedRole="STUDENT"
      subtitle="Sign in with your permanent IRSSPL Student User ID and password."
    >
      {(user, token) => <StudentWorkspace user={user} token={token} />}
    </ProtectedPortalGate>
  );
}
