// Every kind of notification Pinkslip sends or will send (Decisions:
// Notifications).
// Settings exist for every kind from the start; `live` marks the ones that
// send today, and only those are offered to the apps.

import { APPLY_ASK_CATEGORY } from "../shared/apply-asks";
import { companySlug } from "../shared/public-jobs";

export type NotificationKind =
  | "new_jobs"
  | "saved_job_closed"
  | "follow_up"
  | "application_moved"
  | "which_application"
  | "interview_reminder"
  | "assessment_due"
  | "offer_reply"
  | "no_word"
  | "replied"
  | "forwarding_stopped"
  | "event_reminder"
  | "daily_summary"
  | "apply_sent"
  | "apply_needs_you"
  | "apply_code"
  | "apply_ask"
  | "following";

interface KindSpec {
  /** The inventory's number. */
  n: string;
  /** Sends today. */
  live: boolean;
  /** On until the person turns it off. */
  defaultOn: boolean;
  /** Breaks through Focus and skips the daily cap (Decisions: Notifications #3). */
  timeSensitive: boolean;
}

export const NOTIFICATION_KINDS: Record<NotificationKind, KindSpec> = {
  // N1 as they post, N2 once a day. Off until the person turns alerts on, as before.
  new_jobs: { n: "N1, N2", live: true, defaultOn: false, timeSensitive: false },
  saved_job_closed: { n: "N9", live: true, defaultOn: true, timeSensitive: false },
  follow_up: { n: "N10", live: true, defaultOn: true, timeSensitive: false },
  // An interview or offer move is sent time-sensitive on its own.
  application_moved: { n: "N3", live: true, defaultOn: true, timeSensitive: false },
  which_application: { n: "N4", live: true, defaultOn: true, timeSensitive: false },
  // From the application's date (worker/reminders.ts). Interview and offer
  // reminders sit outside the cap (UNCAPPED_KINDS); only the one closest to
  // the moment breaks through Focus.
  interview_reminder: { n: "N5", live: true, defaultOn: true, timeSensitive: false },
  assessment_due: { n: "N6", live: true, defaultOn: true, timeSensitive: false },
  offer_reply: { n: "N7", live: true, defaultOn: true, timeSensitive: false },
  // Off for good (owner, 2026-10-22): with a hundred applications out, "no
  // word yet" is normal and nothing to act on, so it lowers what every push
  // is worth. Kept as a kind so older settings rows still read.
  no_word: { n: "N8", live: false, defaultOn: false, timeSensitive: false },
  // Email tracking sees the reply (worker/email/replies.ts).
  replied: { n: "N11", live: true, defaultOn: true, timeSensitive: true },
  // By email, not push (Decisions: Notifications #4; worker/email/forwarding.ts).
  forwarding_stopped: { n: "N18", live: true, defaultOn: true, timeSensitive: false },
  // Remind me on an event: the day before (worker/events.ts).
  event_reminder: { n: "N19", live: true, defaultOn: true, timeSensitive: false },
  // News at a company the person follows: an event added, a recruiter listed
  // (worker/following.ts). Listed only while FOLLOWING is open to them.
  following: { n: "N20", live: true, defaultOn: true, timeSensitive: false },
  // Exists but off by default (Decisions: Notifications #1).
  daily_summary: { n: "N16", live: false, defaultOn: false, timeSensitive: false },
  // Auto-apply's sends (worker/apply/sends.ts): sent for you, one question to
  // finish (or a captcha to finish on the phone), and the code Greenhouse
  // emailed, which can't wait.
  apply_sent: { n: "N14", live: true, defaultOn: true, timeSensitive: false },
  apply_needs_you: { n: "N13", live: true, defaultOn: true, timeSensitive: false },
  apply_code: { n: "N13", live: true, defaultOn: true, timeSensitive: true },
  // A strong match as it posts, "Apply for you?" with Apply and Not this one
  // (worker/apply/asks.ts; owner, 2026-10-29). It takes the place of that
  // job's new-job alert, and replaces the morning list N12 once was.
  apply_ask: { n: "N12", live: true, defaultOn: true, timeSensitive: false },
};

/** Kinds whose push carries buttons: the app registers each category's
 * actions (shared/apply-asks.ts). */
export const NOTIFICATION_CATEGORIES: Partial<Record<NotificationKind, string>> = {
  apply_ask: APPLY_ASK_CATEGORY,
};

export function isNotificationKind(value: unknown): value is NotificationKind {
  return typeof value === "string" && Object.hasOwn(NOTIFICATION_KINDS, value);
}

