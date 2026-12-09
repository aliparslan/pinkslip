export interface Env {
  DB: D1Database;
  AI?: Ai;
  RESUME_BUCKET?: R2Bucket;
  /** Hand-picked company logos, keyed logos/<domain>.png. */
  LOGO_BUCKET?: R2Bucket;
  /** Optional internal Service Binding; intentionally absent until approved. */
  RESUME_COMPILER?: Fetcher;
  EMAIL?: {
    send(message: {
      to: string;
      from: { email: string; name?: string };
      subject: string;
      html?: string;
      text?: string;
      replyTo?: string | { email: string; name?: string };
      headers?: Record<string, string>;
    }): Promise<EmailSendResult>;
  };
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  ACCESS_CODE?: string;
  APPLE_APP_ID?: string;
  APPLE_TEAM_ID?: string;
  // Sign in with Apple server exchange/revocation. Both key values are secrets;
  // APPLE_TOKEN_ENCRYPTION_KEY is 32 random bytes encoded as base64url.
  APPLE_SIGN_IN_CLIENT_ID?: string;
  /** Services ID grouped with the native App ID; enables browser sign-in. */
  APPLE_WEB_CLIENT_ID?: string;
  APPLE_SIGN_IN_KEY_ID?: string;
  /** Google sign-in's OAuth client (worker/google.ts); unset turns it off. */
  GOOGLE_CLIENT_ID?: string;
  /** Secret. */
  GOOGLE_CLIENT_SECRET?: string;
  APPLE_SIGN_IN_PRIVATE_KEY?: string;
  APPLE_TOKEN_ENCRYPTION_KEY?: string;
  EMAIL_FROM_ADDRESS?: string;
  EMAIL_FROM_NAME?: string;
  WORKERS_AI_MODEL?: string;
  /** Explicit opt-in: no classification telemetry/model work by default. */
  JOB_CLASSIFICATION_AUDIT?: string;
  JOB_CLASSIFICATION_SHADOW?: string;
  /** Lower the hard ceiling of 100 provider calls per UTC day; 0 pauses calls. */
  JEV_DAILY_CALL_LIMIT?: string;
  /** "true" lets a confident Jev yes admit a posting whose location no filter can read. */
  JEV_LOCATION_RULINGS?: string;
  /** Calendar-month cap on paid model calls, in USD. Defaults to 10. */
  AI_MONTHLY_BUDGET_USD?: string;
  // APNs (native iOS push). Set APNS_KEY_ID/TEAM_ID/BUNDLE_ID as vars and
  // APNS_PRIVATE_KEY (the .p8 PEM contents) as a secret. APNS_SANDBOX="true"
  // targets the APNs sandbox host for Xcode debug / direct-install builds.
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  APNS_BUNDLE_ID?: string;
  APNS_PRIVATE_KEY?: string;
  APNS_SANDBOX?: string;
  /**
   * Comma-separated poll tiers ("2", "1,2") handled by the per-source queue
   * consumer instead of the 15-minute cron cycle. Empty keeps everything on cron.
   */
  QUEUE_POLLING_TIERS?: string;
  /** Recruiter outreach: "on" for every signed-in user, "admin" for admins, unset for nobody. */
  OUTREACH?: string;
  /** Stands in as every company's recruiter until real discovery exists. */
  OUTREACH_TEST_RECIPIENT?: string;
  /** Testing only: "2,5" makes follow-ups come due 2 and 5 minutes after the email before. */
  OUTREACH_FOLLOW_UP_MINUTES?: string;
  /** Serper (Google results) for recruiter sourcing; admin runs only. */
  SERPER_API_KEY?: string;
  /** Secret. A Google service account's JSON key, an Owner of the Search
   * Console property, for the Indexing API (worker/search-indexing.ts); unset
   * turns job-page notices off. */
  GOOGLE_INDEXING_KEY?: string;
  /** A GitHub token (public read only) for the address-format cross-check:
   * 5,000 requests an hour instead of 60. Optional. */
  GITHUB_TOKEN?: string;
  /** Companies searched for recruiters a day by the notifications cron
   * (worker/outreach/sourcing/auto.ts); unset or "0" is off. */
  RECRUITER_SOURCING_PER_DAY?: string;
  /** Support Pinkslip (tips): "on", "admin", or unset, like OUTREACH. */
  SUPPORT?: string;
  /** The tips' Stripe Payment Links, `once_5 = "https://buy.stripe.com/…"`
   * and so on (shared/support.ts). Public links, so a var, not a secret. */
  SUPPORT_LINKS?: string | Record<string, string>;
  /** A Stripe restricted key (Checkout Sessions write, Prices write,
   * Products read) for tips of any amount. A secret. */
  STRIPE_SECRET_KEY?: string;
  /** The "Support Pinkslip" product (`prod_…`) every tip is a price of. */
  SUPPORT_STRIPE_PRODUCT?: string;
  /** App Store Connect's In-App Purchase key, for checking Pro purchases
   * with Apple (worker/apple-store.ts): its id and issuer as vars, the .p8
   * contents as a secret. */
  APPLE_IAP_KEY_ID?: string;
  APPLE_IAP_ISSUER_ID?: string;
  APPLE_IAP_PRIVATE_KEY?: string;
  /** Application prep and autofill: "on", "admin", or unset, like OUTREACH. */
  AUTO_APPLY?: string;
  /** Lets autofill press Submit itself: "on", "admin", or unset. */
  AUTO_APPLY_SUBMIT?: string;
  /** Server sends: Pinkslip's own browser applies (worker/apply/sends.ts).
   * "on", "admin", or unset. */
  AUTO_APPLY_SEND?: string;
  /** Written answers drafted from the resume and the job: "on", "admin", or unset. */
  WRITTEN_ANSWERS?: string;
  /** Following companies and what it narrows: "on", "admin", or unset. */
  FOLLOWING?: string;
  /** "hold" stops a send whose form shows something other than what Pinkslip
   * put in it, after one more fill. Anything else only records it. */
  AUTO_APPLY_READBACK?: string;
  /** "on": a send gets one push, ever; an unconfirmed one holds it for the
   * confirmation email (apply/sent-push.ts). Off by default. */
  AUTO_APPLY_ONE_PUSH?: string;
  /** "on": Apply for me's unasked sends are told in one push at 6pm
   * (apply/sent-push.ts). Off by default. */
  AUTO_APPLY_SENT_SUMMARY?: string;
  /** "on": Jev may answer a send's required choice questions (worker/apply/jev-answers.ts). */
  AUTO_APPLY_JEV_REQUIRED?: string;
  /** Claude answering application forms (an admin's Kit switch). */
  ANTHROPIC_API_KEY?: string;
  /** The same through OpenRouter, while there's no Anthropic key. */
  OPENROUTER_API_KEY?: string;
  /** Cloudflare's headless browser (Browser Run), for server sends. */
  BROWSER?: Fetcher;
  /** The send Workflow (worker/apply/send-workflow.ts). */
  APPLY_SEND?: Workflow<{ send_id?: string; email?: string; job?: string; dry_run?: boolean }>;
  SOURCE_POLL_PRIORITY_QUEUE?: Queue<SourcePollMessage>;
  SOURCE_POLL_QUEUE?: Queue<SourcePollMessage>;
  NOTIFY_QUEUE?: Queue<NotifyMessage>;
}

