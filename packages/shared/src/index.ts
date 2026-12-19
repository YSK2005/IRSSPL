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
  rate_limiter_backend?: string;
  object_storage_backend?: string;
  redis_configured?: boolean;
  s3_configured?: boolean;
}

export interface AuthUser {
  account_id: string;
  user_code: string;
  full_name: string;
  email: string | null;
  role: UserRole;
  status: string;
  mfa_verified: boolean;
  mfa_enabled?: boolean;
  restricted_mode?: boolean;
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
    const data = (await res.json()) as {
      detail?:
        | { message?: string }
        | string
        | Array<{ loc?: Array<string | number>; msg?: string }>;
    };
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      return data.detail
        .map((item) => {
          const field = item.loc?.filter((p) => p !== "body").join(".");
          return field ? `${field}: ${item.msg || "Invalid value"}` : item.msg || "Invalid value";
        })
        .join(" · ");
    }
    if (!Array.isArray(data.detail) && data.detail?.message) return data.detail.message;
  } catch {
    // ignore parse failure
  }
  return `Request failed (${res.status})`;
}

export async function loginWithUserCode(
  userCode: string,
  password: string,
  apiBaseUrl = getApiBaseUrl(),
  roleCode?: UserRole
): Promise<LoginResponse> {
  const clean = userCode.trim();
  const res = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_code: clean,
      ...(clean.includes("@") ? { email: clean.toLowerCase() } : {}),
      ...(roleCode ? { role_code: roleCode } : {}),
      password,
    }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as LoginResponse;
}

export interface GoogleLoginPayload {
  id_token?: string;
  google_subject?: string;
  email?: string;
  role_code?: UserRole;
}

export async function loginWithGoogle(
  payload: GoogleLoginPayload,
  apiBaseUrl = getApiBaseUrl()
): Promise<LoginResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/auth/google/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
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