export const LIVE_KINDS = (Object.keys(NOTIFICATION_KINDS) as NotificationKind[])
  .filter((kind) => NOTIFICATION_KINDS[kind].live);

/** Passive pushes a person gets in any 24 hours (Decisions: Notifications #3). */
export const PASSIVE_PER_DAY = 3;
export const PASSIVE_WINDOW_MS = 24 * 60 * 60 * 1000;
/**
 * Least time between two passive pushes, so the three fall across the day
 * instead of in the first hour of new jobs (owner, 2026-10-17).
 */
export const PASSIVE_SPACING_MS = 4 * 60 * 60 * 1000;

/**
 * New-job alerts are the person's own choice of how often (as they post, or
 * once a day), so they neither wait for the cap nor count toward it; the cap
 * keeps everything else from piling on (owner, 2026-10-17).
 */
export const UNCAPPED_KINDS: readonly NotificationKind[] = [
  "new_jobs", "interview_reminder", "offer_reply", "replied", "forwarding_stopped", "event_reminder",
  // The person sent these themselves, so each says how it went.
  "apply_sent", "apply_needs_you", "apply_code",
  // Stands in for that job's new-job alert, which is uncapped too.
  "apply_ask",
];

/**
 * Passive kinds with a moment attached go out when they come due, without
 * the 4-hour spacing, and still count toward the three (owner, 2026-10-18).
 */
export const UNSPACED_KINDS: readonly NotificationKind[] = ["follow_up", "assessment_due"];

/** New jobs once a day, until the person picks a time. */
export const DEFAULT_DAILY_TIME = "08:00";

/**
 * Where each push opens. The iPhone app maps these paths to its own screens
 * (apps/native/src/platform/links.ts); the web opens them as they are.
 */
export const notificationLinks = {
  job: (jobId: string) => `/jobs/${encodeURIComponent(jobId)}`,
  feed: () => "/",
  saved: () => "/library/saved",
  applied: () => "/library/applied",
  today: () => "/today",
  alerts: () => "/you/alerts",
  followUp: (jobId: string | null, threadId: string) =>
    jobId ? `/jobs/${encodeURIComponent(jobId)}?outreach=${encodeURIComponent(threadId)}` : "/library/applied",
  /** The application's page (its stub and timeline). */
  application: (applicationId: string) => `/applications/${encodeURIComponent(applicationId)}`,
  /** An event's page (Remind me, Sign up). */
  event: (eventId: string) => `/events/${encodeURIComponent(eventId)}`,
  /** A company's page: the website's /companies/$slug takes the name's slug;
   * the iPhone reads the id query. */
  company: (name: string, companyId: string) => `/companies/${companySlug(name)}?id=${encodeURIComponent(companyId)}`,
  /** A send, for now its job's page; the app's send screen comes later. */
  applySend: (jobId: string) => `/jobs/${encodeURIComponent(jobId)}`,
  /** Several stopped sends: Today, with their one sheet open. */
  waitingSends: () => "/today?answer=sends",
};

export interface LoggedNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  url: string;
  entity_id: string | null;
}

/** "Stripe, Ramp and Datadog" or "Stripe, Ramp, Datadog and 2 more". */
export function listNames(names: string[], max = 3): string {
  const unique = [...new Set(names)];
  if (unique.length <= 1) return unique[0] ?? "";
  if (unique.length <= max) return `${unique.slice(0, -1).join(", ")} and ${unique.at(-1)}`;
  return `${unique.slice(0, max).join(", ")} and ${unique.length - max} more`;
}

/**
 * Notifications of one kind that come due together go out as one push when
 * the kind knows how to group them; the rest go one by one.
 */
const GROUPS: Partial<Record<NotificationKind, (rows: LoggedNotification[]) => { title: string; body: string; url: string }>> = {
  // Each row's title is the company (see savedJobClosedNotification).
  saved_job_closed: (rows) => ({
    title: `${rows.length} saved jobs closed`,
    body: listNames(rows.map((row) => row.title)),
    url: notificationLinks.saved(),
  }),
  // Each row's title is the company; the evening summary of Apply for me's
  // sends (apply/sent-push.ts) is these together.
  apply_sent: (rows) => ({
    title: `Applied to ${rows.length} jobs`,
    body: listNames(rows.map((row) => row.title)),
    url: notificationLinks.applied(),
  }),
};

export function groupedNotification(kind: NotificationKind, rows: LoggedNotification[]) {
  if (rows.length === 1) return { title: rows[0]!.title, body: rows[0]!.body, url: rows[0]!.url };
  return GROUPS[kind]?.(rows) ?? null;
}

