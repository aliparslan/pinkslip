import type { ResumeProfile } from "@pinkslip/domain/resume-profile";
import type { ResumeImportAssessment } from "@pinkslip/domain/resume-import";
import type {
  CareerStage,
  RoleId,
  SearchProfileV1,
} from "@pinkslip/domain/search-profile";
import type {
  CompanySourceType,
  PollableCompanySourceType,
} from "@pinkslip/domain/company-sources";
import type { TailoringQualitySnapshot } from "@pinkslip/domain/tailoring-quality";
import type { PlanState } from "@pinkslip/domain/plans";
import type { SupportOffer } from "@pinkslip/domain/support";
import type { TodayResponse } from "@pinkslip/domain/today";
export type { TodayEntry, TodayResponse } from "@pinkslip/domain/today";
import type { CompanyEvent } from "@pinkslip/domain/company-events";
import type { PayRange } from "@pinkslip/domain/pay-ranges";
export type { CompanyEvent } from "@pinkslip/domain/company-events";
import type { CompanyPeople, OutreachThread } from "@pinkslip/domain/outreach";
import type { Application, ApplicationDetail, ApplicationStage } from "@pinkslip/domain/application-stages";
import type { ForwardingProvider, ForwardingScope, InboundEmail, InboundEmailStatus, Inbox } from "@pinkslip/domain/email-tracking";
import type {
  ActualRole,
  RecruiterCandidate,
  RecruiterCompanyChoice,
  RecruiterField,
  RecruiterJob,
  RecruiterLabels,
  RecruiterLevel,
  RecruiterReview,
  RecruiterRun,
  WorksThere,
} from "@pinkslip/domain/recruiter-review";
import type { SavedApplicationAnswer } from "@pinkslip/domain/application-answers";
import type { ApplyResumeInfo, ApplySend, WaitingSends } from "@pinkslip/domain/auto-apply";
import type { ApplyAskAction, AutoApplyMode, AutoApplyPause, AutoApplyScope, AutoApplySettings, WrittenMode } from "@pinkslip/domain/apply-asks";
export type { ApplyAskAction, AutoApplyMode, AutoApplyPause, AutoApplyScope, AutoApplySettings, WrittenMode } from "@pinkslip/domain/apply-asks";
export { APPLY_ASK_CATEGORY } from "@pinkslip/domain/apply-asks";
export type { ApplyResumeInfo, ApplySend, ApplySendStatus, SendNeed, SentAnswer, WaitingQuestion, WaitingSends } from "@pinkslip/domain/auto-apply";
export { SEND_IN_PROGRESS } from "@pinkslip/domain/auto-apply";
import type { PublicCompany, PublicJob, PublicJobList } from "@pinkslip/domain/public-jobs";
import type { PublicCompanyStats } from "@pinkslip/domain/company-stats";
import type {
  ApplicationAnswerValue,
  ApplyPlan,
  FormControl,
  PreparedApplication,
} from "@pinkslip/domain/application-form";
import type {
  StructuredTailoring,
  TailoredResume,
  TailoringArtifact,
  TailoringValidation,
} from "@pinkslip/domain/tailoring";
export type {
  ApplicationAnswerValue,
  PreparedApplication,
  PreparedApplicationField,
} from "@pinkslip/domain/application-form";
export type { SavedApplicationAnswer } from "@pinkslip/domain/application-answers";
export type { Application, ApplicationDetail, ApplicationEvent, ApplicationStage } from "@pinkslip/domain/application-stages";
export type { DetectedStage, ForwardingProvider, ForwardingScope, InboundEmail, InboundEmailStatus, Inbox } from "@pinkslip/domain/email-tracking";
export type {
  ActualRole, RecruiterCandidate, RecruiterCompany, RecruiterCompanyChoice, RecruiterField, RecruiterJob, RecruiterKind, RecruiterLevel,
  RecruiterLabels, RecruiterReview, RecruiterReviewScore, RecruiterRun, RecruiterTypes, WorksThere,
} from "@pinkslip/domain/recruiter-review";
export { withRecruiterLabels } from "@pinkslip/domain/recruiter-review";
export type { PublicCompany, PublicJob, PublicJobList } from "@pinkslip/domain/public-jobs";
export type { CompanyRecentRole, PublicCompanyStat, PublicCompanyStats } from "@pinkslip/domain/company-stats";

/** Web passes a File; native passes expo-file-system's `File`, which is a Blob.
 * A bare `{ uri, name, type }` reference does not upload through Expo's fetch. */
export type ResumeUploadFile = Blob;
export type {
  CompanyPeople,
  CompanyPerson,
  OutreachContact,
  OutreachMessage,
  OutreachThread,
} from "@pinkslip/domain/outreach";
export type {
  DegreeType,
  OptionalSection,
  OptionalSectionKind,
  ResumeProfile,
} from "@pinkslip/domain/resume-profile";

export interface ApiClientConfig {
  baseUrl?: string;
  /** Injectable transport: a service binding during SSR, or a test double.
   * Defaults to the global `fetch`. */
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  getAccessToken?: () => string | null | Promise<string | null>;
  onAccessToken?: (token: string) => void | Promise<void>;
  onInvalidAccessToken?: (rejectedToken: string | null) => void | Promise<void>;
  client?: "web" | "ios";
  build?: string;
}

/** Per-client request plumbing. Nothing here is shared between instances, so
 * concurrent SSR requests and native sessions cannot leak into each other. */
interface ClientContext {
  config: ApiClientConfig;
}

function createClientContext(config: ApiClientConfig): ClientContext {
  return { config };
}

/** Resolve an API-relative path against one client's origin, the same-origin
 * `/api/v2` unless the client is given a `baseUrl`. */
