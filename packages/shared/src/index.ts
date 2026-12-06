export type UserRole = "PUBLIC" | "STUDENT" | "COACH" | "ADMIN" | "SUPER_ADMIN";

export type PortalKey = "public" | "student" | "coach" | "admin" | "superadmin";

export interface ApiErrorPayload {
  code: string;
  message: string;
  field_errors?: Record<string, string[]>;
  trace_id?: string;
}

export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  database: "connected" | "unavailable";
  environment: string;
}

export interface AuthUser {
  account_id: string;
  user_code: string;
  full_name: string;
  email: string | null;
  role: UserRole;
  status: string;
  mfa_verified: boolean;
  permissions: Record<string, Record<string, unknown>>;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user_code: string;
  role: UserRole;
  status: string;
  mfa_required: boolean;
}

export const PORTAL_CONFIG: Record<
  PortalKey,
  { title: string; role: UserRole; defaultPort: number; description: string }
> = {
  public: {
    title: "IRSSPL — Indian Roller Speed Skating Premier League",
    role: "PUBLIC",
    defaultPort: 3000,
    description: "Public website, landing experience, onboarding, and external competition QR.",
  },
  student: {
    title: "IRSSPL Student & Parent Portal",
    role: "STUDENT",
    defaultPort: 3001,
    description: "Athlete & guardian profiles, memberships, training, and competitions.",
  },
  coach: {
    title: "IRSSPL Coach Portal",
    role: "COACH",
    defaultPort: 3002,
    description: "Assigned batches, attendance, stopwatch timing, and event coaching.",
  },
  admin: {
    title: "IRSSPL Central Admin Portal",
    role: "ADMIN",
    defaultPort: 3003,
    description: "Central task queue, verifications, academy ops, events, and results.",
  },
  superadmin: {
    title: "IRSSPL Super Admin Portal",
    role: "SUPER_ADMIN",
    defaultPort: 3004,
    description: "Organization governance, academies, permissions, rulebooks, and audit.",
  },
};

export function getApiBaseUrl(): string {
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  return "http://127.0.0.1:8000";
}

export async function fetchApiHealth(apiBaseUrl: string): Promise<HealthResponse> {
  const base = apiBaseUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}/api/v1/health`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return (await res.json()) as HealthResponse;
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: { message?: string } | string };
    if (typeof data.detail === "string") return data.detail;
    if (data.detail?.message) return data.detail.message;
  } catch {
    // ignore parse failure
  }
  return `Request failed (${res.status})`;
}

export async function loginWithUserCode(
  userCode: string,
  password: string,
  apiBaseUrl = getApiBaseUrl()
): Promise<LoginResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_code: userCode.trim(), password }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as LoginResponse;
}

export async function verifyMfaCode(
  pendingToken: string,
  code: string,
  apiBaseUrl = getApiBaseUrl()
): Promise<LoginResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/auth/mfa/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${pendingToken}`,
    },
    body: JSON.stringify({ code: code.trim() }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as LoginResponse;
}