export function groupable(kind: NotificationKind): boolean {
  return Boolean(GROUPS[kind]);
}

/** N9: the company says it, the role says which. */
export function savedJobClosedNotification(job: { jobId: string; company: string; title: string }) {
  return {
    title: job.company,
    body: `${job.title} has closed`,
    url: notificationLinks.job(job.jobId),
  };
}

/** N10: a follow-up the person sends from their own mail came due. */
export function followUpNotification(row: {
  thread_id: string;
  step: 1 | 2;
  job_id: string | null;
  company_name: string;
  contact_name: string;
}) {
  const who = row.contact_name.trim().split(/\s+/)[0] || "the recruiter";
  return {
    title: `Follow up with ${row.company_name}`,
    body: row.step === 1
      ? `Your follow-up to ${who} is ready to send.`
      : `Your last follow-up to ${who} is ready to send.`,
    url: notificationLinks.followUp(row.job_id, row.thread_id),
  };
}

/** What an email's step says as news (the app's What changed says the same). */
export const STAGE_NEWS = {
  applied: "Application received",
  assessment: "Assessment sent",
  interview: "Interview invite",
  offer: "Offer",
  rejected: "Not moving forward",
} as const;

/** N3: an email moved an application. Interview and offer break through Focus. */
export function applicationMovedNotification(application: { id: string; company_name: string; title: string }, stage: keyof typeof STAGE_NEWS) {
  return {
    title: application.company_name,
    body: `${STAGE_NEWS[stage]} · ${application.title}`,
    url: notificationLinks.application(application.id),
    timeSensitive: stage === "interview" || stage === "offer",
  };
}

/** N4: an email matched more than one application. Today asks which. */
export function whichApplicationNotification(email: { company_name: string | null; sender_name: string }) {
  return {
    title: email.company_name || email.sender_name || "A job email",
    body: "Which application is this?",
    url: notificationLinks.today(),
  };
}


/** N11: the person in an outreach thread wrote back. */
export function repliedNotification(thread: { id: string; job_id: string | null; company_name: string; contact_name: string; job_title: string | null }) {
  const who = thread.contact_name.trim().split(/\s+/)[0] || "The recruiter";
  return {
    title: `${who} replied`,
    body: [thread.company_name, thread.job_title].filter(Boolean).join(" · "),
    url: notificationLinks.followUp(thread.job_id, thread.id),
  };
}

/** N12: a strong match as it posts. The company says it, the role says
 * what, and the second line how to choose (owner, 2026-10-29, Paper "Apply
 * for you? push · Oct 29"): pressing and holding shows Apply and Not this one. */
export function applyAskNotification(job: { company: string; title: string; jobId: string }) {
  return { title: job.company, body: [job.title, "Hold to apply"].filter(Boolean).join("\n"), url: notificationLinks.job(job.jobId) };
}

/** N13 and N14: how a send went. A dry run says nothing. */
/** A send's one push, with AUTO_APPLY_ONE_PUSH on (apply/sent-push.ts):
 * confirmed by the company's email, or sent with nothing to confirm it. */
export function applySentNotification(send: { company: string; title: string; jobId: string }, confirmed: boolean) {
  const words = confirmed ? "Applied, confirmed by email" : `Sent to ${send.company}`;
  return {
    kind: "apply_sent" as const,
    title: send.company,
    body: [words, send.title].filter(Boolean).join(" · "),
    url: notificationLinks.applySend(send.jobId),
  };
}

export function applySendNotification(send: { status: string; company: string; title: string; jobId: string; needs: number }) {
  const what = (text: string) => [text, send.title].filter(Boolean).join(" · ");
  const url = notificationLinks.applySend(send.jobId);
  switch (send.status) {
    case "submitted":
      return { kind: "apply_sent" as const, title: send.company, body: what("Sent for you"), url };
    case "unconfirmed":
      return { kind: "apply_sent" as const, title: send.company, body: what("Sent, but no confirmation yet. Check your email"), url };
    case "needs_you":
      return {
        kind: "apply_needs_you" as const,
        title: send.company,
        body: what(send.needs === 0 ? "Got stuck. Over to you" : send.needs === 1 ? "One question to finish" : `${send.needs} questions to finish`),
        url,
      };
    case "blocked":
      return { kind: "apply_needs_you" as const, title: send.company, body: what("Hit a captcha. Over to you"), url };
    case "code_needed":
      return { kind: "apply_code" as const, title: send.company, body: "Enter the code Greenhouse emailed you", url };
    default:
      return null;
  }
}