function resolveUrlFor(context: ClientContext, path: string): string {
  const baseUrl = (context.config.baseUrl ?? "/api/v2").replace(/\/$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

/** Fetch a response body without consuming it while preserving this client's
 * origin and bearer session. Used by streaming endpoints. */
async function fetchApiFor(context: ClientContext, path: string, options?: RequestInit, allowTokenRecovery = true): Promise<Response> {
  const config = context.config;
  const headers = new Headers(options?.headers);
  const isFormData = typeof FormData !== "undefined" && options?.body instanceof FormData;
  if (!headers.has("Content-Type") && !isFormData) headers.set("Content-Type", "application/json");
  if (config.client === "ios") headers.set("X-Pinkslip-Client", "ios");
  if (config.build) headers.set("X-Pinkslip-Build", config.build);
  const requestAccessToken = await config.getAccessToken?.() ?? null;
  if (requestAccessToken) headers.set("Authorization", `Bearer ${requestAccessToken}`);

  const response = await (config.fetch ?? fetch)(resolveUrlFor(context, path), {
    credentials: "include",
    ...options,
    headers,
  });

  if (response.status === 401 && allowTokenRecovery && config.onInvalidAccessToken) {
    const payload = await response.clone().json().catch(() => null) as { code?: string } | null;
    if (payload?.code === "invalid_token") {
      await response.body?.cancel().catch(() => undefined);
      await config.onInvalidAccessToken(requestAccessToken);
      return fetchApiFor(context, path, options, false);
    }
  }
  return response;
}

/** Per-kind alert settings (GET/PATCH /notifications). Only kinds that send
 * today are present. */
export interface NotificationSettings {
  time_zone: string | null;
  kinds: {
    /** `following_only` is listed only where following is open. */
    new_jobs: { enabled: boolean; mode: "post" | "daily"; daily_time: string; following_only?: boolean };
    saved_job_closed?: { enabled: boolean };
    follow_up?: { enabled: boolean };
    application_moved?: { enabled: boolean };
    /** N20: an event or a recruiter at a company you follow. */
    following?: { enabled: boolean };
  };
  passive_per_day: number;
}

export interface NotificationSettingsChange {
  time_zone?: string;
  kinds?: {
    new_jobs?: { enabled?: boolean; mode?: "post" | "daily"; daily_time?: string; following_only?: boolean };
    saved_job_closed?: { enabled?: boolean };
    follow_up?: { enabled?: boolean };
    application_moved?: { enabled?: boolean };
    following?: { enabled?: boolean };
  };
}

/** For an answer that failed without saying why (a gateway's 502, say).
 * People may read this in a toast; the status is on the error for code. */
const UNEXPLAINED = "Something went wrong. Try again.";

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status: number, code?: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function requestFor<T>(
  context: ClientContext,
  path: string,
  options?: RequestInit,
  timeoutMs = 20_000
): Promise<T> {
  const method = (options?.method ?? "GET").toUpperCase();
  const attempts = method === "GET" ? 2 : 1;
  const retryableStatuses = new Set([408, 425, 429, 500, 502, 503, 504]);
  let res: Response | null = null;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      res = await fetchApiFor(context, path, {
        ...options,
        signal: controller.signal,
      });
    } catch (error) {
      if (attempt + 1 < attempts) {
        await new Promise<void>((resolve) => setTimeout(resolve, 260));
        continue;
      }
      if (controller.signal.aborted) {
        throw new ApiError("This is taking longer than expected. Try again.", 408, "request_timeout");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }

    if (retryableStatuses.has(res.status) && attempt + 1 < attempts) {
      await res.body?.cancel().catch(() => undefined);
      await new Promise<void>((resolve) => setTimeout(resolve, 260));
      continue;
    }
    break;
  }

  if (!res) {
    const productName = context.config.client === "ios" ? "Pinkslip" : "pinkslip";
    throw new ApiError(`Couldn't reach ${productName}. Try again.`, 503, "network_unavailable");
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await res.json().catch(() => null)
    : await res.text().catch(() => null);

  if (typeof payload === "object" && payload !== null) {
    const nextToken = (payload as Record<string, unknown>).native_token;
    if (typeof nextToken === "string" && nextToken) {
      await context.config.onAccessToken?.(nextToken);
    }
  }

  if (!res.ok) {
    const data = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : undefined;
    const message = typeof data?.error === "string" ? data.error : UNEXPLAINED;
    const code = typeof data?.code === "string" ? data.code : undefined;
    throw new ApiError(message, res.status, code, payload);
  }

  return payload as T;
}

async function requestBlobFor(context: ClientContext, path: string, timeoutMs = 60_000): Promise<Blob> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetchApiFor(context, path, { signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError("This is taking longer than expected. Try again.", 408, "request_timeout");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: unknown; code?: unknown } | null;
    throw new ApiError(
      typeof payload?.error === "string" ? payload.error : UNEXPLAINED,
      response.status,
      typeof payload?.code === "string" ? payload.code : undefined,
      payload,
    );
  }
  return response.blob();
}

type JobMutationListener = (job: Job) => void;
const jobMutationListeners = new Set<JobMutationListener>();

function publishJobMutation(job: Job): void {
  for (const listener of jobMutationListeners) listener(job);
}

export interface Job {
  id: string;
  company_id: string;
  external_id: string;
  title: string;
  url: string;
  location: string;
  department: string | null;
  posted_at: string | null;
  first_seen_at: string;
  evergreen: boolean | number;
  match_fact?: string | null;
  specialties?: RoleId[];
  sponsorship_available?: boolean | null;
  source_type?: CompanySourceType | null;
  dismissed: number;
  description: string | null;
  salary: string | null;
  /** The job page's: each pay range with its zone or places (pay by place). */
  pay_ranges?: PayRange[];
  closed_at: string | null;
  company_name: string;
  company_domain: string;
  ats_type?: CompanySourceType;
  ats_slug?: string;
  saved?: boolean | number;
  applied?: boolean | number;
  applied_at?: string;
  /** The job's application stage for this user; null when it isn't tracked. */
  application_stage?: ApplicationStage | null;
  content_pending?: boolean;
  content_refresh_after_ms?: number | null;
  /** The job page's: recruiters listed at the company. Missing from servers before 2026-12-07. */
  recruiters?: number;
}

export interface Company {
  id: string;
  name: string;
  ats_type: CompanySourceType;
  ats_slug: string;
  website: string;
  enabled: boolean | number;
  last_poll_status: string | null;
  last_poll_error: string | null;
  last_polled_at: string | null;
  /** Consecutive failed polls; 0 once a poll succeeds. */
  poll_failure_count?: number;
  /**
   * When this source was first quarantined ("broken since"). Quarantined
   * sources back off to one retry a day instead of every 15 minutes, and are
   * listed under the admin "Needs fixing" filter.
   */
  quarantined_at?: string | null;
  blocked?: boolean | number;
  /** This account follows it (FOLLOWING); 0 for guests. */
  following?: boolean | number;
}

/** What Admin's "paste a link" read from an event's page, to check before saving. */
export interface EventDraft {
  title: string;
  starts_at: string | null;
  ends_at: string | null;
  location: string;
  online: boolean;
  url: string;
  signup_closes_at: string | null;
  host: string;
  about: string;
  organizer: string;
  source: "structured_data" | "ai" | "page_title";
}

export interface EventInput {
  company_id: string;
  title: string;
  starts_at: string;
  ends_at?: string | null;
  location?: string;
  online?: boolean;
  url: string;
  signup_closes_at?: string | null;
  audience?: string;
  host?: string;
  about?: string;
  points?: string[];
}

export type ResumeImportErrorCode =
  | "authentication_required"
  | "file_too_large"
  | "unsupported_type"
  | "invalid_pdf"
  | "protected_pdf"
  | "no_extractable_text"
  | "offline"
  | "conversion_unavailable"
  | "import_rate_limited"
  | "unknown";

export interface ResumeImportResult {
  profile: ResumeProfile;
  counts: {
    experience: number;
    education: number;
    projects: number;
    skills: number;
    additional: number;
  };
  warnings: string[];
  assessment: ResumeImportAssessment;
}

export interface ContentReport {
  id: string;
  company_id: string | null;
  job_id: string | null;
  report_type: string;
  notes: string;
  status: "open" | "resolved" | "dismissed";
  admin_response: string | null;
  created_at: string;
  company_name: string | null;
  job_title: string | null;
}

export interface FeedbackSubmission {
  id: string;
  user_id: string;
  submission_type: "company_request" | "feature_request" | "general_feedback";
  title: string;
  details: string;
  careers_url: string | null;
  status: "new" | "planned" | "resolved" | "declined";
  admin_response: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  user_name?: string | null;
}

export interface JobReview {
  job_id: string;
  state: "needs_review" | "approved" | "rejected";
  reason_codes: string[];
  evidence: {
    title?: string;
    description_excerpt?: string;
    min_years?: number | null;
    seniority?: string;
    requires_advanced_degree?: boolean;
  };
  classifier_version: string;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  title: string;
  url: string;
  location: string;
  company_name: string;
}

export interface ProductMetrics {
  period_days: number;
  notification_latency_seconds: number;
  notification_open_rate: number;
  notifications_sent: number;
  /** Last 30 days, from the notification log; absent before it's deployed. */
  notifications_by_kind?: { kind: string; sent: number; opened: number }[];
  apply_clicks_within_one_hour: number;
  eligible_job_dismissal_rate: number;
  users_with_enough_matches: number;
  total_profiles: number;
  onboarding_completion_rate: number;
  accounts_created: number;
  push_registrations: number;
  profile_adjustments: number;
  tailoring_to_application_rate: number;
  tailoring_quality: TailoringQualitySnapshot & {
    ready: boolean;
    insufficientSample: boolean;
    failedGates: string[];
  };
  open_reports: number;
  open_feedback: number;
  events: Record<string, number>;
}

export interface User {
  id: string;
  name: string;
  role: "user" | "admin";
  created_at: string;
}

export interface SessionInfo {
  state: "anonymous" | "guest" | "authenticated";
}

export interface AccountInfo {
  authenticated: boolean;
  email: string | null;
  provider?: "apple" | "email" | "google" | null;
  /** Every way the account signs in, the primary first. */
  providers: string[];
  /** Whether the email sign-in has a password. */
  has_password?: boolean;
  identity_count?: number;
}

export interface AppFeatures {
  access_required: boolean;
  outreach_enabled?: boolean;
  /** A company's People: names when signed in, a count for guests. */
  outreach_people_enabled?: boolean;
  auto_apply_enabled?: boolean;
  auto_submit_enabled?: boolean;
  /** Pinkslip's own browser sends applications (admins only for now). */
  auto_apply_send_enabled?: boolean;
  /** Following companies (FOLLOWING, admins only for now). */
  following_enabled?: boolean;
  web_apple_sign_in_enabled?: boolean;
  google_sign_in_enabled?: boolean;
  password_sign_in_enabled?: boolean;
  /** The server can set a password right after a code sign-in. */
  password_after_code_enabled?: boolean;
  tailoring_enabled: boolean;
  tailoring_provider: "workers_ai" | null;
  tailoring_model: string;
  /** Support Pinkslip; null or missing hides the row. */
  support?: SupportOffer | null;
}

export type Tailoring = StructuredTailoring;
export type { StructuredTailoring, TailoredResume, TailoringArtifact, TailoringValidation };

export interface TailorUsage {
  provider: "workers_ai";
  model: string;
  app_today: number;
  user_today: number;
  included_user_today: number;
  daily_limit: number | null;
  app_remaining: number | null;
  user_remaining: number | null;
  included_user_remaining: number | null;
  provider_units_today: number;
  provider_units_limit: number | null;
  provider_units_remaining: number | null;
  resets_at: string;
}

export interface FetchRun {
  id: string;
  scope: string;
  status: "running" | "ok" | "error";
  companies_attempted: number;
  companies_succeeded: number;
  companies_failed: number;
  new_jobs_found: number;
  notifications_sent: number;
  errors_json: string | null;
  started_at: string;
  finished_at: string | null;
  duration_ms: number | null;
}

export interface LatencySummary {
  p50_minutes: number | null;
  p95_minutes: number | null;
  samples: number;
}

export interface PollTierLatency {
  tier: 1 | 2;
  mode: "cron" | "queue";
  target_interval_minutes: number;
  sources: number;
  overdue_sources: number;
  poll_gap: LatencySummary;
  alert_delay: LatencySummary;
  estimated_p95_minutes: number | null;
}

export type ClassificationVerdict = "rules" | "jev" | "neither" | "unclear";

export interface ClassificationCall {
  decision: "include" | "exclude" | "unsure";
  reason: string | null;
}

export interface ClassificationField {
  field: string;
  label: string;
  rules: string;
  jev: string;
  confidence: number | null;
  mismatch: boolean;
}

export interface ClassificationDisagreement {
  cache_key: string;
  company: string;
  title: string | null;
  location: string | null;
  job_url: string | null;
  truncated: boolean;
  completed_at: string;
  kind: "rules_only" | "jev_only";
  rules: ClassificationCall;
  jev: ClassificationCall;
  fields: ClassificationField[];
  review: { verdict: ClassificationVerdict; note: string | null; reviewed_at: string } | null;
}

export interface ClassificationDisagreements {
  available: boolean;
  scanned?: number;
  counts?: Record<"agree" | "rules_only" | "jev_only" | "jev_unsure" | "not_comparable", number>;
  verdicts?: Record<ClassificationVerdict, number>;
  month_spent_usd?: number;
  monthly_budget_usd?: number;
  disagreements?: ClassificationDisagreement[];
}

export interface VerifyCompanyResult {
  ok: boolean;
  error?: string;
  total_jobs?: number;
  sample_jobs?: Array<{
    externalId: string;
    title: string;
    url: string;
    location: string;
    department: string | null;
    postedAt: string | null;
    description: string | null;
    salary: string | null;
  }>;
}

export interface JobsListMeta {
  total: number;
  count?: number;
  has_more?: boolean;
  next_offset?: number;
  /** Every job the feed matches, on its first page (Worker from Nov 8 2026);
   * `total` only counts the rows fetched for the page. */
  matching?: number;
  /** `matching` stopped at the cap, so there are at least that many. */
  matching_capped?: boolean;
}

export type CareerStageQuery =
  | CareerStage
  | `${CareerStage},${CareerStage}`
  | `${CareerStage},${CareerStage},${CareerStage}`;

export interface JobsListParams {
  /** One company's open jobs (the company page). */
  company_id?: string;
  limit?: string;
  offset?: string;
  q?: string;
  locations?: string;
  roles?: string;
  saved?: string;
  min_salary?: string;
  max_salary?: string;
  stages?: CareerStageQuery;
  /** @deprecated Older clients may continue sending numeric experience bounds. */
  min_yoe?: string;
  /** @deprecated Older clients may continue sending numeric experience bounds. */
  max_yoe?: string;
  posted?: string;
  /** "all" with `q` or `company_id`: every open job, not only those matching your search. */
  scope?: "all";
  /** "pay": highest pay first. Newest first when it's left out. */
  sort?: "pay";
  /** "1": stop counting `matching` at the cap, for a client that can show it. */
  count_cap?: "1";
  /** "1": only jobs at companies this account follows. */
  following?: "1";
  /** "1": only jobs whose form Pinkslip's own sends can fill. */
  sends?: "1";
}

export interface MeResponse {
  user: User | null;
  session: SessionInfo;
  account: AccountInfo | null;
  is_admin: boolean;
  features?: AppFeatures;
  native_token?: string;
}

export interface AccountDeletionResponse extends MeResponse {
  apple_revoke_required: boolean;
}

export interface PreferenceState {
  search_profile: SearchProfileV1;
}

function createEndpoints(context: ClientContext) {
  const resolveUrl = (path: string) => resolveUrlFor(context, path);
  const fetchApi = (path: string, options?: RequestInit, allowTokenRecovery = true) =>
    fetchApiFor(context, path, options, allowTokenRecovery);
  const request = <T>(path: string, options?: RequestInit, timeoutMs?: number) =>
    requestFor<T>(context, path, options, timeoutMs);
  const requestBlob = (path: string, timeoutMs?: number) => requestBlobFor(context, path, timeoutMs);

  return {
  resolveUrl,
  fetchApi,
  native: {
    startSession: () =>
      request<{ token: string; expires_at: string; session: SessionInfo }>(
        "/native/session",
        { method: "POST" }
      ),
  },
  bootstrap: {
    get: () => request<{ me: MeResponse; preferences: PreferenceState }>("/bootstrap", undefined, 12_000),
  },
  /** Anonymous catalog reads. `credentials: "omit"` keeps browser requests
   * credential-free, matching the server-side public contract. */
  public: {
    jobs: () => request<PublicJobList>("/public/jobs", { credentials: "omit" }, 12_000),
    job: (id: string) => request<PublicJob>(`/public/jobs/${encodeURIComponent(id)}`, { credentials: "omit" }),
    company: (slug: string) => request<PublicCompany>(`/public/companies/${encodeURIComponent(slug)}`, { credentials: "omit" }),
    /** Every company with public roles, and the Companies page's numbers for each. */
    companies: () => request<PublicCompanyStats>("/public/companies", { credentials: "omit" }),
  },
  jobs: {
    list: (params?: JobsListParams) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params ?? {})) {
        if (value !== undefined) query.set(key, value);
      }
      const encoded = query.toString();
      const qs = encoded ? `?${encoded}` : "";
      return request<{ jobs: Job[]; meta: JobsListMeta }>(`/jobs${qs}`);
    },
    get: (id: string) => request<Job>(`/jobs/${id}`),
    dismiss: (id: string) =>
      request<Job>(`/jobs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ dismissed: true }),
      }),
    undismiss: (id: string) =>
      request<Job>(`/jobs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ dismissed: false }),
      }),
    block: (id: string) =>
      request<void>(`/jobs/${id}/block`, { method: "DELETE" }),
    markApplied: async (id: string) => {
      const job = await request<Job>(`/jobs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ applied: true, dismissed: true }),
      });
      publishJobMutation(job);
      return job;
    },
    unmarkApplied: async (id: string) => {
      const job = await request<Job>(`/jobs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ applied: false, dismissed: false }),
      });
      publishJobMutation(job);
      return job;
    },
  },
  companies: {
    list: (atsType?: CompanySourceType) => {
      const qs = atsType ? `?ats_type=${atsType}` : "";
      return request<{ companies: Company[] }>(`/companies${qs}`, undefined, 12_000);
    },
    toggle: (id: string, enabled: boolean) =>
      request<Company>(`/companies/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      }),
    update: (id: string, data: { name?: string; ats_type?: PollableCompanySourceType; ats_slug?: string }) =>
      request<Company>(`/companies/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    poll: (id: string) =>
      request<Company & { new_jobs?: number }>(`/companies/${id}/poll`, { method: "POST" }, 60_000),
    delete: (id: string) =>
      request<void>(`/companies/${id}`, { method: "DELETE" }),
    create: (data: {
      name: string;
      ats_type: PollableCompanySourceType;
      ats_slug: string;
      website?: string;
    }) =>
      request<Company>("/companies", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    verify: (data: { ats_type: PollableCompanySourceType; ats_slug: string }) =>
      request<VerifyCompanyResult>("/companies/verify", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    block: (id: string) =>
      request<{ blocked: boolean }>(`/interactions/companies/${id}/block`, { method: "POST" }),
    restore: (id: string) =>
      request<{ blocked: boolean }>(`/interactions/companies/${id}/block`, { method: "DELETE" }),
    follow: (id: string) =>
      request<{ following: boolean }>(`/interactions/companies/${encodeURIComponent(id)}/follow`, { method: "POST" }),
    unfollow: (id: string) =>
      request<{ following: boolean }>(`/interactions/companies/${encodeURIComponent(id)}/follow`, { method: "DELETE" }),
    /** Its events still on its page, soonest first. */
    events: (id: string) => request<{ events: CompanyEvent[] }>(`/companies/${id}/events`),
  },
  events: {
    get: (id: string) => request<CompanyEvent>(`/events/${id}`),
    /** Remind me: a push the day before. */
    remind: (id: string) => request<{ reminded: boolean }>(`/events/${id}/reminder`, { method: "PUT" }),
    unremind: (id: string) => request<{ reminded: boolean }>(`/events/${id}/reminder`, { method: "DELETE" }),
    admin: {
      list: () => request<{ events: Array<CompanyEvent & { reminders: number }> }>("/events"),
      preview: (url: string) =>
        request<{ draft: EventDraft; company: { id: string; name: string } | null }>("/events/preview", {
          method: "POST",
          body: JSON.stringify({ url }),
        }, 20_000),
      create: (event: EventInput) =>
        request<CompanyEvent & { reminders: number }>("/events", { method: "POST", body: JSON.stringify(event) }),
      update: (id: string, event: Partial<EventInput>) =>
        request<CompanyEvent & { reminders: number }>(`/events/${id}`, { method: "PATCH", body: JSON.stringify(event) }),
      delete: (id: string) => request<void>(`/events/${id}`, { method: "DELETE" }),
    },
  },
  preferences: {
    get: () => request<PreferenceState>("/preferences"),
    update: (prefs: Partial<PreferenceState>) =>
      request<PreferenceState>("/preferences", {
        method: "PUT",
        body: JSON.stringify(prefs),
      }),
  },
  push: {
    settings: () =>
      request<{
        enabled: boolean;
        push_enabled: boolean;
        updated_at: string | null;
        vapid_public_key: string | null;
      }>("/push/settings"),
    updateSettings: (data: { enabled?: boolean; push_enabled?: boolean }) =>
      request<{ enabled: boolean; push_enabled: boolean }>("/push/settings", {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    opened: (jobIds: string | string[], notificationId?: string) =>
      request<void>("/push/opened", {
        method: "POST",
        body: JSON.stringify({
          job_ids: Array.isArray(jobIds) ? jobIds : [jobIds],
          ...(notificationId ? { notification_id: notificationId } : {}),
        }),
      }),
    subscribe: (subscription: { toJSON(): unknown }) =>
      request<{ ok: boolean }>("/push/subscribe", {
        method: "POST",
        body: JSON.stringify(subscription.toJSON()),
      }),
    unsubscribe: (endpoint: string) =>
      request<{ ok: boolean }>("/push/subscribe", {
        method: "DELETE",
        body: JSON.stringify({ endpoint }),
      }),
    registerApns: (token: string, installationId: string) =>
      request<{ id: string }>("/push/apns", {
        method: "POST",
        body: JSON.stringify({ token, installation_id: installationId }),
      }),
    test: (delay = 0) =>
      request<{ sent: number; total: number }>(`/push/test${delay ? `?delay=${delay}` : ""}`, {
        method: "POST",
      }),
  },
  today: {
    get: () => request<TodayResponse>("/today"),
    seen: () => request<{ seen_at: string }>("/today/seen", { method: "POST" }),
  },
  notifications: {
    settings: () => request<NotificationSettings>("/notifications"),
    update: (change: NotificationSettingsChange) =>
      request<NotificationSettings>("/notifications", {
        method: "PATCH",
        body: JSON.stringify(change),
      }),
  },
  auth: {
    // Mint (or fetch) a bearer token for native extensions (Widgets, Share).
    getToken: () =>
      request<{ token: string }>("/auth/token", { method: "POST" }),
    signInWithApple: (data: {
      identityToken: string;
      authorizationCode?: string;
      user?: string;
      email?: string;
      fullName?: string;
      nonce?: string;
    }) =>
      request<MeResponse>("/auth/apple/exchange", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /** Mails a 6-digit code: sign in without a password, sign up, or reset one. */
    startEmailCode: (email: string) =>
      // `local_code` only from a local server with no email service.
      request<{ ok: boolean; expires_at: string; local_code?: string }>("/auth/email/code/start", {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
    /** Signs in with the code; with `password`, also sets the account's password. */
    verifyEmailCode: (data: { email: string; code: string; password?: string }) =>
      request<MeResponse & { native_token?: string }>("/auth/email/code/verify", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    signInWithPassword: (data: { email: string; password: string }) =>
      request<MeResponse & { native_token?: string }>("/auth/password/login", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /** Makes (or replaces) the password within 15 minutes of a code sign-in. */
    setPassword: (password: string) =>
      request<MeResponse>("/auth/password", {
        method: "POST",
        body: JSON.stringify({ password }),
      }),
    /** The iPhone's Google sign-in: open `url` in the system's sign-in sheet,
     * then finish with the `state` it returns to `return_url` with. */
    startGoogleNative: () =>
      request<{ url: string; state: string; return_url: string }>("/auth/google/native/start", { method: "POST" }),
    finishGoogleNative: (state: string, handoff?: string) =>
      request<MeResponse & { native_token: string }>("/auth/google/native/finish", {
        method: "POST",
        body: JSON.stringify({ state, handoff }),
      }),
    /** `installationId` is this phone's, so its alerts stop with the session. */
    logout: (installationId?: string) =>
      request<MeResponse>("/auth/logout", {
        method: "POST",
        ...(installationId ? { body: JSON.stringify({ installation_id: installationId }) } : {}),
      }),
    deleteAccount: () =>
      request<AccountDeletionResponse>("/auth/account", { method: "DELETE" }),
  },
  stats: {
    get: () =>
      request<{
        totalJobs: number;
        newToday: number;
        activeCompanies: number;
        appliedJobs: number;
        savedJobs: number;
        lastPolled: string | null;
      }>("/stats"),
  },
  me: {
    get: () => request<MeResponse>("/me"),
    update: (data: { name: string }) =>
      request<MeResponse>("/me", {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
  },
  access: {
    unlock: (code: string) =>
      request<{ ok: boolean; required: boolean }>("/access", {
        method: "POST",
        body: JSON.stringify({ code }),
      }),
  },
  savedJobs: {
    list: () => request<{ jobs: Job[] }>("/jobs/saved/list"),
    save: async (id: string) => {
      const job = await request<Job>(`/jobs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ saved: true }),
      });
      publishJobMutation(job);
      return job;
    },
    unsave: async (id: string) => {
      const job = await request<Job>(`/jobs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ saved: false }),
      });
      publishJobMutation(job);
      return job;
    },
  },
  apply: {
    prepare: (jobId: string) => request<PreparedApplication>(`/apply/jobs/${jobId}`, undefined, 30_000),
    /** `answerer: "haiku"`: Claude answers the page (an admin's Kit switch). */
    plan: (jobId: string | null, controls: FormControl[], options: { answerer?: "haiku" } = {}) =>
      request<ApplyPlan & { cost_usd: number }>("/apply/plan", {
        method: "POST",
        body: JSON.stringify({ job_id: jobId, controls, ...(options.answerer ? { answerer: options.answerer } : {}) }),
      }, 30_000),
    report: (report: Record<string, unknown>) =>
      request<void>("/apply/report", { method: "POST", body: JSON.stringify(report) }),
    /** Workday's "verify your email" link for a site, once forwarded mail brought it. */
    workdayVerify: (host: string) =>
      request<{ link: string | null }>(`/apply/workday-verify?host=${encodeURIComponent(host)}`),
    /** A Workday menu that couldn't be filled, as markup; kept for admins. */
    menu: (snapshot: { host: string; label: string; closed: string; field: string; popup: string; rows: number }) =>
      request<void>("/apply/menu", { method: "POST", body: JSON.stringify(snapshot) }),
    learn: (controls: FormControl[]) =>
      request<{ saved: number }>("/apply/learn", {
        method: "POST",
        body: JSON.stringify({ controls }),
      }),
    saveAnswers: (jobId: string, answers: Record<string, ApplicationAnswerValue | null>) =>
      request<PreparedApplication>(`/apply/jobs/${jobId}/answers`, {
        method: "PUT",
        body: JSON.stringify({ answers }),
      }, 30_000),
    /** The answers bank, newest first. */
    answers: () => request<{ answers: SavedApplicationAnswer[] }>("/apply/answers"),
    setAnswer: (key: string, value: ApplicationAnswerValue, label?: string) =>
      request<SavedApplicationAnswer>(`/apply/answers/${encodeURIComponent(key)}`, {
        method: "PUT",
        body: JSON.stringify(label ? { value, label } : { value }),
      }),
    deleteAnswer: (key: string) =>
      request<void>(`/apply/answers/${encodeURIComponent(key)}`, { method: "DELETE" }),
    /** The resume PDF Pinkslip's sends upload; 404 until there is one. */
    sendResume: () => request<ApplyResumeInfo>("/apply/resume"),
    uploadSendResume: (pdf: Blob | ArrayBuffer, name: string) =>
      request<ApplyResumeInfo>(`/apply/resume?name=${encodeURIComponent(name)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
        body: pdf,
      }, 60_000),
    deleteSendResume: () => request<void>("/apply/resume", { method: "DELETE" }),
    /** Pinkslip's browser applies to a job; a dry run stops before Submit. */
    startSend: (jobId: string, dryRun = false) =>
      request<ApplySend>("/apply/sends", { method: "POST", body: JSON.stringify({ job_id: jobId, dry_run: dryRun }) }, 30_000),
    sends: () => request<{ sends: ApplySend[] }>("/apply/sends"),
    send: (sendId: string) => request<ApplySend>(`/apply/sends/${encodeURIComponent(sendId)}`),
    /** Answers to what a send stopped on, by question ref; starts it again unless `resend` is false. */
    answerSend: (sendId: string, answers: Record<string, string | string[]>, resend = true) =>
      request<{ saved: number; send: ApplySend | null }>(`/apply/sends/${encodeURIComponent(sendId)}/answers`, {
        method: "POST",
        body: JSON.stringify({ answers, resend }),
      }, 30_000),
    /** Sends that stopped on questions, each question once; null when none wait. */
    waitingSends: () => request<{ waiting: WaitingSends | null }>("/apply/waiting"),
    /** Answers by question id, kept until Send all. */
    keepWaitingAnswers: (answers: Record<string, string | string[]>) =>
      request<{ waiting: WaitingSends | null }>("/apply/waiting/answers", { method: "PUT", body: JSON.stringify({ answers }) }),
    /** Send all: each waiting send starts again; any that can't say why. */
    sendWaiting: () =>
      request<{ started: ApplySend[]; failed: Array<{ job_id: string; company: string; code: string; error: string }> }>(
        "/apply/waiting/send", { method: "POST" }, 60_000),
    /** Don't send: everything waiting is dropped. */
    dropWaiting: () => request<void>("/apply/waiting/drop", { method: "POST" }),
    /** Stops a send that's filling or waiting on the person; 409 once it's pressing Submit. */
    stopSend: (sendId: string) => request<ApplySend>(`/apply/sends/${encodeURIComponent(sendId)}/stop`, { method: "POST" }),
    /** The code Greenhouse emailed, when forwarding didn't bring it. */
    sendCode: (sendId: string, code: string) =>
      request<void>(`/apply/sends/${encodeURIComponent(sendId)}/code`, { method: "POST", body: JSON.stringify({ code }) }),
    /** The filled form, or the confirmation page, as Pinkslip's browser saw it. */
    sendShot: (sendId: string, which: "form" | "confirmation") =>
      requestBlob(`/apply/sends/${encodeURIComponent(sendId)}/shots/${which}`),
    /** How a strong match is handled as it posts: Ask me, Apply for me, or off, and Pause. */
    autoApplySettings: () => request<AutoApplySettings>("/apply/settings"),
    /** `pause: null` resumes. */
    saveAutoApplySettings: (input: { mode?: AutoApplyMode; pause?: AutoApplyPause | null; written?: WrittenMode; scope?: AutoApplyScope }) =>
      request<AutoApplySettings>("/apply/settings", { method: "PUT", body: JSON.stringify(input) }),
    /** The "Apply for you?" push's buttons. */
    answerAsk: (jobId: string, action: ApplyAskAction) =>
      request<{ status: "applied" | "dismissed" | "sent"; send: ApplySend | null }>(
        `/apply/asks/${encodeURIComponent(jobId)}`, { method: "POST", body: JSON.stringify({ action }) }, 30_000),
  },
  outreach: {
    list: (jobId?: string) =>
      request<{ threads: OutreachThread[] }>(
        `/outreach/threads${jobId ? `?job_id=${encodeURIComponent(jobId)}` : ""}`
      ),
    get: (threadId: string) => request<OutreachThread>(`/outreach/threads/${threadId}`),
    start: (jobId: string) =>
      request<OutreachThread>("/outreach/threads", {
        method: "POST",
        body: JSON.stringify({ job_id: jobId }),
      }),
    /** A company's People: its listed recruiters and anyone you've written to
     * there, best first. Guests get the count alone ("3 recruiters at Stripe ·
     * Sign in to see them"). */
    people: (companyId: string) =>
      request<CompanyPeople>(`/outreach/companies/${encodeURIComponent(companyId)}/people`),
    /** Someone from People: your thread with them, or a new draft. */
    open: (contactId: string, jobId?: string) =>
      request<OutreachThread>("/outreach/threads", {
        method: "POST",
        body: JSON.stringify(jobId ? { contact_id: contactId, job_id: jobId } : { contact_id: contactId }),
      }),
    edit: (messageId: string, changes: { subject?: string; body?: string }) =>
      request<OutreachThread>(`/outreach/messages/${messageId}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      }),
    markSent: (messageId: string, timeZone: string) =>
      request<OutreachThread>(`/outreach/messages/${messageId}/sent`, {
        method: "POST",
        body: JSON.stringify({ time_zone: timeZone }),
      }),
    markReplied: (threadId: string) =>
      request<OutreachThread>(`/outreach/threads/${threadId}/replied`, { method: "POST" }),
    stop: (threadId: string) =>
      request<OutreachThread>(`/outreach/threads/${threadId}/stop`, { method: "POST" }),
    discard: (threadId: string) =>
      request<void>(`/outreach/threads/${threadId}`, { method: "DELETE" }),
  },
  appliedJobs: {
    list: () => request<{ jobs: Job[] }>("/jobs/applied/list"),
  },
  applications: {
    list: (stage?: ApplicationStage) =>
      request<{ applications: Application[] }>(`/applications${stage ? `?stage=${stage}` : ""}`),
    get: (id: string) => request<ApplicationDetail>(`/applications/${id}`),
    /** Tracks a job at a stage, creating its application if needed. */
    track: (jobId: string, stage: ApplicationStage) =>
      request<ApplicationDetail>("/applications", {
        method: "POST",
        body: JSON.stringify({ job_id: jobId, stage }),
      }),
    /** A `stage_date` sent with a new `stage` is that stage's; null clears it. */
    update: (id: string, changes: { stage?: ApplicationStage; stage_date?: string | null; notes?: string }) =>
      request<ApplicationDetail>(`/applications/${id}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      }),
    remove: (id: string) => request<void>(`/applications/${id}`, { method: "DELETE" }),
    /** Moves one step to when it happened: a day ("2026-10-02") or an instant, never ahead. */
    setEventDate: (id: string, eventId: string, occurredAt: string) =>
      request<ApplicationDetail>(`/applications/${id}/events/${eventId}`, {
        method: "PATCH",
        body: JSON.stringify({ occurred_at: occurredAt }),
      }),
  },
  /** Email tracking: the forwarding address and what forwarded mail reported. */
  inbox: {
    get: () => request<Inbox>("/inbox"),
    rotate: () => request<Inbox>("/inbox/rotate", { method: "POST" }),
    /** "Email me these steps": sends setup's steps to the account's email. */
    stepsEmail: (provider: ForwardingProvider, scope?: ForwardingScope) =>
      request<{ ok: true; to: string }>("/inbox/steps-email", { method: "POST", body: JSON.stringify({ provider, scope }) }),
    emails: (status?: InboundEmailStatus) =>
      request<{ emails: InboundEmail[] }>(`/inbox/emails${status ? `?status=${status}` : ""}`),
    assign: (emailId: string, applicationIds: string[]) =>
      request<{ ok: true }>(`/inbox/emails/${emailId}/assign`, {
        method: "POST",
        body: JSON.stringify({ application_ids: applicationIds }),
      }),
    dismiss: (emailId: string) => request<{ ok: true }>(`/inbox/emails/${emailId}/dismiss`, { method: "POST" }),
    /** With an application, only that application's step is undone. */
    undo: (emailId: string, applicationId?: string) => request<{ ok: true }>(`/inbox/emails/${emailId}/undo`, {
      method: "POST",
      body: JSON.stringify(applicationId ? { application_id: applicationId } : {}),
    }),
  },
  profile: {
    get: () =>
      request<{ data: ResumeProfile; id: number | null; updated_at: string | null }>("/profile"),
    update: (data: ResumeProfile, options?: { keepalive?: boolean }) =>
      request<{ data: ResumeProfile; id: number | null; updated_at: string | null }>("/profile", {
        method: "PUT",
        body: JSON.stringify({ data }),
        keepalive: options?.keepalive,
      }),
  },
  resumeImport: {
    parse: (file: ResumeUploadFile) => {
      const body = new FormData();
      body.append("file", file, "name" in file ? (file as File).name : "resume.pdf");
      return request<ResumeImportResult>("/resume-import/parse", {
        method: "POST",
        body,
      }, 45_000);
    },
    ocr: (pages: Blob[]) => {
      const body = new FormData();
      for (const [index, page] of pages.entries()) {
        const extension = page.type === "image/png"
          ? "png"
          : page.type === "image/webp"
            ? "webp"
            : "jpg";
        body.append("page", page, `page-${index + 1}.${extension}`);
      }
      return request<ResumeImportResult>("/resume-import/ocr", {
        method: "POST",
        body,
      }, 90_000);
    },
  },
  tailor: {
    get: (jobId: string) => request<{ tailoring: Tailoring | null }>(`/tailor/${jobId}`),
    plan: (jobId: string) =>
      request<{ tailoring: StructuredTailoring }>(`/tailor/${jobId}/plan`, {
        method: "POST",
      }, 60_000),
    generate: (
      id: string,
      data: { selectedEvidenceIds: string[]; excludedEvidenceIds?: string[] }
    ) => request<{ tailoring: StructuredTailoring }>(`/tailorings/${id}/generate`, {
      method: "POST",
      body: JSON.stringify(data),
    }, 90_000),
    regenerateBullet: (id: string, data: {
      section: "experience" | "projects";
      sourceEntryId: string;
      bulletId: string;
      instruction?: string;
    }) => request<{ tailoring: StructuredTailoring }>(`/tailorings/${id}/regenerate`, {
      method: "POST",
      body: JSON.stringify(data),
    }, 90_000),
    recordQuality: (id: string, data: {
      stage: "preview" | "compile";
      outcome: "succeeded" | "failed";
      durationMs?: number;
      pageCount?: number;
      errorCode?: string;
    }) => request<void>(`/tailorings/${id}/quality`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
    usage: (model?: string) => {
      const params = new URLSearchParams();
      if (model) params.set("model", model);
      const qs = params.size ? `?${params.toString()}` : "";
      return request<{ usage: TailorUsage }>(`/tailor/usage${qs}`);
    },
    saveStructured: (id: string, resume_draft: TailoredResume, selectedEvidenceIds: string[]) =>
      request<{ tailoring: StructuredTailoring }>(`/tailorings/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ resume_draft, selectedEvidenceIds }),
      }),
    createArtifact: (id: string, data: {
      pdf: Blob;
      resume: TailoredResume;
      validation: TailoringValidation;
      typstSource: string;
      templateVersion: string;
      compilerVersion: string;
      pageCount: number;
    }) => {
      const body = new FormData();
      body.set("pdf", data.pdf, "tailored-resume.pdf");
      body.set("resume_json", JSON.stringify(data.resume));
      body.set("validation_json", JSON.stringify(data.validation));
      body.set("typst_source", data.typstSource);
      body.set("template_version", data.templateVersion);
      body.set("compiler_version", data.compilerVersion);
      body.set("page_count", String(data.pageCount));
      return request<{ artifact: TailoringArtifact }>(`/tailorings/${id}/artifacts`, {
        method: "POST",
        body,
      }, 60_000);
    },
    artifacts: {
      list: (id: string) =>
        request<{ artifacts: TailoringArtifact[] }>(`/tailorings/${id}/artifacts`),
      download: (id: string, artifactId: string) =>
        requestBlob(`/tailorings/${id}/artifacts/${artifactId}`),
      select: (id: string, artifactId: string) =>
        request<{ artifact: TailoringArtifact }>(`/tailorings/${id}/artifacts/${artifactId}/select`, {
          method: "POST",
        }),
      delete: (id: string, artifactId: string) =>
        request<{ ok: true }>(`/tailorings/${id}/artifacts/${artifactId}`, {
          method: "DELETE",
        }),
      deleteAll: (id: string) =>
        request<{ ok: true; deleted: number }>(`/tailorings/${id}/artifacts`, {
          method: "DELETE",
        }),
    },
  },
  runs: {
    list: (limit = 50) => request<{ runs: FetchRun[] }>(`/runs?limit=${limit}`),
    latency: () => request<{ generated_at: string; tiers: PollTierLatency[] }>("/runs/latency"),
  },
  classification: {
    disagreements: () => request<ClassificationDisagreements>("/metrics/classification/disagreements"),
    review: (cacheKey: string, verdict: ClassificationVerdict, note?: string) =>
      request<NonNullable<ClassificationDisagreement["review"]>>(
        `/metrics/classification/reviews/${encodeURIComponent(cacheKey)}`,
        { method: "PUT", body: JSON.stringify({ verdict, note }) }
      ),
    clearReview: (cacheKey: string) =>
      request<void>(`/metrics/classification/reviews/${encodeURIComponent(cacheKey)}`, { method: "DELETE" }),
  },
  recruiters: {
    review: () => request<RecruiterReview>("/recruiters"),
    /** Sources a few more catalog companies; about 3 seconds each. */
    run: (count: number) =>
      request<{ runs: RecruiterRun[] }>("/recruiters/run", { method: "POST", body: JSON.stringify({ count }) }, 120_000),
    /** Searches the companies you picked (Paper R3); about 3 seconds each. */
    runCompanies: (companyIds: string[]) =>
      request<{ runs: RecruiterRun[] }>("/recruiters/run", { method: "POST", body: JSON.stringify({ company_ids: companyIds }) }, 120_000),
    /** Catalog companies to choose from, most open jobs first. */
    companies: (params: { q?: string; filter?: "hiring" | "not_searched" | "has_format" | "wanted" } = {}) => {
      const query = new URLSearchParams();
      if (params.q?.trim()) query.set("q", params.q.trim());
      if (params.filter) query.set("filter", params.filter);
      const search = query.toString();
      return request<{ companies: RecruiterCompanyChoice[] }>(`/recruiters/companies${search ? `?${search}` : ""}`);
    },
    /** Your format for a company, from a Hunter check (Paper R4). */
    setFormat: (companyId: string, domain: string, template: string) =>
      request<{ domain: string; template: string; rewritten: number }>(`/recruiters/companies/${encodeURIComponent(companyId)}/format`, {
        method: "PUT",
        body: JSON.stringify({ domain, template }),
      }),
    label: (id: string, labels: RecruiterLabels) =>
      request<RecruiterCandidate>(`/recruiters/candidates/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(labels) }),
  },
  ops: {
    refreshAll: (limit?: number) =>
      request<{ companiesPolled: number; newJobsFound: number; log: string[] }>(
        `/poll${limit ? `?limit=${limit}` : ""}`,
        { method: "POST" },
        120_000
      ),
  },
  plan: {
    /** Your plan, the trial, the prices and what's left of each allowance. */
    get: () => request<PlanState>("/plan"),
    /** After buying Pro, or to restore it: StoreKit's `Transaction.id` (bought
     * with the user id as `appAccountToken`). The server asks Apple and
     * answers with the plan; 409 when another account holds it. */
    apple: (transactionId: string) =>
      request<PlanState>("/plan/apple", { method: "POST", body: JSON.stringify({ transaction_id: transactionId }) }, 30_000),
  },
  support: {
    /** A Stripe page for this tip, to open in Safari. */
    checkout: (dollars: number, monthly: boolean) =>
      request<{ url: string }>("/support/checkout", {
        method: "POST",
        body: JSON.stringify({ dollars, monthly }),
      }),
  },
  interactions: {
    viewedJobs: () =>
      request<{ job_ids: string[] }>("/interactions/viewed-jobs"),
    markViewed: (jobId: string) =>
      request<void>(`/interactions/viewed-jobs/${jobId}`, { method: "POST" }),
    markUnviewed: (jobId: string) =>
      request<void>(`/interactions/viewed-jobs/${jobId}`, { method: "DELETE" }),
    report: (data: {
      company_id?: string;
      job_id?: string;
      report_type: string;
      notes?: string;
    }) =>
      request<{ id: string; status: string }>("/interactions/reports", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    reports: (status = "open") =>
      request<{ reports: ContentReport[] }>(`/interactions/reports?status=${encodeURIComponent(status)}`),
    updateReport: (id: string, data: { status: string; admin_response?: string }) =>
      request<{ ok: boolean }>(`/interactions/reports/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    jobReviews: (
      state: JobReview["state"] | "all" = "needs_review",
      limit = 100,
      offset = 0
    ) =>
      request<{
        reviews: JobReview[];
        meta: { total: number; count: number; has_more: boolean; next_offset: number };
      }>(
        `/interactions/job-reviews?state=${encodeURIComponent(state)}&limit=${limit}&offset=${offset}`
      ),
    updateJobReview: (
      jobId: string,
      data: { state: JobReview["state"]; admin_note?: string }
    ) =>
      request<{ ok: boolean; state: JobReview["state"] }>(
        `/interactions/job-reviews/${jobId}`,
        { method: "PATCH", body: JSON.stringify(data) }
      ),
    submitFeedback: (data: {
      submission_type: FeedbackSubmission["submission_type"];
      title: string;
      details?: string;
      careers_url?: string;
    }) =>
      request<{ feedback: FeedbackSubmission; duplicate: boolean }>("/interactions/feedback", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    feedback: (status = "active") =>
      request<{ feedback: FeedbackSubmission[] }>(
        `/interactions/feedback?status=${encodeURIComponent(status)}`
      ),
    updateFeedback: (
      id: string,
      data: { status: FeedbackSubmission["status"]; admin_response?: string }
    ) =>
      request<{ ok: boolean }>(`/interactions/feedback/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    event: (data: {
      event_name: string;
      entity_type?: string;
      entity_id?: string;
      properties?: Record<string, string | number | boolean>;
    }) =>
      request<void>("/interactions/events", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },
  metrics: {
    get: () => request<ProductMetrics>("/metrics"),
  },
  };
}

export type ApiClient = ReturnType<typeof createEndpoints>;

/** Creates an isolated client. Pass a service-binding fetch during SSR, or a
 * secure-storage token provider on native. */
export function createApiClient(config: ApiClientConfig = {}): ApiClient {
  return createEndpoints(createClientContext(config));
}

const defaultConfig: ApiClientConfig & { baseUrl: string } = { baseUrl: "/api/v2", client: "web" };

export function configureApiClient(config: ApiClientConfig): void {
  Object.assign(defaultConfig, config);
  defaultConfig.baseUrl = (config.baseUrl ?? defaultConfig.baseUrl).replace(/\/$/, "");
}

/** The browser/default API client. Per-request clients use `createApiClient`. */
export const api = createApiClient(defaultConfig);

export const apiFetch = (path: string, options?: RequestInit, allowTokenRecovery = true) =>
  api.fetchApi(path, options, allowTokenRecovery);