export interface Variables {
  userId: string;
  sessionId: string | null;
  sessionState: "anonymous" | "guest" | "authenticated";
  authTransport: "anonymous" | "cookie" | "native" | "api_token";
}

export interface UserRow {
  id: string;
  name: string;
  role: "user" | "admin";
  created_at: string;
}

export type { CompanySourceType } from "../shared/company-sources";
import type { SourcePollMessage } from "./source-polling";
import type { NotifyMessage } from "./notification-queue";
import type { CompanySourceType } from "../shared/company-sources";

export interface CompanyRow {
  id: string;
  name: string;
  ats_type: "greenhouse" | "lever" | "ashby" | "custom";
  source_type: CompanySourceType | null;
  ats_slug: string;
  website: string;
  enabled: number;
  added_at: string;
  last_poll_status: string | null;
  last_poll_error: string | null;
  last_polled_at: string | null;
  /** Consecutive failed polls; reset to 0 on any success. */
  poll_failure_count: number;
  /**
   * Set once the failure streak crosses QUARANTINE_AFTER_FAILURES. Quarantined
   * sources are retried on a 24h backoff instead of every 15 minutes, and are
   * surfaced to admins as needing attention. Cleared on the next success.
   */
  quarantined_at: string | null;
  /** 1 = competitive set (15-minute cadence), 2 = long tail (hourly). */
  poll_tier?: number | null;
  /** Set while a queued poll for this source is in flight. */
  poll_claimed_at?: string | null;
  /**
   * When the board first answered empty while Pinkslip still had open jobs for
   * it. Cleared by any non-empty snapshot; see EMPTY_SNAPSHOT_SETTLE_MS.
   */
  empty_snapshot_since?: string | null;
}

export interface JobRow {
  id: string;
  company_id: string;
  external_id: string;
  title: string;
  url: string;
  location: string;
  department: string | null;
  posted_at: string | null;
  first_seen_at: string;
  evergreen: number;
  match_fact?: string;
  source_type?: CompanySourceType | null;
  dismissed: number;
  description: string | null;
  salary: string | null;
  closed_at: string | null;
}

export interface PreferenceRow {
  user_id?: string | null;
  key: string;
  value: string;
  updated_at?: string | null;
}

export interface TailoringRow {
  id: string;
  user_id: string;
  job_id: string;
  status: "planned" | "generated" | "failed";
  job_snapshot_json: string;
  profile_snapshot_json: string | null;
  profile_hash: string | null;
  evidence_json: string;
  requirements_json: string;
  plan_json: string;
  resume_draft_json: string | null;
  validation_json: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  model: string;
  template_version: string;
  compiler_version: string;
  usage_id: string | null;
  initial_resume_json: string | null;
  created_at: string;
  updated_at: string;
}

export interface FetchRunRow {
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

export interface PushSubscriptionRow {
  id: string;
  user_id: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
  // "web" for Web Push (p256dh/auth populated) or "ios" for APNs (endpoint holds
  // the device token; p256dh/auth are empty).
  platform: string;
  /** Stable per-install identity used to replace a rotated APNs token. */
  installation_id?: string | null;
}

export interface ProfileRow {
  user_id?: string | null;
  id?: number;
  data: string;
  created_at: string;
  updated_at: string;
}

export interface AuthSessionRow {
  id: string;
  user_id: string;
  state: "guest" | "authenticated";
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  last_seen_at: string | null;
}

export interface AuthIdentityRow {
  id: string;
  user_id: string;
  provider: "apple" | "email" | "google";
  provider_subject: string;
  email: string | null;
  email_verified: number;
  created_at: string;
  last_used_at: string | null;
}

export type {
  DegreeType,
  OptionalSection,
  OptionalSectionKind,
  ResumeProfile,
} from "../shared/resume-profile";