export async function logoutAllSessions(
  token: string,
  apiBaseUrl = getApiBaseUrl()
): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/v1/auth/logout-all`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export interface ActiveSessionItem {
  session_id: string;
  created_at: string;
  expires_at: string;
  mfa_verified: boolean;
  is_current: boolean;
}

export const accountSecurityApi = {
  changePassword: (
    token: string,
    payload: { current_password: string; new_password: string }
  ) =>
    authedJson<{ status: string }>("/api/v1/auth/change-password", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listSessions: (token: string) => authedJson<ActiveSessionItem[]>("/api/v1/auth/sessions", token),
  revokeSession: (token: string, sessionId: string) =>
    authedJson<{ status: string }>(`/api/v1/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, token, {
      method: "POST",
    }),
  enrollMfa: (token: string, payload?: { current_code?: string; recovery_token?: string }) =>
    authedJson<{ secret: string; provisioning_uri: string }>("/api/v1/auth/mfa/enroll", token, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),
  verifyMfa: (token: string, code: string) =>
    authedJson<LoginResponse>("/api/v1/auth/mfa/verify", token, {
      method: "POST",
      body: JSON.stringify({ code }),
    }),
  disableMfa: (token: string, payload: { current_code?: string; password?: string }) =>
    authedJson<{ status: string }>("/api/v1/auth/mfa/disable", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  recoverAccount: async (
    payload: { user_code: string; id_token?: string; google_subject?: string; email?: string },
    apiBaseUrl = getApiBaseUrl()
  ): Promise<{ recovery_token: string }> => {
    const res = await fetch(`${apiBaseUrl}/api/v1/auth/recover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res));
    return (await res.json()) as { recovery_token: string };
  },
  setupPassword: async (
    payload: { token: string; password: string },
    apiBaseUrl = getApiBaseUrl()
  ): Promise<{ status: string }> => {
    const res = await fetch(`${apiBaseUrl}/api/v1/auth/password/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res));
    return (await res.json()) as { status: string };
  },
  loginExternalCoach: async (
    payload: { accreditation_code: string; email: string },
    apiBaseUrl = getApiBaseUrl()
  ): Promise<LoginResponse> => {
    const res = await fetch(`${apiBaseUrl}/api/v1/auth/external-coach/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res));
    return (await res.json()) as LoginResponse;
  },
};

export interface StudentRegistrationPayload {
  google_email: string;
  full_name: string;
  dob: string;
  gender: string;
  blood_group: string;
  mobile: string;
  address: string;
  city?: string;
  district?: string;
  state?: string;
  pin_code: string;
  academy_preference?: string;
  skate_type?: "QUAD" | "INLINE";
  skill_level?: string;
  previous_experience?: string;
  previous_achievements?: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  medical_notes?: string;
  allergies?: string;
  fitness_declared: boolean;
  media_consent: boolean;
  terms_accepted?: boolean;
  privacy_accepted?: boolean;
  guardian_name?: string;
  guardian_email?: string;
  guardian_relationship?: string;
  guardian_consent_verified: boolean;
  aadhaar_number?: string;
  identity_verification_status?: "SKIPPED" | "NOT_VERIFIED" | "PENDING" | "VERIFIED";
  google_id_token?: string;
  google_subject?: string;
  password?: string;
  issue_instant_credentials?: boolean;
  photo_id?: string;
}

export interface CoachRegistrationPayload {
  google_email: string;
  full_name: string;
  dob: string;
  gender: string;
  blood_group?: string;
  mobile: string;
  address: string;
  city?: string;
  district?: string;
  state?: string;
  pin_code: string;
  academy_preference?: string;
  skate_type?: "QUAD" | "INLINE";
  coach_experience_years: number;
  coach_specialty: string;
  coach_education?: string;
  coach_certifications?: string;
  coach_prior_academy?: string;
  previous_achievements?: string;
  coach_references?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  fitness_declared?: boolean;
  coach_background_consent: boolean;
  code_of_conduct_accepted?: boolean;
  terms_accepted?: boolean;
  privacy_accepted?: boolean;
  aadhaar_number?: string;
  identity_verification_status?: "SKIPPED" | "NOT_VERIFIED" | "PENDING" | "VERIFIED";
  google_id_token?: string;
  google_subject?: string;
  password?: string;
  issue_instant_credentials?: boolean;
  photo_id?: string;
}

export interface RegistrationSubmitResponse {
  application_id: string;
  application_type: "STUDENT" | "COACH";
  status: string;
  is_minor: boolean;
  duplicate_flag: boolean;
  message: string;
  user_code?: string | null;
  issued_password?: string | null;
  aadhaar_masked?: string | null;
  access_token?: string | null;
  digital_card?: StudentMembershipDetail | null;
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

export function getPortalUrl(portal: PortalKey): string {
  if (typeof process !== "undefined") {
    const envMap: Record<PortalKey, string | undefined> = {
      public: process.env.NEXT_PUBLIC_PUBLIC_URL,
      student: process.env.NEXT_PUBLIC_STUDENT_URL || process.env.NEXT_PUBLIC_STUDENT_PORTAL_URL,
      coach: process.env.NEXT_PUBLIC_COACH_URL || process.env.NEXT_PUBLIC_COACH_PORTAL_URL,
      admin: process.env.NEXT_PUBLIC_ADMIN_URL || process.env.NEXT_PUBLIC_ADMIN_PORTAL_URL,
      superadmin:
        process.env.NEXT_PUBLIC_SUPERADMIN_URL || process.env.NEXT_PUBLIC_SUPERADMIN_PORTAL_URL,
    };
    const configured = envMap[portal];
    if (configured) return configured.replace(/\/+$/, "");
  }
  // Standalone development portals serve their own dashboard at the root.
  if (typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
      && /^300[1-4]$/.test(window.location.port)) {
    const ports = { public: 3000, student: 3001, coach: 3002, admin: 3003, superadmin: 3004 };
    return window.location.protocol + "//" + window.location.hostname + ":" + ports[portal];
  }
  const routeMap: Record<PortalKey, string> = {
    public: "",
    student: "/student",
    coach: "/coach",
    admin: "/admin",
    superadmin: "/superadmin",
  };
  return routeMap[portal];
}

export async function checkGoogleRegistration(
  payload: {
    id_token?: string;
    google_subject?: string;
    email: string;
    role_code: "STUDENT" | "COACH";
  },
  apiBaseUrl = getApiBaseUrl()
): Promise<{
  exists: boolean;
  user_code?: string;
  role?: string;
  status?: string;
  redirect_to?: string;
  message?: string;
  email?: string;
  google_subject?: string | null;
}> {
  const res = await fetch(`${apiBaseUrl}/api/v1/registrations/google/check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function getAadhaarStatus(
  apiBaseUrl = getApiBaseUrl()
): Promise<{ available: boolean; provider: string; status: string; message: string }> {
  const res = await fetch(`${apiBaseUrl}/api/v1/registrations/aadhaar/status`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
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

export interface UploadedCertificateFile {
  file_id: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
}

export interface UploadedPhotoFile {
  photo_id: string;
  photo_url: string;
  file_name: string;
  size_bytes: number;
}

export async function uploadProfilePhoto(
  file: File,
  apiBaseUrl = getApiBaseUrl()
): Promise<UploadedPhotoFile> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`${apiBaseUrl}/api/v1/registrations/photo`, {
    method: "POST",
    body,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as UploadedPhotoFile;
}

export async function changePassword(
  token: string,
  payload: { current_password: string; new_password: string },
  apiBaseUrl = getApiBaseUrl()
): Promise<{ status: string }> {
  return authedJson<{ status: string }>(
    "/api/v1/auth/password/change",
    token,
    { method: "POST", body: JSON.stringify(payload) },
    apiBaseUrl
  );
}

export async function uploadCoachCertificate(
  file: File,
  apiBaseUrl = getApiBaseUrl()
): Promise<UploadedCertificateFile> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`${apiBaseUrl}/api/v1/registrations/coach/certificates`, {
    method: "POST",
    body,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as UploadedCertificateFile;
}

export interface ParentRegistrationPayload {
  google_email: string;
  full_name: string;
  dob: string;
  gender: string;
  mobile: string;
  address: string;
  city?: string;
  district?: string;
  state?: string;
  pin_code: string;
  aadhaar_number?: string;
  identity_verification_status?: "SKIPPED" | "NOT_VERIFIED" | "PENDING" | "VERIFIED";
  google_id_token?: string;
  google_subject?: string;
  password?: string;
  terms_accepted?: boolean;
  privacy_accepted?: boolean;
  photo_id?: string;
}

export async function submitParentRegistration(
  payload: ParentRegistrationPayload,
  apiBaseUrl = getApiBaseUrl()
): Promise<RegistrationSubmitResponse> {
  const res = await fetch(`${apiBaseUrl}/api/v1/registrations/parent`, {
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
  academy_id?: string | null;
  academy_code?: string | null;
  academy_name?: string | null;
  effective_from?: string | null;
  effective_to?: string | null;
  notes?: string;
  is_active: boolean;
  updated_at?: string | null;
}

export interface PricingPolicies {
  discounts_scholarships: {
    sibling_discount_pct: number;
    merit_scholarship_pct: number;
    early_bird_discount_pct: number;
    max_discount_cap_pct: number;
    require_superadmin_approval_above_pct: number;
  };
  late_payment: {
    grace_period_days: number;
    late_fee_type: "FIXED" | "PERCENT";
    late_fee_value: number;
    auto_suspend_after_days: number;
  };
  refund_policy: {
    full_refund_before_days: number;
    partial_refund_pct: number;
    processing_fee_minor: number;
    non_refundable_categories: string[];
    superadmin_approval_above_minor: number;
  };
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
    authedJson<{ user_code: string; password_setup_token?: string; setup_token?: string }>(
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
      academy_id?: string | null;
      effective_from?: string | null;
      effective_to?: string | null;
      notes?: string;
    }
  ) =>
    authedJson<{ fee_plan_id: string; plan_code: string }>(
      "/api/v1/superadmin/fee-plans",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  updateFeePlan: (
    token: string,
    feePlanId: string,
    payload: {
      is_active?: boolean;
      title?: string;
      amount_minor?: number;
      billing_cycle?: string;
      academy_id?: string | null;
      clear_academy?: boolean;
      effective_from?: string | null;
      effective_to?: string | null;
      clear_effective_to?: boolean;
      notes?: string;
    }
  ) =>
    authedJson<{
      fee_plan_id: string;
      is_active: boolean;
      amount_minor: number;
      effective_from?: string | null;
      effective_to?: string | null;
    }>(`/api/v1/superadmin/fee-plans/${encodeURIComponent(feePlanId)}`, token, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  toggleFeePlan: (token: string, feePlanId: string, is_active: boolean) =>
    authedJson<{ fee_plan_id: string; is_active: boolean }>(
      `/api/v1/superadmin/fee-plans/${encodeURIComponent(feePlanId)}`,
      token,
      { method: "PATCH", body: JSON.stringify({ is_active }) }
    ),
  getPricingPolicies: (token: string) =>
    authedJson<PricingPolicies>("/api/v1/superadmin/pricing-policies", token),
  updatePricingPolicies: (token: string, payload: Partial<PricingPolicies>) =>
    authedJson<PricingPolicies>("/api/v1/superadmin/pricing-policies", token, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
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
  runRetention: (token: string) =>
    authedJson<{
      retention_days: number;
      purged_expired_sessions: number;
      purged_expired_tokens: number;
      active_legal_holds_skipped: number;
      executed_at: string;
    }>("/api/v1/superadmin/retention/run", token, { method: "POST" }),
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
  escalateTask: (token: string, taskId: string, expectedVersion: number, reason: string) =>
    authedJson<{ task_id: string; status: string; version: number }>(
      `/api/v1/admin/tasks/${encodeURIComponent(taskId)}/escalate`,
      token,
      { method: "POST", body: JSON.stringify({ expected_version: expectedVersion, reason }) }
    ),
  reassignTask: (
    token: string,
    taskId: string,
    expectedVersion: number,
    targetAdminUserCode: string,
    reason?: string
  ) =>
    authedJson<{ task_id: string; status: string; version: number; assigned_admin_user_code: string }>(
      `/api/v1/admin/tasks/${encodeURIComponent(taskId)}/reassign`,
      token,
      {
        method: "POST",
        body: JSON.stringify({
          expected_version: expectedVersion,
          target_admin_user_code: targetAdminUserCode,
          reason,
        }),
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
  account_type?: "PARENT" | "STUDENT";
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
  primary_academy_id?: string | null;
  blood_group: string | null;
  dob: string | null;
  address?: string | null;
  pin_code?: string | null;
  photo_url?: string | null;
}

export interface MembershipPeriodItem {
  period_id: string;
  invoice_id: string | null;
  fee_plan_code: string | null;
  valid_from: string | null;
  valid_until: string | null;
  status: string;
}

export interface StudentMembershipDetail {
  activation_ready?: boolean;
  membership_id?: string | null;
  card_id?: string | null;
  user_code: string;
  full_name: string;
  member_type?: string;
  status: string;
  card_number: string | null;
  academy_name: string | null;
  skate_type: string | null;
  valid_from: string | null;
  valid_until: string | null;
  invoice_id?: string | null;
  verify_url: string | null;
  signed_qr_payload?: string | null;
  qr_signature?: string | null;
  physical_card_requested?: boolean;
  issued_at?: string | null;
  expires_at?: string | null;
  revoked_at?: string | null;
  revocation_reason?: string | null;
  last_synced_at?: string | null;
  stale_warning?: string;
  periods?: MembershipPeriodItem[];
  dob?: string | null;
  blood_group?: string | null;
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
    event_tier?: string;
    starts_at: string;
    ends_at?: string;
    rule_version_code?: string | null;
    status: string;
    eligibility?: {
      eligible: boolean;
      requirements: string[];
      blocking_reasons: string[];
    };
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
  addChild: (
    token: string,
    payload: {
      full_name: string;
      dob: string;
      gender: string;
      blood_group: string;
      relationship: string;
      skate_type: "QUAD" | "INLINE";
      skill_level: string;
      academy_preference?: string;
      emergency_contact_name?: string;
      emergency_contact_phone?: string;
      medical_notes?: string;
      allergies?: string;
      fitness_declared: boolean;
      guardian_consent_verified: boolean;
      media_consent: boolean;
    }
  ) =>
    authedJson<{
      user_code: string;
      full_name: string;
      relationship: string;
      age: number;
    }>("/api/v1/student/children", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  profile: (token: string, targetUserCode?: string) =>
    authedJson<StudentProfileDetail>(withTarget("/api/v1/student/profile", targetUserCode), token),
  updateProfile: (
    token: string,
    payload: {
      full_name: string;
      mobile: string;
      address?: string;
      pin_code?: string;
      photo_id?: string;
    },
    targetUserCode?: string
  ) =>
    authedJson<StudentProfileDetail>(
      withTarget("/api/v1/student/profile", targetUserCode),
      token,
      { method: "PATCH", body: JSON.stringify(payload) }
    ),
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
  restricted_mode?: boolean;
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

export interface CoachAssignedStudentItem {
  user_code: string;
  full_name: string;
  status: string;
  batch_names?: string[];
}

export interface CoachWinItem {
  result_id: string;
  event_id: string;
  event_code: string;
  event_title: string;
  athlete_code: string;
  athlete_name: string;
  category: string;
  position: number;
  official_time_ms: number;
  points: number;
  result_status: string;
  created_at?: string;
}

export interface CoachWinsResponse {
  competitions: Array<{ event_id: string; event_code: string; title: string }>;
  wins: CoachWinItem[];
}

export const coachApi = {
  overview: (token: string) =>
    authedJson<CoachOverview>("/api/v1/coach/overview", token),
  listBatches: (token: string) =>
    authedJson<CoachBatchItem[]>("/api/v1/coach/batches", token),
  listStudents: (token: string) =>
    authedJson<CoachAssignedStudentItem[]>("/api/v1/coach/students", token),
  listInvoices: (token: string) =>
    authedJson<InvoiceItem[]>("/api/v1/coach/invoices", token),
  listWins: (token: string) =>
    authedJson<CoachWinsResponse>("/api/v1/coach/wins", token),
  recordWin: (
    token: string,
    payload: {
      athlete_user_code: string;
      event_id: string;
      category: string;
      position: number;
      official_time_ms: number;
      points?: number;
    }
  ) =>
    authedJson<{ result_id: string; athlete_code: string; position: number }>(
      "/api/v1/coach/wins",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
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
  getEmergencyMedical: (token: string, athleteUserCode: string) =>
    authedJson<{
      athlete_user_code: string;
      blood_group: string | null;
      allergies: string | null;
      emergency_contact_name: string;
      emergency_contact_phone: string;
      fitness_declared: boolean;
      clearance_status: string;
      active_restriction_reason: string | null;
    }>(`/api/v1/coach/students/${encodeURIComponent(athleteUserCode)}/emergency-medical`, token),
  sendBatchScheduleNotice: (
    token: string,
    batchId: string,
    payload: {
      notice_type: "RESCHEDULE" | "CANCEL" | "SUBSTITUTE_REQUEST";
      session_date: string;
      details: string;
    }
  ) =>
    authedJson<{
      batch_id: string;
      batch_name: string;
      notice_type: string;
      session_date: string;
      notified_athletes_count: number;
    }>(`/api/v1/coach/batches/${encodeURIComponent(batchId)}/schedule-notice`, token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export interface OrgAcademyItem {
  academy_id: string;
  code: string;
  name: string;
  city: string;
  district: string;
  state: string;
  capacity: number;
}

export interface OrgBatchItem {
  batch_id: string;
  academy_id: string;
  academy_name: string | null;
  name: string;
  category: string;
  schedule_summary: string;
  capacity: number;
  enrolled_count: number;
  seats_available: number;
  coach_user_code: string | null;
}

export interface EnrollmentItem {
  enrollment_id: string;
  athlete_user_code: string;
  academy_id: string;
  academy_name: string | null;
  batch_id: string;
  batch_name: string | null;
  enrollment_type: "PRIMARY" | "CROSS_ACADEMY_TRAINING";
  starts_on: string;
  status: string;
}

export interface CoachAssignmentItem {
  assignment_id: string;
  coach_user_code: string;
  academy_id: string;
  batch_id: string;
  batch_name: string | null;
  is_substitute: boolean;
  effective_from: string;
  effective_to: string | null;
  status: string;
}

export interface PersonalCoachingItem {
  coaching_id: string;
  athlete_user_code: string;
  coach_user_code: string;
  academy_id: string;
  academy_name: string | null;
  schedule_notes: string | null;
  status: string;
  created_at: string;
}

export interface AcademyTransferItem {
  transfer_id: string;
  athlete_user_code: string;
  from_academy_id: string | null;
  from_academy_name: string | null;
  to_academy_id: string;
  to_academy_name: string | null;
  reason: string;
  releasing_check_status: "PENDING" | "APPROVED" | "REJECTED";
  releasing_note: string | null;
  receiving_check_status: "PENDING" | "APPROVED" | "REJECTED";
  receiving_note: string | null;
  effective_date: string;
  status: "PENDING" | "APPROVED" | "EFFECTIVE" | "REJECTED";
  version: number;
  created_at: string;
}

export interface MembershipPlanItem {
  fee_plan_id: string;
  plan_code: string;
  title: string;
  applies_to: string;
  amount_minor: number;
  currency: string;
  billing_cycle: string;
}

export const MAHARASHTRA_CITIES = [
  "Ahmednagar (Ahilyanagar)",
  "Akola",
  "Amravati",
  "Beed",
  "Bhandara",
  "Bhiwandi",
  "Buldhana",
  "Chandrapur",
  "Chhatrapati Sambhajinagar (Aurangabad)",
  "Dharashiv (Osmanabad)",
  "Dhule",
  "Gadchiroli",
  "Gondia",
  "Hingoli",
  "Ichalkaranji",
  "Jalgaon",
  "Jalna",
  "Kalyan-Dombivli",
  "Kolhapur",
  "Latur",
  "Malegaon",
  "Mira-Bhayandar",
  "Mumbai",
  "Nagpur",
  "Nanded",
  "Nandurbar",
  "Nashik",
  "Navi Mumbai",
  "Palghar",
  "Panvel",
  "Parbhani",
  "Pimpri-Chinchwad",
  "Pune",
  "Raigad",
  "Ratnagiri",
  "Sangli",
  "Satara",
  "Sindhudurg",
  "Solapur",
  "Thane",
  "Ulhasnagar",
  "Vasai-Virar",
  "Wardha",
  "Washim",
  "Yavatmal",
] as const;

export interface AssignmentOverviewData {
  students: Array<{
    user_code: string;
    full_name: string;
    account_status: string;
    membership_status: string;
    skate_type: string | null;
    skill_level: string | null;
    city?: string | null;
    preferred_academy: string | null;
    assigned_batches: string[];
    awaiting_assignment: boolean;
  }>;
  coaches: Array<{
    user_code: string;
    full_name: string;
    account_status: string;
    membership_status: string;
    specialization: string | null;
    skate_type: string | null;
    city?: string | null;
    preferred_academy: string | null;
    assigned_batches: string[];
    verified_active: boolean;
  }>;
  academies: Array<{ academy_id: string; code: string; name: string; city: string }>;
  batches: Array<{
    batch_id: string;
    academy_id: string;
    academy_code: string | null;
    name: string;
    category: string;
    schedule_summary: string;
    capacity: number;
    occupied: number;
    is_active: boolean;
  }>;
}

export const orgApi = {
  getAssignmentOverview: (token: string) =>
    authedJson<AssignmentOverviewData>("/api/v1/org/assignment-overview", token),
  listAcademies: (token: string) =>
    authedJson<OrgAcademyItem[]>("/api/v1/org/academies", token),
  listBatches: (token: string) =>
    authedJson<OrgBatchItem[]>("/api/v1/org/batches", token),
  listEnrollments: (token: string, targetUserCode?: string) =>
    authedJson<EnrollmentItem[]>(withTarget("/api/v1/org/enrollments", targetUserCode), token),
  createEnrollment: (
    token: string,
    payload: {
      batch_id: string;
      target_user_code?: string;
      enrollment_type: "PRIMARY" | "CROSS_ACADEMY_TRAINING";
      starts_on?: string;
    }
  ) =>
    authedJson<{ enrollment_id: string; status: string }>("/api/v1/org/enrollments", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listCoachAssignments: (token: string) =>
    authedJson<CoachAssignmentItem[]>("/api/v1/org/coach-assignments", token),
  assignCoachToBatch: (
    token: string,
    payload: {
      coach_user_code: string;
      batch_id: string;
      is_substitute: boolean;
      effective_from?: string;
    }
  ) =>
    authedJson<{ assignment_id: string; status: string }>(
      "/api/v1/org/coach-assignments",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listPersonalCoaching: (token: string, targetUserCode?: string) =>
    authedJson<PersonalCoachingItem[]>(
      withTarget("/api/v1/org/personal-coaching", targetUserCode),
      token
    ),
  requestPersonalCoaching: (
    token: string,
    payload: {
      coach_user_code: string;
      academy_id: string;
      target_user_code?: string;
      schedule_notes?: string;
    }
  ) =>
    authedJson<{ coaching_id: string; status: string }>("/api/v1/org/personal-coaching", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  decidePersonalCoaching: (
    token: string,
    coachingId: string,
    decision: "ACTIVE" | "REJECTED" | "ENDED"
  ) =>
    authedJson<{ coaching_id: string; status: string }>(
      `/api/v1/org/personal-coaching/${encodeURIComponent(coachingId)}/decision`,
      token,
      { method: "POST", body: JSON.stringify({ decision }) }
    ),
  listTransfers: (token: string, targetUserCode?: string) =>
    authedJson<AcademyTransferItem[]>(withTarget("/api/v1/org/transfers", targetUserCode), token),
  requestTransfer: (
    token: string,
    payload: {
      to_academy_id: string;
      target_user_code?: string;
      reason: string;
      effective_date?: string;
    }
  ) =>
    authedJson<{ transfer_id: string; status: string; version: number }>(
      "/api/v1/org/transfers",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  decideTransfer: (
    token: string,
    transferId: string,
    payload: {
      check_side: "RELEASING" | "RECEIVING";
      decision: "APPROVED" | "REJECTED";
      note: string;
      expected_version: number;
    }
  ) =>
    authedJson<{
      transfer_id: string;
      releasing_check_status: string;
      receiving_check_status: string;
      status: string;
      version: number;
    }>(`/api/v1/org/transfers/${encodeURIComponent(transferId)}/decision`, token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export const membershipApi = {
  listPlans: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/memberships/plans`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    }).then(async (res) => {
      if (!res.ok) throw new Error(await parseError(res));
      return (await res.json()) as MembershipPlanItem[];
    }),
  listMemberships: (token: string, targetUserCode?: string) =>
    authedJson<StudentMembershipDetail[]>(
      withTarget("/api/v1/memberships", targetUserCode),
      token
    ),
  initiateMembership: (
    token: string,
    payload: {
      target_user_code?: string;
      fee_plan_code?: string;
      academy_id?: string;
      skate_type?: "QUAD" | "INLINE";
      physical_card_requested?: boolean;
    }
  ) =>
    authedJson<{
      membership_id: string;
      user_code: string;
      status: string;
      invoice_id: string;
      invoice_number: string;
      amount_minor: number;
      currency: string;
    }>("/api/v1/memberships", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  activateMembership: (token: string, membershipId: string) =>
    authedJson<StudentMembershipDetail>(
      `/api/v1/memberships/${encodeURIComponent(membershipId)}/activate`,
      token,
      { method: "POST" }
    ),
  renewMembership: (
    token: string,
    membershipId: string,
    payload: { fee_plan_code?: string; physical_card_requested?: boolean } = {}
  ) =>
    authedJson<{
      membership_id: string;
      period_id: string;
      membership_status: string;
      renewal_status: string;
      invoice_id: string;
      invoice_number: string;
      amount_minor: number;
      currency: string;
    }>(`/api/v1/memberships/${encodeURIComponent(membershipId)}/renew`, token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getCredential: (token: string, credentialRef: string) =>
    authedJson<StudentMembershipDetail>(
      `/api/v1/credentials/${encodeURIComponent(credentialRef)}`,
      token
    ),
  downloadCredential: async (
    token: string,
    credentialRef: string,
    format: "pdf" | "png",
    apiBaseUrl = getApiBaseUrl()
  ): Promise<Blob> => {
    const res = await fetch(
      `${apiBaseUrl}/api/v1/credentials/${encodeURIComponent(credentialRef)}/export?format=${format}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }
    );
    if (!res.ok) throw new Error(await parseError(res));
    return await res.blob();
  },
  revokeCredential: (token: string, credentialRef: string, reason: string) =>
    authedJson<{ membership_id: string; user_code: string; status: string; revoked_at: string }>(
      `/api/v1/credentials/${encodeURIComponent(credentialRef)}/revoke`,
      token,
      { method: "POST", body: JSON.stringify({ reason }) }
    ),
};

export interface MedicalProfileData {
  athlete_user_code: string;
  blood_group: string | null;
  medical_details: string | null;
  allergies: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  fitness_declared: boolean;
  clearance_status: string;
  active_restrictions: Array<{
    restriction_id: string;
    reason: string;
    imposed_by_user_code: string;
    created_at: string;
  }>;
}

export interface SafetyChecklistItem {
  checklist_id: string;
  scope_type: string;
  scope_ref: string;
  inspector_user_code: string;
  passed: boolean;
  notes: string | null;
  checked_at: string;
}

export interface SafetyIncidentItem {
  incident_id: string;
  athlete_user_code: string;
  reporter_user_code: string;
  scope_type: string;
  scope_ref: string | null;
  severity: string;
  is_safeguarding: boolean;
  description: string;
  first_aid_notes: string | null;
  guardian_alert_sent: boolean;
  status: string;
  resolution_notes: string | null;
  created_at: string;
}

export interface SeasonItem {
  season_id: string;
  season_code: string;
  name: string;
  start_date: string;
  end_date: string;
  status: string;
}

export interface LeagueTeamItem {
  team_id: string;
  season_id: string;
  season_name: string | null;
  academy_id: string;
  academy_name: string | null;
  name: string;
  category: string;
  coach_user_code: string | null;
  max_size: number;
  status: string;
  version: number;
}

export interface TeamRosterItem {
  roster_id: string;
  team_id: string;
  athlete_user_code: string;
  primary_academy_id: string;
  roster_role: string;
  trial_score: number | null;
  selection_rationale: string | null;
  guardian_confirmed: boolean;
  status: string;
  replaced_by_user_code: string | null;
  version: number;
  created_at?: string;
}

export const safeLeaApi = {
  getMedical: (token: string, targetUserCode?: string) =>
    authedJson<MedicalProfileData>(withTarget("/api/v1/safety/medical", targetUserCode), token),
  upsertMedical: (
    token: string,
    payload: {
      blood_group?: string;
      medical_details?: string;
      allergies?: string;
      emergency_contact_name: string;
      emergency_contact_phone: string;
      fitness_declared: boolean;
    },
    targetUserCode?: string
  ) =>
    authedJson<{ athlete_user_code: string; clearance_status: string }>(
      withTarget("/api/v1/safety/medical", targetUserCode),
      token,
      { method: "PUT", body: JSON.stringify(payload) }
    ),
  listChecklists: (token: string) =>
    authedJson<SafetyChecklistItem[]>("/api/v1/safety/checklists", token),
  createChecklist: (
    token: string,
    payload: {
      scope_type: "TRAINING_SESSION" | "COMPETITION";
      scope_ref: string;
      helmet_ok: boolean;
      guards_ok: boolean;
      skates_ok: boolean;
      track_surface_ok: boolean;
      first_aid_kit_ready: boolean;
      notes?: string;
    }
  ) =>
    authedJson<{ checklist_id: string; passed: boolean }>("/api/v1/safety/checklists", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listIncidents: (token: string) =>
    authedJson<SafetyIncidentItem[]>("/api/v1/safety/incidents", token),
  reportIncident: (
    token: string,
    payload: {
      athlete_user_code: string;
      scope_type: "TRAINING" | "COMPETITION" | "SAFEGUARDING";
      scope_ref?: string;
      severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
      is_safeguarding: boolean;
      description: string;
      first_aid_notes?: string;
    }
  ) =>
    authedJson<{ incident_id: string; status: string; guardian_alert_sent: boolean }>(
      "/api/v1/safety/incidents",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  actionIncident: (
    token: string,
    incidentId: string,
    payload: { status: "TRIAGED" | "ESCALATED_SUPER_ADMIN" | "RESOLVED"; resolution_notes: string }
  ) =>
    authedJson<{ incident_id: string; status: string }>(
      `/api/v1/safety/incidents/${encodeURIComponent(incidentId)}/actions`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  imposeRestriction: (
    token: string,
    payload: { athlete_user_code: string; reason: string }
  ) =>
    authedJson<{ restriction_id: string; status: string }>("/api/v1/safety/restrictions", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  clearRestriction: (token: string, restrictionId: string, clearance_note: string) =>
    authedJson<{ restriction_id: string; status: string }>(
      `/api/v1/safety/restrictions/${encodeURIComponent(restrictionId)}/clear`,
      token,
      { method: "POST", body: JSON.stringify({ clearance_note }) }
    ),
  listSeasons: (token: string) => authedJson<SeasonItem[]>("/api/v1/league/seasons", token),
  createSeason: (
    token: string,
    payload: { season_code: string; name: string; start_date: string; end_date: string }
  ) =>
    authedJson<{ season_id: string; season_code: string }>("/api/v1/league/seasons", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listTeams: (token: string) => authedJson<LeagueTeamItem[]>("/api/v1/league/teams", token),
  createTeam: (
    token: string,
    payload: {
      season_id: string;
      academy_id: string;
      name: string;
      category: string;
      coach_user_code?: string;
      max_size: number;
    }
  ) =>
    authedJson<{ team_id: string; status: string }>("/api/v1/league/teams", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listTeamRosters: (token: string, teamId: string) =>
    authedJson<TeamRosterItem[]>(
      `/api/v1/league/teams/${encodeURIComponent(teamId)}/rosters`,
      token
    ),
  nominateRoster: (
    token: string,
    teamId: string,
    payload: {
      athlete_user_code: string;
      roster_role: "CAPTAIN" | "MAIN" | "RESERVE";
      trial_score?: number;
      selection_rationale?: string;
    }
  ) =>
    authedJson<{ roster_id: string; status: string }>(
      `/api/v1/league/teams/${encodeURIComponent(teamId)}/nominations`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  confirmRoster: (token: string, rosterId: string) =>
    authedJson<{ roster_id: string; status: string; guardian_confirmed: boolean }>(
      `/api/v1/league/rosters/${encodeURIComponent(rosterId)}/confirm`,
      token,
      { method: "POST" }
    ),
  lockTeam: (token: string, teamId: string) =>
    authedJson<{ team_id: string; status: string; version: number }>(
      `/api/v1/league/teams/${encodeURIComponent(teamId)}/lock`,
      token,
      { method: "POST" }
    ),
  replaceRoster: (
    token: string,
    rosterId: string,
    payload: { replacement_athlete_user_code: string; reason: string; expected_version: number }
  ) =>
    authedJson<{ old_roster_id: string; new_roster_id: string; status: string }>(
      `/api/v1/league/rosters/${encodeURIComponent(rosterId)}/replace`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
};

export interface CategoryTemplateItem {
  template_id: string;
  template_code: string;
  name: string;
  age_group: string;
  gender: string;
  skate_type: string;
  skill_level: string;
  default_distance_m: number;
  race_format: string;
}

export interface EventCategoryItem {
  event_category_id: string;
  category_name: string;
  distance_m: number;
  race_format: string;
  capacity: number;
  entry_fee_minor: number;
}

export interface RaceItem {
  race_id: string;
  event_category_id: string;
  stage: string;
  heat_number: number;
  track_name: string;
  scheduled_at: string;
  status: string;
}

export interface ProtestItem {
  protest_id: string;
  event_id: string;
  result_id: string;
  submitted_by_user_code: string;
  reason: string;
  status: string;
  resolution_note: string | null;
}

export interface PublicSponsorItem {
  contract_code: string;
  organization_name: string;
  industry: string;
  scope_type: string;
  scope_ref: string;
  targeted_ads_to_minors: boolean;
  placements: Array<{ placement: string; title: string; impressions: number; clicks: number }>;
}

export interface PublicAnnouncementItem {
  announcement_id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  category: string;
  published_at: string | null;
}

export interface RankingSnapshotItem {
  ranking_id: string;
  scope_type: string;
  subject_code: string;
  subject_name: string;
  category: string;
  points: number;
  gold: number;
  silver: number;
  bronze: number;
  rank_position: number;
}

export interface CertificateVerifyResponse {
  valid: boolean;
  certificate_code: string;
  athlete_code: string;
  athlete_name: string;
  category: string;
  medal: string;
  status: string;
  revoked_reason: string | null;
  issued_at: string;
}

export interface RefundItem {
  refund_id: string;
  payment_id: string;
  invoice_id: string;
  requested_by_user_code: string;
  amount_minor: number;
  reason: string;
  status: string;
  version: number;
}

export interface FinanceReconciliationData {
  ledger_debits_minor: number;
  ledger_credits_minor: number;
  ledger_balanced: boolean;
  payments_succeeded_minor: number;
  refunds_succeeded_minor: number;
  expenses_total_minor: number;
  net_cash_minor: number;
}

export interface SponsorItem {
  sponsor_id: string;
  organization_name: string;
  industry: string;
  contact_name: string;
  contact_email: string;
  status: string;
}

export interface SponsorContractItem {
  contract_id: string;
  contract_code: string;
  sponsor_name: string | null;
  scope_type: string;
  scope_ref: string;
  industry: string;
  exclusive: boolean;
  amount_minor: number;
  starts_on: string;
  ends_on: string;
  status: string;
  version: number;
}

export interface NotificationItem {
  notification_id: string;
  channel: string;
  event_key: string;
  title: string;
  message: string;
  status: string;
  created_at: string;
}

export interface PrivacyRequestItem {
  request_id: string;
  user_code: string;
  request_type: string;
  details: string;
  status: string;
  decision_note: string | null;
}

export interface SyncConflictItem {
  operation_id: string;
  device_id: string;
  entity_type: string;
  entity_id: string | null;
  payload: Record<string, unknown>;
  conflict_reason: string | null;
  created_at: string;
}

export const evtResApi = {
  listByocRequests: (token: string) =>
    authedJson<CoachByocItem[]>("/api/v1/admin/byoc-requests", token),
  decideByocRequest: (
    token: string,
    entryId: string,
    decision: "COACH_CONFIRMED" | "DECLINED"
  ) =>
    authedJson<{ entry_id: string; byoc_status: string }>(
      `/api/v1/admin/byoc-requests/${encodeURIComponent(entryId)}/decide`,
      token,
      { method: "POST", body: JSON.stringify({ decision }) }
    ),
  listCategoryTemplates: (token: string) =>
    authedJson<CategoryTemplateItem[]>("/api/v1/category-templates", token),
  createCategoryTemplate: (
    token: string,
    payload: {
      template_code: string;
      name: string;
      age_group: string;
      gender: "MALE" | "FEMALE" | "OPEN";
      skate_type: "QUAD" | "INLINE";
      default_distance_m: number;
      race_format: "TIME_TRIAL" | "SPRINT" | "HEAT" | "ELIMINATION" | "POINTS" | "RELAY";
    }
  ) =>
    authedJson<{ template_id: string; template_code: string }>(
      "/api/v1/category-templates",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  approveMajorCompetition: (token: string, eventId: string) =>
    authedJson<{ event_id: string; status: string }>(
      `/api/v1/competitions/${encodeURIComponent(eventId)}/approve`,
      token,
      { method: "POST" }
    ),
  publishCompetition: (token: string, eventId: string) =>
    authedJson<{ event_id: string; status: string }>(
      `/api/v1/competitions/${encodeURIComponent(eventId)}/publish`,
      token,
      { method: "POST" }
    ),
  listEventCategories: (token: string, eventId: string) =>
    authedJson<EventCategoryItem[]>(
      `/api/v1/competitions/${encodeURIComponent(eventId)}/categories`,
      token
    ),
  addEventCategory: (
    token: string,
    eventId: string,
    payload: {
      category_name: string;
      distance_m: number;
      race_format: "TIME_TRIAL" | "SPRINT" | "HEAT" | "ELIMINATION" | "POINTS" | "RELAY";
      capacity: number;
    }
  ) =>
    authedJson<{ event_category_id: string; category_name: string }>(
      `/api/v1/competitions/${encodeURIComponent(eventId)}/categories`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listRaces: (token: string, eventId: string) =>
    authedJson<RaceItem[]>(`/api/v1/competitions/${encodeURIComponent(eventId)}/races`, token),
  scheduleRace: (
    token: string,
    eventId: string,
    payload: {
      event_category_id: string;
      stage: "HEAT" | "SEMIFINAL" | "FINAL" | "TIME_TRIAL" | "ELIMINATION" | "POINTS" | "RELAY";
      heat_number: number;
      track_name: string;
      scheduled_at: string;
      rest_minutes: number;
    }
  ) =>
    authedJson<{ race_id: string; status: string }>(
      `/api/v1/competitions/${encodeURIComponent(eventId)}/races`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  assignOfficial: (
    token: string,
    eventId: string,
    payload: { user_code: string; duty: "STARTER" | "TIMING_OPERATOR" | "REFEREE" }
  ) =>
    authedJson<{ official_id: string; duty: string }>(
      `/api/v1/competitions/${encodeURIComponent(eventId)}/officials`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  proposeResult: (
    token: string,
    raceId: string,
    payload: {
      athlete_code: string;
      athlete_name: string;
      category: string;
      position: number;
      official_time_ms: number;
      points: number;
    }
  ) =>
    authedJson<{ result_id: string; result_status: string }>(
      `/api/v1/races/${encodeURIComponent(raceId)}/results/propose`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  verifyResult: (token: string, resultId: string) =>
    authedJson<{ result_id: string; certificate_code: string; medal: string }>(
      `/api/v1/results/${encodeURIComponent(resultId)}/verify`,
      token,
      { method: "POST" }
    ),
  listProtests: (token: string) => authedJson<ProtestItem[]>("/api/v1/protests", token),
  submitProtest: (
    token: string,
    payload: { result_id: string; reason: string; evidence_ref?: string }
  ) =>
    authedJson<{ protest_id: string; status: string }>("/api/v1/protests", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  decideProtest: (
    token: string,
    protestId: string,
    payload: { status: "UNDER_REVIEW" | "ACCEPTED" | "REJECTED" | "APPEALED_SUPER_ADMIN"; resolution_note: string }
  ) =>
    authedJson<{ protest_id: string; status: string }>(
      `/api/v1/protests/${encodeURIComponent(protestId)}/decision`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listMyCertificates: (token: string) =>
    authedJson<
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
    >("/api/v1/certificates/me", token),
  certificateExportUrl: (certificateCode: string, apiBaseUrl = getApiBaseUrl()) =>
    `${apiBaseUrl}/api/v1/certificates/${encodeURIComponent(certificateCode)}/export?format=pdf`,
};

export type GatewayOrderPayload = {
  provider: string;
  order_id?: string | null;
  key_id?: string;
  upi_uri?: string;
  amount_minor: number;
  currency: string;
  method: string;
};

export const bilFinSpnApi = {
  createPaymentIntent: (
    token: string,
    payload: { invoice_id: string; method: "UPI" | "CARD" | "NETBANKING"; idempotency_key: string }
  ) =>
    authedJson<{
      payment_id: string;
      transaction_ref: string;
      amount_minor?: number;
      currency?: string;
      status: string;
      gateway_order?: GatewayOrderPayload;
    }>(
      "/api/v1/payments/intents",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  verifyRazorpayPayment: (
    token: string,
    payload: {
      transaction_ref: string;
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }
  ) =>
    authedJson<{
      transaction_ref: string;
      status: string;
      invoice_status: string;
      razorpay_payment_id: string;
    }>("/api/v1/payments/razorpay/verify", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  submitOfflineProof: (
    token: string,
    payload: {
      invoice_id: string;
      method: "CASH" | "BANK_TRANSFER";
      transaction_ref: string;
      amount_minor: number;
      proof_ref: string;
    }
  ) =>
    authedJson<{ payment_id: string; status: string }>("/api/v1/payments/offline", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listPaymentVerificationQueue: (token: string) =>
    authedJson<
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
    >("/api/v1/payments/verification-queue", token),
  verifyPaymentDecision: (
    token: string,
    paymentId: string,
    payload: { decision: "VERIFY" | "REJECT" | "REQUEST_INFO" | "ESCALATE"; remarks?: string }
  ) =>
    authedJson<{ payment_id: string; status: string; invoice_status?: string }>(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/verify`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listRefunds: (token: string) => authedJson<RefundItem[]>("/api/v1/refunds", token),
  requestRefund: (
    token: string,
    payload: { payment_id: string; amount_minor: number; reason: string }
  ) =>
    authedJson<{ refund_id: string; status: string }>("/api/v1/refunds", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  decideRefund: (
    token: string,
    refundId: string,
    payload: { decision: "APPROVED" | "REJECTED"; expected_version: number }
  ) =>
    authedJson<{ refund_id: string; status: string; version: number }>(
      `/api/v1/refunds/${encodeURIComponent(refundId)}/decision`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  executeRefund: (
    token: string,
    refundId: string,
    payload: { expected_version: number; settlement_ref: string }
  ) =>
    authedJson<{ refund_id: string; status: string; version: number; settlement_ref: string }>(
      `/api/v1/refunds/${encodeURIComponent(refundId)}/execute`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  reconciliation: (token: string) =>
    authedJson<FinanceReconciliationData>("/api/v1/finance/reconciliation", token),
  closePeriod: (token: string, periodCode: string) =>
    authedJson<{ period_code: string; status: string }>(
      `/api/v1/finance/periods/${encodeURIComponent(periodCode)}/close`,
      token,
      { method: "POST" }
    ),
  reopenPeriod: (token: string, periodCode: string) =>
    authedJson<{ period_code: string; status: string }>(
      `/api/v1/finance/periods/${encodeURIComponent(periodCode)}/reopen`,
      token,
      { method: "POST" }
    ),
  coachEarnings: (token: string) =>
    authedJson<
      Array<{
        expense_id: string;
        category: string;
        period_code: string;
        amount_minor: number;
        description: string;
        status: string;
      }>
    >("/api/v1/coach/earnings", token),
  listSponsors: (token: string) => authedJson<SponsorItem[]>("/api/v1/sponsors", token),
  listSponsorContracts: (token: string) =>
    authedJson<SponsorContractItem[]>("/api/v1/sponsor-contracts", token),
  approveSponsorContract: (token: string, contractId: string) =>
    authedJson<{ contract_id: string; status: string }>(
      `/api/v1/sponsor-contracts/${encodeURIComponent(contractId)}/approve`,
      token,
      { method: "POST" }
    ),
};

export const comPrvOffApi = {
  createAnnouncement: (
    token: string,
    payload: {
      slug: string;
      title: string;
      summary: string;
      body: string;
      category: "NEWS" | "COMPETITION" | "RULEBOOK" | "SAFETY";
    }
  ) =>
    authedJson<{ announcement_id: string; status: string }>("/api/v1/announcements", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  publishAnnouncement: (token: string, announcementId: string) =>
    authedJson<{ announcement_id: string; status: string }>(
      `/api/v1/announcements/${encodeURIComponent(announcementId)}/publish`,
      token,
      { method: "POST" }
    ),
  listNotifications: (token: string) =>
    authedJson<NotificationItem[]>("/api/v1/notifications", token),
  listPrivacyRequests: (token: string) =>
    authedJson<PrivacyRequestItem[]>("/api/v1/privacy/requests", token),
  submitPrivacyRequest: (
    token: string,
    payload: { request_type: "DATA_EXPORT" | "CORRECTION" | "DELETION" | "CONSENT_WITHDRAWAL"; details: string }
  ) =>
    authedJson<{ request_id: string; status: string }>("/api/v1/privacy/requests", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  decidePrivacyRequest: (
    token: string,
    requestId: string,
    payload: { decision: "COMPLETED" | "REJECTED"; decision_note: string }
  ) =>
    authedJson<{ request_id: string; status: string }>(
      `/api/v1/privacy/requests/${encodeURIComponent(requestId)}/decision`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  syncBootstrap: (token: string) =>
    authedJson<{
      user_code: string;
      role: string;
      synced_at: string;
      batches: Array<{ batch_id: string; name: string; schedule_summary: string }>;
      competitions: Array<{ event_id: string; event_code: string; title: string }>;
    }>("/api/v1/sync/bootstrap", token),
  submitSyncOperation: (
    token: string,
    payload: {
      device_id: string;
      idempotency_key: string;
      entity_type: "ATTENDANCE" | "TIMING_SESSION" | "RACE_TIMING" | "EVENT_CHECKIN";
      entity_id?: string;
      payload: Record<string, unknown>;
    }
  ) =>
    authedJson<{ operation_id: string; status: string; deduplicated: boolean }>(
      "/api/v1/sync/operations",
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listSyncConflicts: (token: string) =>
    authedJson<SyncConflictItem[]>("/api/v1/sync/conflicts", token),
  resolveSyncConflict: (
    token: string,
    operationId: string,
    payload: { resolution: "ACCEPT_OFFLINE" | "KEEP_SERVER"; note: string }
  ) =>
    authedJson<{ operation_id: string; status: string }>(
      `/api/v1/sync/conflicts/${encodeURIComponent(operationId)}/resolve`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
};

export const publicContentApi = {
  listCompetitions: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/competitions`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as CompetitionItem[];
    }),
  listFinalResults: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/results`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as CompetitionResultItem[];
    }),
  listRankings: (scopeType: "INDIVIDUAL" | "ACADEMY" = "INDIVIDUAL", apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/rankings?scope_type=${scopeType}`, {
      cache: "no-store",
    }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as RankingSnapshotItem[];
    }),
  verifyCertificate: (code: string, apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/certificates/${encodeURIComponent(code)}`, {
      cache: "no-store",
    }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as CertificateVerifyResponse;
    }),
  listAnnouncements: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/announcements`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as PublicAnnouncementItem[];
    }),
  listSponsors: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/sponsors`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as PublicSponsorItem[];
    }),
  submitSponsorEnquiry: (
    payload: {
      organization_name: string;
      industry: string;
      contact_name: string;
      contact_email: string;
      contact_phone?: string;
    },
    apiBaseUrl = getApiBaseUrl()
  ) =>
    fetch(`${apiBaseUrl}/api/v1/public/sponsor-enquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as { sponsor_id: string; status: string };
    }),
};

export interface PublicAcademyDirectoryItem {
  academy_id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pin_code: string;
  capacity: number;
  active_batches_count: number;
}

export interface PublicRulebooksPayload {
  rulebooks: Array<{
    rule_version_id: string;
    version_code: string;
    title: string;
    discipline: string;
    scoring_rules: Record<string, number>;
    effective_at: string | null;
  }>;
  category_templates: Array<{
    template_id: string;
    template_code: string;
    name: string;
    age_group: string;
    gender: string;
    skate_type: string;
    default_distance_m: number;
    race_format: string;
  }>;
}

export interface PublicPolicyItem {
  policy_version_id: string;
  policy_type: string;
  version_code: string;
  title: string;
  content: string;
  effective_at: string;
}

export interface PublicCoachDirectoryItem {
  user_code: string;
  full_name: string;
  specialty: string;
  experience_years: number | null;
  education: string | null;
  certifications: string | null;
  academy_preference: string | null;
  active_batches_count: number;
}

export const publicCatalogApi = {
  listAcademies: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/academies`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as PublicAcademyDirectoryItem[];
    }),
  listCoaches: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/coaches`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as PublicCoachDirectoryItem[];
    }),
  listRulebooks: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/public/rulebooks`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as PublicRulebooksPayload;
    }),
  listPolicies: (apiBaseUrl = getApiBaseUrl()) =>
    fetch(`${apiBaseUrl}/api/v1/policies/current`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as PublicPolicyItem[];
    }),
  streamEventsUrl: (once = false, apiBaseUrl = getApiBaseUrl()) =>
    `${apiBaseUrl}/api/v1/stream/events${once ? "?once=true" : ""}`,
};

export interface SupportTicketItem {
  ticket_id: string;
  user_code: string | null;
  requester_name: string;
  requester_email?: string;
  category: string;
  subject: string;
  description?: string;
  priority: string;
  status: string;
  resolution_note?: string | null;
  created_at: string;
  updated_at?: string;
}

export const supportApi = {
  createTicket: (
    payload: {
      requester_name?: string;
      requester_email?: string;
      category:
        | "GENERAL"
        | "REGISTRATION"
        | "MEMBERSHIP"
        | "BILLING"
        | "TRAINING"
        | "COMPETITION"
        | "TECHNICAL"
        | "PRIVACY";
      subject: string;
      description: string;
      priority: "LOW" | "MEDIUM" | "HIGH";
    },
    token?: string | null,
    apiBaseUrl = getApiBaseUrl()
  ) =>
    fetch(`${apiBaseUrl}/api/v1/support/tickets`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    }).then(async (r) => {
      if (!r.ok) throw new Error(await parseError(r));
      return (await r.json()) as SupportTicketItem;
    }),
  listTickets: (token: string) => authedJson<SupportTicketItem[]>("/api/v1/support/tickets", token),
  decideTicket: (
    token: string,
    ticketId: string,
    payload: { status: "IN_PROGRESS" | "RESOLVED" | "CLOSED"; resolution_note: string }
  ) =>
    authedJson<{ ticket_id: string; status: string; resolution_note: string }>(
      `/api/v1/support/tickets/${encodeURIComponent(ticketId)}/decision`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),
};

export interface StoredFileItem {
  file_id: string;
  user_code: string | null;
  category: string;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  visibility: string;
  status: string;
  download_url: string;
  created_at: string;
}

export const filesApi = {
  async uploadFile(
    file: File,
    category:
      | "PROFILE_PHOTO"
      | "MEDICAL_CERT"
      | "COACH_CV"
      | "PAYMENT_PROOF"
      | "REFUND_EVIDENCE"
      | "PROTEST_EVIDENCE"
      | "SPONSOR_CONTRACT"
      | "OTHER",
    token?: string | null,
    visibility: "PRIVATE" | "STAFF" | "PUBLIC" = "PRIVATE",
    apiBaseUrl = getApiBaseUrl()
  ) {
    const intentRes = await fetch(`${apiBaseUrl}/api/v1/files/upload-intent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        filename: file.name,
        content_type: file.type || "application/pdf",
        size_bytes: Math.max(1, file.size),
        category,
        visibility,
      }),
    });
    if (!intentRes.ok) throw new Error(await parseError(intentRes));
    const intent = (await intentRes.json()) as {
      file_id: string;
      upload_url: string;
      download_url: string;
    };

    const formData = new FormData();
    formData.append("file", file);
    const putRes = await fetch(`${apiBaseUrl}${intent.upload_url}`, {
      method: "PUT",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });
    if (!putRes.ok) throw new Error(await parseError(putRes));
    return (await putRes.json()) as {
      file_id: string;
      status: string;
      size_bytes: number;
      checksum_sha256: string;
      download_url: string;
    };
  },
  listMyFiles: (token: string) => authedJson<StoredFileItem[]>("/api/v1/files", token),
};

export * from "./offline";
