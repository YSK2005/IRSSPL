"use client";

import { useCallback, useEffect, useState } from "react";
import {
  bilFinSpnApi,
  changePassword,
  comPrvOffApi,
  evtResApi,
  getApiBaseUrl,
  membershipApi,
  orgApi,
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
import { DigitalIdCardView, ProtectedPortalGate } from "@irsspl/ui";

type TabKey =
  | "profile"
  | "membership"
  | "academy"
  | "safety"
  | "league"
  | "training"
  | "analytics"
  | "competitions"
  | "invoices"
  | "consent";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "profile", label: "Profile" },
  { key: "membership", label: "Membership & Digital ID" },
  { key: "academy", label: "Academy & Transfers" },
  { key: "safety", label: "Safety & Medical" },
  { key: "league", label: "League & Teams" },
  { key: "training", label: "Training & Leave" },
  { key: "analytics", label: "Performance Analytics" },
  { key: "competitions", label: "Competitions & BYOC" },
  { key: "invoices", label: "Bills & Refunds" },
  { key: "consent", label: "Notifications & Privacy" },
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

function StudentWorkspace({
  user,
  token,
  activeTab,
}: {
  user: AuthUser;
  token: string;
  activeTab: TabKey;
}) {
  const tab = activeTab;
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
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [savingPw, setSavingPw] = useState(false);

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
              background: "#FAF6F0",
              border: "1px solid rgba(74, 20, 34, 0.12)",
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
                  background: "#9EA9A0",
                  border: "2px solid rgba(92, 30, 46, 0.25)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "2.2rem",
                  fontWeight: 800,
                  color: "#EFE6D8",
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
                  background: "#5C1E2E",
                  color: "#EFE6D8",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.9rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  border: "2px solid #FFFFFF",
                }}
              >
                ✎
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
              <h3 style={{ margin: "0 0 4px", fontSize: "1.2rem", color: "#4A1422" }}>
                {profile.full_name}
              </h3>
              <div style={{ fontSize: "0.84rem", color: "#6B2D3D" }}>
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
                  background: "#EFE6D8",
                  color: "#5C1E2E",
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
                borderTop: "1px solid rgba(74, 20, 34, 0.12)",
                paddingTop: 12,
                display: "grid",
                gap: 4,
                fontSize: "0.8rem",
                color: "#6B2D3D",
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

          {/* Right User Information & Password Card */}
          <div
            style={{
              background: "#FAF6F0",
              border: "1px solid rgba(74, 20, 34, 0.12)",
              borderRadius: 16,
              padding: 22,
              display: "grid",
              gap: 22,
            }}
          >
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                setNotice(null);
                setSavingProfile(true);
                try {
                  await studentApi.updateProfile(
                    token,
                    {
                      full_name: profileForm.full_name,
                      mobile: profileForm.mobile,
                      address: profileForm.address || undefined,
                      pin_code: profileForm.pin_code || undefined,
                    },
                    activeCode
                  );
                  setNotice("Profile information saved.");
                  await refreshData();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to save profile.");
                } finally {
                  setSavingProfile(false);
                }
              }}
              style={{ display: "grid", gap: 12 }}
            >
              <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "#4A1422" }}>
                User Information
              </div>
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>Name</div>
                <input
                  required
                  style={inputStyle}
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                />
              </div>
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>Email</div>
                <input
                  disabled
                  style={{ ...inputStyle, opacity: 0.72 }}
                  value={profile.email || ""}
                />
              </div>
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>Phone</div>
                <input
                  required
                  style={inputStyle}
                  value={profileForm.mobile}
                  onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
                <div>
                  <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>Address</div>
                  <input
                    style={inputStyle}
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  />
                </div>
                <div>
                  <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>PIN Code</div>
                  <input
                    style={inputStyle}
                    value={profileForm.pin_code}
                    onChange={(e) => setProfileForm({ ...profileForm, pin_code: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <button type="submit" disabled={savingProfile} style={btnStyle}>
                  {savingProfile ? "Saving..." : "Save Now"}
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                setNotice(null);
                if (pwForm.new_password.length < 8) {
                  setError("New password must be at least 8 characters.");
                  return;
                }
                if (pwForm.new_password !== pwForm.confirm_password) {
                  setError("New password and confirmation do not match.");
                  return;
                }
                setSavingPw(true);
                try {
                  await changePassword(token, {
                    current_password: pwForm.current_password,
                    new_password: pwForm.new_password,
                  });
                  setNotice("Password updated successfully.");
                  setPwForm({ current_password: "", new_password: "", confirm_password: "" });
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to update password.");
                } finally {
                  setSavingPw(false);
                }
              }}
              style={{
                borderTop: "1px solid rgba(74, 20, 34, 0.12)",
                paddingTop: 18,
                display: "grid",
                gap: 12,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "#4A1422" }}>
                Password
              </div>
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>
                  Current Password
                </div>
                <input
                  type="password"
                  required
                  style={inputStyle}
                  value={pwForm.current_password}
                  onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
                />
              </div>
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>
                  New Password
                </div>
                <input
                  type="password"
                  required
                  style={inputStyle}
                  value={pwForm.new_password}
                  onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                />
              </div>
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, marginBottom: 4 }}>
                  Confirm New Password
                </div>
                <input
                  type="password"
                  required
                  style={inputStyle}
                  value={pwForm.confirm_password}
                  onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })}
                />
              </div>
              <div>
                <button type="submit" disabled={savingPw} style={btnStyle}>
                  {savingPw ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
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
              background: "#FAF6F0",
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
              <div style={{ fontSize: "0.84rem", color: "#6B2D3D", marginTop: 4 }}>
                {plans.filter((p) => p.applies_to === "STUDENT_MEMBERSHIP").length > 0
                  ? `Active Plan: ${
                      plans.find((p) => p.applies_to === "STUDENT_MEMBERSHIP")?.title
                    } (${plans.find((p) => p.applies_to === "STUDENT_MEMBERSHIP")?.currency} ${
                      (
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
                      style={{ ...btnStyle, background: "#8B5E34" }}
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
                  style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0", fontSize: "0.84rem" }}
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
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!enrollForm.batch_id) return;
              setError(null);
              setNotice(null);
              void orgApi
                .createEnrollment(token, {
                  batch_id: enrollForm.batch_id,
                  target_user_code: activeCode,
                  enrollment_type: enrollForm.enrollment_type,
                })
                .then(() => {
                  setNotice("Batch enrollment confirmed.");
                  return refreshData();
                })
                .catch((err) =>
                  setError(err instanceof Error ? err.message : "Enrollment failed.")
                );
            }}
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
              value={enrollForm.batch_id}
              onChange={(e) => setEnrollForm({ ...enrollForm, batch_id: e.target.value })}
            >
              <option value="">Select Training Batch</option>
              {batches.map((b) => (
                <option key={b.batch_id} value={b.batch_id}>
                  {b.academy_name || "Academy"} · {b.name} ({b.seats_available}/{b.capacity} seats)
                </option>
              ))}
            </select>
            <select
              style={inputStyle}
              value={enrollForm.enrollment_type}
              onChange={(e) =>
                setEnrollForm({
                  ...enrollForm,
                  enrollment_type: e.target.value as "PRIMARY" | "CROSS_ACADEMY_TRAINING",
                })
              }
            >
              <option value="PRIMARY">Primary Academy Batch</option>
              <option value="CROSS_ACADEMY_TRAINING">Cross-Academy Training Access</option>
            </select>
            <button type="submit" style={btnStyle}>
              Enroll in Batch
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!transferForm.to_academy_id) return;
              setError(null);
              setNotice(null);
              void orgApi
                .requestTransfer(token, {
                  to_academy_id: transferForm.to_academy_id,
                  target_user_code: activeCode,
                  reason: transferForm.reason,
                  effective_date: transferForm.effective_date,
                })
                .then(() => {
                  setNotice("Academy transfer request submitted for releasing & receiving checks.");
                  setTransferForm((prev) => ({ ...prev, reason: "" }));
                  return refreshData();
                })
                .catch((err) =>
                  setError(err instanceof Error ? err.message : "Transfer request failed.")
                );
            }}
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
              value={transferForm.to_academy_id}
              onChange={(e) => setTransferForm({ ...transferForm, to_academy_id: e.target.value })}
            >
              <option value="">Target Academy for Transfer</option>
              {academies.map((a) => (
                <option key={a.academy_id} value={a.academy_id}>
                  {a.code} — {a.name} ({a.city})
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Transfer reason (e.g. Relocation)"
              style={inputStyle}
              value={transferForm.reason}
              onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
            />
            <input
              type="date"
              required
              style={inputStyle}
              value={transferForm.effective_date}
              onChange={(e) => setTransferForm({ ...transferForm, effective_date: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Request Academy Transfer
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!pcForm.academy_id) return;
              setError(null);
              setNotice(null);
              void orgApi
                .requestPersonalCoaching(token, {
                  academy_id: pcForm.academy_id,
                  coach_user_code: pcForm.coach_user_code,
                  target_user_code: activeCode,
                  schedule_notes: pcForm.schedule_notes || undefined,
                })
                .then(() => {
                  setNotice("Personal coaching request submitted for Admin approval.");
                  setPcForm((prev) => ({ ...prev, coach_user_code: "", schedule_notes: "" }));
                  return refreshData();
                })
                .catch((err) =>
                  setError(err instanceof Error ? err.message : "Personal coaching request failed.")
                );
            }}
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
              value={pcForm.academy_id}
              onChange={(e) => setPcForm({ ...pcForm, academy_id: e.target.value })}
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
              placeholder="Coach User ID (IRSSPL-CO-...)"
              style={inputStyle}
              value={pcForm.coach_user_code}
              onChange={(e) => setPcForm({ ...pcForm, coach_user_code: e.target.value })}
            />
            <input
              placeholder="Preferred schedule notes"
              style={inputStyle}
              value={pcForm.schedule_notes}
              onChange={(e) => setPcForm({ ...pcForm, schedule_notes: e.target.value })}
            />
            <button type="submit" style={btnStyle}>
              Request Personal Coaching
            </button>
          </form>

          <div style={{ display: "grid", gap: 8 }}>
            <strong>Active & Historical Enrollments ({enrollments.length})</strong>
            {enrollments.map((en) => (
              <div
                key={en.enrollment_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0", fontSize: "0.86rem" }}
              >
                <strong>{en.batch_name || en.batch_id}</strong> ({en.academy_name || "Academy"}) ·{" "}
                {en.enrollment_type} · <strong>{en.status}</strong>
              </div>
            ))}

            <strong style={{ marginTop: 6 }}>Academy Transfers ({transfers.length})</strong>
            {transfers.map((tr) => (
              <div
                key={tr.transfer_id}
                style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0", fontSize: "0.86rem" }}
              >
                <strong>
                  {tr.from_academy_name || "Unassigned"} → {tr.to_academy_name || tr.to_academy_id}
                </strong>{" "}
                · Status: <strong>{tr.status}</strong> (Releasing: {tr.releasing_check_status} ·
                Receiving: {tr.receiving_check_status}) · Effective {tr.effective_date}
              </div>
            ))}

            {personalCoaching.length > 0 && (
              <>
                <strong style={{ marginTop: 6 }}>Personal Coaching ({personalCoaching.length})</strong>
                {personalCoaching.map((pc) => (
                  <div
                    key={pc.coaching_id}
                    style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0", fontSize: "0.86rem" }}
                  >
                    Coach <strong>{pc.coach_user_code}</strong> ({pc.academy_name}) ·{" "}
                    <strong>{pc.status}</strong>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {tab === "safety" && (
        <div style={{ display: "grid", gap: 16 }}>
          {medical && (
            <div style={{ padding: 14, borderRadius: 12, background: "#FAF6F0" }}>
              <strong>
                Clearance Status: {medical.clearance_status} · Blood Group:{" "}
                {medical.blood_group || "Unset"}
              </strong>
              {medical.active_restrictions.map((ar) => (
                <div key={ar.restriction_id} style={{ color: "#7A1C24", fontSize: "0.86rem", marginTop: 4 }}>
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
              background: "#FAF6F0",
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
              background: "#FAF6F0",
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
              style={{ padding: "10px 14px", borderRadius: 12, background: "#FAF6F0", fontSize: "0.86rem" }}
            >
              <strong>
                [{inc.severity}] {inc.scope_type}
              </strong>{" "}
              · {inc.description} · Status: <strong>{inc.status}</strong>
            </div>
          ))}
        </div>
      )}

      {tab === "league" && (
        <div style={{ display: "grid", gap: 12 }}>
          {teams.length === 0 ? (
            <p style={{ margin: 0, color: "#6B2D3D" }}>No league teams created yet.</p>
          ) : (
            teams.map((tm) => (
              <div
                key={tm.team_id}
                style={{ padding: 14, borderRadius: 14, background: "#FAF6F0", display: "grid", gap: 8 }}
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
        <div style={{ display: "grid", gap: 16 }}>
          {invoices.length === 0 ? (
            <p style={{ margin: 0, color: "#6B2D3D" }}>No invoices found.</p>
          ) : (
            invoices.map((inv) => (
              <div
                key={inv.invoice_id}
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#FAF6F0",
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
                  <div style={{ fontSize: "0.82rem", color: "#6B2D3D" }}>
                    {inv.currency} {(inv.amount_minor / 100).toFixed(2)} ·{" "}
                    <strong>{inv.status}</strong>
                    {inv.payment_ref ? ` · Ref: ${inv.payment_ref}` : ""}
                  </div>
                </div>
                {inv.status === "PENDING" && (
                  <button
                    type="button"
                    style={btnStyle}
                    onClick={() =>
                      void bilFinSpnApi
                        .createPaymentIntent(token, {
                          invoice_id: inv.invoice_id,
                          method: "UPI",
                          idempotency_key: `upi-${inv.invoice_id}`,
                        })
                        .then((res) => {
                          setNotice(
                            `UPI Payment Intent created (${res.transaction_ref}). Complete payment or submit bank proof below.`
                          );
                          setOfflinePayForm((prev) => ({
                            ...prev,
                            invoice_id: inv.invoice_id,
                            amount_minor: inv.amount_minor,
                          }));
                        })
                        .catch((err) =>
                          setError(err instanceof Error ? err.message : "Payment intent failed.")
                        )
                    }
                  >
                    Initiate UPI Payment
                  </button>
                )}
              </div>
            ))
          )}

          {invoices.some((i) => i.status === "PENDING") && (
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
                gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                gap: 10,
                background: "#FAF6F0",
                padding: 16,
                borderRadius: 14,
              }}
            >
              <select
                required
                style={inputStyle}
                value={offlinePayForm.invoice_id}
                onChange={(e) => setOfflinePayForm({ ...offlinePayForm, invoice_id: e.target.value })}
              >
                <option value="">Select Pending Invoice</option>
                {invoices
                  .filter((i) => i.status === "PENDING")
                  .map((i) => (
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

          {refunds.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <strong>Refund Requests ({refunds.length})</strong>
              {refunds.map((rf) => (
                <div
                  key={rf.refund_id}
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#FAF6F0", fontSize: "0.84rem" }}
                >
                  INR {(rf.amount_minor / 100).toFixed(2)} · {rf.reason} ·{" "}
                  <strong>{rf.status}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "consent" && consent && (
        <div style={{ display: "grid", gap: 16 }}>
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
              background: "#FAF6F0",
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
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#FAF6F0", fontSize: "0.84rem" }}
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
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#FAF6F0", fontSize: "0.84rem" }}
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
                  style={{ padding: "8px 12px", borderRadius: 10, background: "#FAF6F0", fontSize: "0.84rem" }}
                >
                  {pt.reason} · <strong>{pt.status}</strong>
                </div>
              ))}
            </div>
          )}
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
      navItems={TABS}
      defaultNavKey="profile"
    >
      {(user, token, activeTab) => (
        <StudentWorkspace user={user} token={token} activeTab={activeTab as TabKey} />
      )}
    </ProtectedPortalGate>
  );
}