export async function fetchCurrentUser(
  token: string,
  apiBaseUrl = getApiBaseUrl()
): Promise<AuthUser> {
  const res = await fetch(`${apiBaseUrl}/api/v1/me`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as AuthUser;
}

export async function logoutSession(
  token: string,
  apiBaseUrl = getApiBaseUrl()
): Promise<void> {
  await fetch(`${apiBaseUrl}/api/v1/auth/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export interface StudentRegistrationPayload {
  google_email: string;
  full_name: string;
  dob: string;
  gender: string;
  blood_group: string;
  mobile: string;
  address: string;
  pin_code: string;
  academy_preference: string;
  skate_type: "QUAD" | "INLINE";
  skill_level: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  medical_notes?: string;
  fitness_declared: boolean;
  media_consent: boolean;
  guardian_name?: string;
  guardian_email?: string;
  guardian_relationship?: string;
  guardian_consent_verified: boolean;
}

export interface CoachRegistrationPayload {
  google_email: string;
  full_name: string;
  dob: string;
  gender: string;
  blood_group?: string;
  mobile: string;
  address: string;
  pin_code: string;
  academy_preference: string;
  coach_experience_years: number;
  coach_specialty: string;
  coach_education: string;
  coach_certifications?: string;
  coach_prior_academy?: string;
  coach_references?: string;
  coach_background_consent: boolean;
}

export interface RegistrationSubmitResponse {
  application_id: string;
  application_type: "STUDENT" | "COACH";
  status: string;
  is_minor: boolean;
  duplicate_flag: boolean;
  message: string;
}

export interface RegistrationStatusResponse {
  application_id: string;
  application_type: string;
  full_name: string;
  status: string;
  duplicate_flag: boolean;
  created_at: string;
  history: Array<{
    from_status: string | null;
    to_status: string;
    note: string | null;
    created_at: string;
  }>;
}

export interface VenueQrMetadata {
  qr_id: string;
  event_code: string;
  event_title: string;
  participant_type: "EXTERNAL_ATHLETE" | "EXTERNAL_COACH";
  expires_at: string;
  external_only: boolean;
  member_redirect_url: string;
}

export interface SpotRegisterPayload {
  full_name: string;
  dob: string;
  gender: string;
  mobile: string;
  email: string;
  skate_type?: "QUAD" | "INLINE";
  category?: string;
  club_or_academy?: string;
  accompanying_athlete_ref?: string;
  guardian_consent_verified: boolean;
}

export interface SpotRegisterResponse {
  external_reg_id: string;
  accreditation_code: string;
  event_code: string;
  participant_type: string;
  status: string;
  grants_annual_membership: boolean;
  message: string;
}

export interface PublicVerifyResponse {
  valid: boolean;
  user_code: string;
  full_name: string;
  member_type: string;
  academy_name: string | null;
  skate_type: string | null;
  membership_status: string;
  valid_until: string | null;
  revoked_at: string | null;
  stale_warning: string;
}

export class ExistingMemberRedirectError extends Error {
  redirectUrl: string;
  constructor(message: string, redirectUrl: string) {
    super(message);
    this.redirectUrl = redirectUrl;
  }
}

export function getPortalUrl(portal: Exclude<PortalKey, "public">): string {
  const port = PORTAL_CONFIG[portal].defaultPort;
  if (typeof process !== "undefined") {
    const envMap: Record<Exclude<PortalKey, "public">, string | undefined> = {
      student: process.env.NEXT_PUBLIC_STUDENT_PORTAL_URL,
      coach: process.env.NEXT_PUBLIC_COACH_PORTAL_URL,
      admin: process.env.NEXT_PUBLIC_ADMIN_PORTAL_URL,
      superadmin: process.env.NEXT_PUBLIC_SUPERADMIN_PORTAL_URL,
    };
    const configured = envMap[portal];
    if (configured) return configured.replace(/\/+$/, "");
  }
  return `http://localhost:${port}`;
}

export async function submitStudentRegistration(
  payload: StudentRegistrationPayload,
  apiBaseUrl = getApiBaseUrl()
): Promise<RegistrationSubmitResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/registrations/student`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as RegistrationSubmitResponse;
}

export async function submitCoachRegistration(
  payload: CoachRegistrationPayload,
  apiBaseUrl = getApiBaseUrl()
): Promise<RegistrationSubmitResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/registrations/coach`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as RegistrationSubmitResponse;
}

export async function fetchRegistrationStatus(
  applicationId: string,
  apiBaseUrl = getApiBaseUrl()
): Promise<RegistrationStatusResponse> {
  const res = await fetch(
    `${apiBaseUrl}/api/v1/registrations/${encodeURIComponent(applicationId)}/status`,
    { headers: { Accept: "application/json" }, cache: "no-store" }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as RegistrationStatusResponse;
}

export async function fetchVenueQrMetadata(
  token: string,
  apiBaseUrl = getApiBaseUrl()
): Promise<VenueQrMetadata> {
  const res = await fetch(
    `${apiBaseUrl}/api/v1/public/spot-register/${encodeURIComponent(token)}`,
    { headers: { Accept: "application/json" }, cache: "no-store" }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as VenueQrMetadata;
}

export async function submitSpotRegistration(
  token: string,
  payload: SpotRegisterPayload,
  apiBaseUrl = getApiBaseUrl()
): Promise<SpotRegisterResponse> {
  const res = await fetch(
    `${apiBaseUrl}/api/v1/public/spot-register/${encodeURIComponent(token)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  if (res.status === 409) {
    try {
      const data = (await res.json()) as {
        detail?: { code?: string; message?: string; redirect_url?: string };
      };
      if (data.detail?.code === "EXISTING_MEMBER_REDIRECT") {
        throw new ExistingMemberRedirectError(
          data.detail.message || "Existing members must sign in.",
          data.detail.redirect_url || "/login"
        );
      }
    } catch (err) {
      if (err instanceof ExistingMemberRedirectError) throw err;
    }
  }
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as SpotRegisterResponse;
}

export async function fetchPublicVerification(
  token: string,
  apiBaseUrl = getApiBaseUrl()
): Promise<PublicVerifyResponse> {
  const res = await fetch(
    `${apiBaseUrl}/api/v1/public/verify/${encodeURIComponent(token)}`,
    { headers: { Accept: "application/json" }, cache: "no-store" }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as PublicVerifyResponse;
}

export interface SuperAdminOverview {
  academies_total: number;
  academies_active: number;
  admin_accounts: number;
  active_fee_plans: number;
  published_rulebooks: number;
  pending_approvals: number;
  audit_events: number;
}

export interface AcademyItem {
  academy_id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pin_code: string;
  capacity: number;
  status: "ACTIVE" | "INACTIVE";
  created_at: string;
}

export interface AdminAccountItem {
  account_id: string;
  user_code: string;
  full_name: string;
  email: string | null;
  status: string;
  mfa_enabled: boolean;
  permissions: Record<string, Record<string, unknown>>;
  available_permissions: string[];
}

export interface FeePlanItem {
  fee_plan_id: string;
  plan_code: string;
  title: string;
  applies_to: string;
  amount_minor: number;
  currency: string;
  billing_cycle: string;
  is_active: boolean;
}

export interface RulebookItem {
  rule_version_id: string;
  version_code: string;
  title: string;
  discipline: string;
  scoring_rules: Record<string, unknown>;
  effective_from: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
}

export interface MasterSettingItem {
  setting_key: string;
  setting_value: Record<string, unknown>;
  description: string;
  updated_at: string;
}

export interface CriticalApprovalItem {
  task_id: string;
  task_type: string;
  object_id: string;
  status: string;
  version: number;
  assigned_admin_id: string | null;
  decided_by: string | null;
  decision_reason: string | null;
  created_at: string;
}

export interface AuditLogItem {
  audit_id: string;
  actor_account_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

async function authedJson<T>(
  path: string,
  token: string,
  init?: RequestInit,
  apiBaseUrl = getApiBaseUrl()
): Promise<T> {
  const res = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as T;
}

export const superAdminApi = {
  overview: (token: string) =>
    authedJson<SuperAdminOverview>("/api/v1/superadmin/overview", token),
  listAcademies: (token: string) =>
    authedJson<AcademyItem[]>("/api/v1/superadmin/academies", token),
  createAcademy: (
    token: string,
    payload: {
      code: string;
      name: string;
      address: string;
      city: string;
      district: string;
      state: string;
      pin_code: string;
      capacity: number;
    }
  ) =>
    authedJson<{ academy_id: string; code: string; status: string }>(
      "/api/v1/superadmin/academies",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  updateAcademyStatus: (token: string, academyId: string, status: "ACTIVE" | "INACTIVE") =>
    authedJson<{ academy_id: string; status: string }>(
      `/api/v1/superadmin/academies/${encodeURIComponent(academyId)}`,
      token,
      { method: "PATCH", body: JSON.stringify({ status }) }
    ),
  listAdmins: (token: string) =>
    authedJson<AdminAccountItem[]>("/api/v1/superadmin/admins", token),
  createAdmin: (
    token: string,
    payload: { full_name: string; email: string; permissions: string[] }
  ) =>
    authedJson<{ user_code: string; setup_token: string }>(
      "/api/v1/admin/accounts",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listFeePlans: (token: string) =>
    authedJson<FeePlanItem[]>("/api/v1/superadmin/fee-plans", token),
  createFeePlan: (
    token: string,
    payload: {
      plan_code: string;
      title: string;
      applies_to: string;
      amount_minor: number;
      currency: string;
      billing_cycle: string;
    }
  ) =>
    authedJson<{ fee_plan_id: string; plan_code: string }>(
      "/api/v1/superadmin/fee-plans",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  toggleFeePlan: (token: string, feePlanId: string, is_active: boolean) =>
    authedJson<{ fee_plan_id: string; is_active: boolean }>(
      `/api/v1/superadmin/fee-plans/${encodeURIComponent(feePlanId)}`,
      token,
      { method: "PATCH", body: JSON.stringify({ is_active }) }
    ),
  listRulebooks: (token: string) =>
    authedJson<RulebookItem[]>("/api/v1/superadmin/rulebooks", token),
  createRulebook: (
    token: string,
    payload: {
      version_code: string;
      title: string;
      discipline: string;
      scoring_rules: Record<string, unknown>;
    }
  ) =>
    authedJson<{ rule_version_id: string; version_code: string; status: string }>(
      "/api/v1/superadmin/rulebooks",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  publishRulebook: (token: string, ruleVersionId: string) =>
    authedJson<{ rule_version_id: string; status: string }>(
      `/api/v1/superadmin/rulebooks/${encodeURIComponent(ruleVersionId)}/publish`,
      token,
      { method: "POST" }
    ),
  listSettings: (token: string) =>
    authedJson<MasterSettingItem[]>("/api/v1/superadmin/settings", token),
  upsertSetting: (
    token: string,
    key: string,
    payload: { setting_value: Record<string, unknown>; description: string }
  ) =>
    authedJson<MasterSettingItem>(
      `/api/v1/superadmin/settings/${encodeURIComponent(key)}`,
      token,
      { method: "PUT", body: JSON.stringify(payload) }
    ),
  listApprovals: (token: string) =>
    authedJson<CriticalApprovalItem[]>("/api/v1/superadmin/approvals", token),
  decideApproval: (
    token: string,
    taskId: string,
    decision: "APPROVED" | "REJECTED" | "CORRECTION_REQUIRED",
    reason: string
  ) =>
    authedJson<{ task_id: string; status: string }>(
      `/api/v1/superadmin/approvals/${encodeURIComponent(taskId)}/decision`,
      token,
      { method: "POST", body: JSON.stringify({ decision, reason }) }
    ),
  listAuditLogs: (token: string) =>
    authedJson<AuditLogItem[]>("/api/v1/superadmin/audit-logs?limit=50", token),
};

export interface AdminOverview {
  pending_registrations: number;
  guardian_links: number;
  active_batches: number;
  competitions: number;
  pending_invoices: number;
  open_tasks: number;
}

export interface AdminRegistrationItem {
  application_id: string;
  application_type: "STUDENT" | "COACH";
  status: string;
  full_name: string;
  google_email: string;
  mobile: string;
  academy_preference: string | null;
  skate_type: string | null;
  duplicate_flag: boolean;
  guardian_consent_verified: boolean;
  created_at: string;
}

export interface AdminGuardianLinkItem {
  link_id: string;
  guardian_name: string;
  guardian_email: string;
  relationship: string;
  athlete_name: string;
  verification_status: "PENDING" | "VERIFIED" | "REVOKED";
  created_at: string;
}

export interface BatchItem {
  batch_id: string;
  academy_id: string;
  name: string;
  category: string;
  schedule_summary: string;
  capacity: number;
  coach_user_code: string | null;
  status: string;
}

export interface CompetitionItem {
  event_id: string;
  event_code: string;
  title: string;
  venue: string;
  event_tier: string;
  starts_at: string;
  ends_at: string;
  rule_version_code: string | null;
  status: string;
}

export interface VenueQrItem {
  qr_id: string;
  event_code: string;
  event_title: string;
  participant_type: string;
  status: string;
  expires_at: string;
}

export interface CompetitionResultItem {
  result_id: string;
  event_id: string;
  athlete_code: string;
  athlete_name: string;
  category: string;
  position: number;
  official_time_ms: number;
  points: number;
  result_status: "PROVISIONAL" | "FINAL";
  qualification_confirmed: boolean;
}

export interface InvoiceItem {
  invoice_id: string;
  invoice_number: string;
  person_email: string;
  user_code: string | null;
  description: string;
  amount_minor: number;
  currency: string;
  status: "PENDING" | "PAID" | "CANCELLED";
  payment_ref: string | null;
}

export interface AdminTaskItem {
  task_id: string;
  task_type: string;
  object_id: string;
  status: string;
  version: number;
  assigned_admin_id: string | null;
}

export const adminOpsApi = {
  overview: (token: string) =>
    authedJson<AdminOverview>("/api/v1/admin/ops/overview", token),
  listTasks: (token: string) =>
    authedJson<AdminTaskItem[]>("/api/v1/admin/tasks", token),
  claimTask: (token: string, taskId: string, expectedVersion: number) =>
    authedJson<{ task_id: string; status: string; version: number }>(
      `/api/v1/admin/tasks/${encodeURIComponent(taskId)}/claim`,
      token,
      { method: "POST", body: JSON.stringify({ expected_version: expectedVersion }) }
    ),
  decideTask: (
    token: string,
    taskId: string,
    expectedVersion: number,
    decision: "APPROVED" | "REJECTED" | "CORRECTION_REQUIRED",
    reason: string
  ) =>
    authedJson<{ task_id: string; status: string; version: number }>(
      `/api/v1/admin/tasks/${encodeURIComponent(taskId)}/decision`,
      token,
      {
        method: "POST",
        body: JSON.stringify({ expected_version: expectedVersion, decision, reason }),
      }
    ),
  listRegistrations: (token: string) =>
    authedJson<AdminRegistrationItem[]>("/api/v1/admin/ops/registrations", token),
  verifyRegistration: (
    token: string,
    applicationId: string,
    decision: "APPROVED" | "REJECTED" | "CORRECTION_REQUIRED",
    note: string
  ) =>
    authedJson<{
      application_id: string;
      status: string;
      issued_user_code: string | null;
      setup_token: string | null;
    }>(
      `/api/v1/admin/ops/registrations/${encodeURIComponent(applicationId)}/verify`,
      token,
      { method: "POST", body: JSON.stringify({ decision, note }) }
    ),
  listGuardianLinks: (token: string) =>
    authedJson<AdminGuardianLinkItem[]>("/api/v1/admin/ops/guardian-links", token),
  updateGuardianLink: (
    token: string,
    linkId: string,
    verificationStatus: "VERIFIED" | "REVOKED"
  ) =>
    authedJson<{ link_id: string; verification_status: string }>(
      `/api/v1/admin/ops/guardian-links/${encodeURIComponent(linkId)}`,
      token,
      { method: "PATCH", body: JSON.stringify({ verification_status: verificationStatus }) }
    ),
  listActiveAcademies: (token: string) =>
    authedJson<Array<{ academy_id: string; code: string; name: string }>>(
      "/api/v1/admin/ops/academies",
      token
    ),
  listBatches: (token: string) =>
    authedJson<BatchItem[]>("/api/v1/admin/ops/batches", token),
  createBatch: (
    token: string,
    payload: {
      academy_id: string;
      name: string;
      category: string;
      schedule_summary: string;
      capacity: number;
      coach_user_code?: string;
    }
  ) =>
    authedJson<{ batch_id: string; name: string }>(
      "/api/v1/admin/ops/batches",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listCompetitions: (token: string) =>
    authedJson<CompetitionItem[]>("/api/v1/admin/ops/competitions", token),
  createCompetition: (
    token: string,
    payload: {
      event_code: string;
      title: string;
      venue: string;
      event_tier: "ORDINARY" | "MAJOR";
      starts_at: string;
      ends_at: string;
    }
  ) =>
    authedJson<{ event_id: string; event_code: string }>(
      "/api/v1/admin/ops/competitions",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listVenueQrs: (token: string) =>
    authedJson<VenueQrItem[]>("/api/v1/admin/ops/venue-qrs", token),
  createVenueQr: (
    token: string,
    payload: {
      event_code: string;
      event_title: string;
      participant_type: "EXTERNAL_ATHLETE" | "EXTERNAL_COACH";
      ttl_hours: number;
    }
  ) =>
    authedJson<{ qr_id: string; qr_token: string; spot_register_url: string }>(
      "/api/v1/public/venue-qr",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listResults: (token: string) =>
    authedJson<CompetitionResultItem[]>("/api/v1/admin/ops/results", token),
  confirmResult: (token: string, resultId: string) =>
    authedJson<{ result_id: string; result_status: string }>(
      `/api/v1/admin/ops/results/${encodeURIComponent(resultId)}/confirm`,
      token,
      { method: "POST" }
    ),
  listInvoices: (token: string) =>
    authedJson<InvoiceItem[]>("/api/v1/admin/ops/invoices", token),
  createInvoice: (
    token: string,
    payload: {
      person_email: string;
      user_code?: string;
      description: string;
      amount_minor: number;
    }
  ) =>
    authedJson<{ invoice_id: string; invoice_number: string }>(
      "/api/v1/admin/ops/invoices",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  markInvoicePaid: (token: string, invoiceId: string, payment_ref: string) =>
    authedJson<{ invoice_id: string; status: string }>(
      `/api/v1/admin/ops/invoices/${encodeURIComponent(invoiceId)}/mark-paid`,
      token,
      { method: "POST", body: JSON.stringify({ payment_ref }) }
    ),
};

export interface StudentProfileOption {
  user_code: string;
  full_name: string;
  relationship: "SELF" | "WARD";
}

export interface StudentProfileDetail {
  user_code: string;
  full_name: string;
  email: string | null;
  mobile: string | null;
  account_status: string;
  skate_type: string | null;
  skill_level: string | null;
  academy_preference: string | null;
  blood_group: string | null;
  dob: string | null;
}

export interface StudentMembershipDetail {
  user_code: string;
  full_name: string;
  status: string;
  card_number: string | null;
  academy_name: string | null;
  skate_type: string | null;
  valid_from: string | null;
  valid_until: string | null;
  verify_url: string | null;
}

export interface StudentTrainingSummary {
  attendance_percentage: number;
  attendance: Array<{
    attendance_id: string;
    batch_name: string;
    session_date: string;
    status: string;
    notes: string | null;
  }>;
  leave_requests: Array<{
    leave_id: string;
    from_date: string;
    to_date: string;
    reason: string;
    status: string;
  }>;
}

export interface StudentAnalyticsData {
  training_timings: Array<{
    timing_id: string;
    session_label: string;
    distance_m: number;
    elapsed_ms: number;
    is_official: boolean;
    recorded_at: string;
  }>;
  official_results: Array<{
    result_id: string;
    category: string;
    position: number;
    official_time_ms: number;
    points: number;
    result_status: string;
  }>;
}

export interface StudentCompetitionsData {
  competitions: Array<{
    event_id: string;
    event_code: string;
    title: string;
    venue: string;
    starts_at: string;
    status: string;
  }>;
  my_entries: Array<{
    entry_id: string;
    event_id: string;
    event_code: string;
    category: string;
    coach_user_code: string | null;
    byoc_status: string;
    status: string;
  }>;
}

export interface StudentConsentData {
  user_code: string;
  media_consent: boolean;
  marketing_consent: boolean;
  policy_version: string;
}

function withTarget(path: string, targetUserCode?: string): string {
  if (!targetUserCode) return path;
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}target_user_code=${encodeURIComponent(targetUserCode)}`;
}

export const studentApi = {
  listProfiles: (token: string) =>
    authedJson<StudentProfileOption[]>("/api/v1/student/children", token),
  profile: (token: string, targetUserCode?: string) =>
    authedJson<StudentProfileDetail>(withTarget("/api/v1/student/profile", targetUserCode), token),
  membership: (token: string, targetUserCode?: string) =>
    authedJson<StudentMembershipDetail>(
      withTarget("/api/v1/student/membership", targetUserCode),
      token
    ),
  training: (token: string, targetUserCode?: string) =>
    authedJson<StudentTrainingSummary>(
      withTarget("/api/v1/student/training", targetUserCode),
      token
    ),
  submitLeave: (
    token: string,
    payload: { from_date: string; to_date: string; reason: string },
    targetUserCode?: string
  ) =>
    authedJson<{ leave_id: string; status: string }>(
      withTarget("/api/v1/student/leave-requests", targetUserCode),
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  analytics: (token: string, targetUserCode?: string) =>
    authedJson<StudentAnalyticsData>(
      withTarget("/api/v1/student/analytics", targetUserCode),
      token
    ),
  competitions: (token: string, targetUserCode?: string) =>
    authedJson<StudentCompetitionsData>(
      withTarget("/api/v1/student/competitions", targetUserCode),
      token
    ),
  enterCompetition: (
    token: string,
    eventId: string,
    payload: { category: string; coach_user_code?: string },
    targetUserCode?: string
  ) =>
    authedJson<{ entry_id: string; event_code: string; byoc_status: string }>(
      withTarget(`/api/v1/student/competitions/${encodeURIComponent(eventId)}/enter`, targetUserCode),
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  invoices: (token: string, targetUserCode?: string) =>
    authedJson<InvoiceItem[]>(withTarget("/api/v1/student/invoices", targetUserCode), token),
  consent: (token: string, targetUserCode?: string) =>
    authedJson<StudentConsentData>(withTarget("/api/v1/student/consent", targetUserCode), token),
  updateConsent: (
    token: string,
    payload: { media_consent: boolean; marketing_consent: boolean },
    targetUserCode?: string
  ) =>
    authedJson<StudentConsentData>(withTarget("/api/v1/student/consent", targetUserCode), token, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};

export interface CoachOverview {
  user_code: string;
  account_status: string;
  verification_status: string;
  assigned_batches: number;
  pending_byoc: number;
  assessments_count: number;
}

export interface CoachBatchItem {
  batch_id: string;
  name: string;
  category: string;
  schedule_summary: string;
  capacity: number;
  coach_user_code: string | null;
}

export interface CoachAttendanceItem {
  attendance_id: string;
  user_code: string;
  batch_name: string;
  session_date: string;
  status: string;
  notes: string | null;
}

export interface CoachTimingItem {
  timing_id: string;
  user_code: string;
  session_label: string;
  distance_m: number;
  elapsed_ms: number;
  recorded_at: string;
}

export interface CoachAssessmentItem {
  assessment_id: string;
  athlete_user_code: string;
  coach_user_code: string;
  goal: string;
  feedback: string;
  rating: number;
  created_at: string;
}

export interface CoachByocItem {
  entry_id: string;
  event_code: string;
  athlete_user_code: string;
  category: string;
  coach_user_code: string | null;
  byoc_status: string;
}

export const coachApi = {
  overview: (token: string) =>
    authedJson<CoachOverview>("/api/v1/coach/overview", token),
  listBatches: (token: string) =>
    authedJson<CoachBatchItem[]>("/api/v1/coach/batches", token),
  listAttendance: (token: string) =>
    authedJson<CoachAttendanceItem[]>("/api/v1/coach/attendance", token),
  markAttendance: (
    token: string,
    payload: {
      user_code: string;
      batch_name: string;
      session_date: string;
      status: "PRESENT" | "ABSENT" | "LATE";
      notes?: string;
    }
  ) =>
    authedJson<{ attendance_id: string; status: string }>(
      "/api/v1/coach/attendance",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listTimings: (token: string) =>
    authedJson<CoachTimingItem[]>("/api/v1/coach/timings", token),
  recordTiming: (
    token: string,
    payload: {
      athlete_user_code: string;
      session_label: string;
      distance_m: number;
      elapsed_ms: number;
      laps: Array<{ lap_number: number; duration_ms: number; distance_m: number }>;
    }
  ) =>
    authedJson<{ timing_id: string; elapsed_ms: number }>(
      "/api/v1/coach/timings",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listAssessments: (token: string) =>
    authedJson<CoachAssessmentItem[]>("/api/v1/coach/assessments", token),
  createAssessment: (
    token: string,
    payload: {
      athlete_user_code: string;
      goal: string;
      feedback: string;
      rating: number;
    }
  ) =>
    authedJson<{ assessment_id: string; rating: number }>(
      "/api/v1/coach/assessments",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listByoc: (token: string) =>
    authedJson<CoachByocItem[]>("/api/v1/coach/byoc-requests", token),
  respondByoc: (
    token: string,
    entryId: string,
    decision: "COACH_CONFIRMED" | "DECLINED"
  ) =>
    authedJson<{ entry_id: string; byoc_status: string }>(
      `/api/v1/coach/byoc-requests/${encodeURIComponent(entryId)}/respond`,
      token,
      { method: "POST", body: JSON.stringify({ decision }) }
    ),
};
