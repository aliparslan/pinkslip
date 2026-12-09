// Following (owner, 2026-10-16; narrows only): a person follows companies and
// hears about news there: an event added, a recruiter listed (N20). The sweep
// runs on the every-minute tick behind the FOLLOWING flag.

import { notifyActivity, recordActivity } from "./activity";
import { notificationLinks } from "./notification-kinds";
import type { Env } from "./types";

const DAY_MS = 86_400_000;
/** News older than this is old news. */
const NEWS_DAYS = 3;
/** Rows read per query, so a busy day can't make the tick slow. */
const SWEEP_LIMIT = 2000;
// Both queries start from company_follows and look each followed company up
// by its index (CROSS JOIN fixes that order); left to itself SQLite scanned
// every contact.

/**
 * SQL that is true for the users `alias` names when the flag is open for
 * them: everyone while "on", admins and the people granted it while
 * "admin", nobody otherwise.
 */
export function flagOpenSql(mode: string | undefined, flag: string, alias: string): string {
  const value = mode?.trim().toLowerCase();
  if (value === "on") return "1 = 1";
  if (value !== "admin") return "1 = 0";
  return `(${alias}.role = 'admin' OR EXISTS (SELECT 1 FROM feature_grants g WHERE g.user_id = ${alias}.id AND g.flag = '${flag}'))`;
}

interface EventNews {
  user_id: string;
  id: string;
  title: string;
  company_name: string;
}

interface RecruiterNews {
  user_id: string;
  company_id: string;
  company_name: string;
  contact_id: string;
  name: string;
}

/**
 * N20. For each person Following is open to: an event added at a company
 * they follow after they followed it, and a recruiter listed there after
 * they followed it (when recruiter email is open to them too). Each goes
 * into the Activity stream once, by its key, and its push starts there.
 * Returns how many pushes it queued.
 */
export async function queueFollowingNews(env: Env, now = new Date()): Promise<number> {
  const open = flagOpenSql(env.FOLLOWING, "FOLLOWING", "u");
  if (open === "1 = 0") return 0;
  const since = new Date(now.getTime() - NEWS_DAYS * DAY_MS).toISOString();
  const at = now.toISOString();
  let queued = 0;

  const events = await env.DB.prepare(
    `SELECT cf.user_id, e.id, e.title, c.name AS company_name
     FROM company_follows cf
     JOIN users u ON u.id = cf.user_id
     CROSS JOIN company_events e ON e.company_id = cf.company_id
     JOIN companies c ON c.id = e.company_id
     WHERE e.starts_at > ?
       AND e.created_at > ?
       AND e.created_at > cf.created_at
       AND ${open}
     ORDER BY e.created_at DESC
     LIMIT ${SWEEP_LIMIT}`
  ).bind(at, since).all<EventNews>();
  for (const row of events.results ?? []) {
    const dedupeKey = `following_event:${row.id}`;
    const activity = await recordActivity(env.DB, {
      userId: row.user_id,
      kind: "reminder_due",
      source: "system",
      detail: {
        type: "following_event",
        notification_kind: "following",
        title: `${row.company_name} added an event`,
        body: row.title,
        url: notificationLinks.event(row.id),
        time_sensitive: false,
        dedupe_key: dedupeKey,
        entity_type: "company_event",
        entity_id: row.id,
      },
      occurredAt: now,
      dedupeKey,
    }, now);
    if (activity && await notifyActivity(env.DB, activity, now)) queued += 1;
  }

  const outreach = flagOpenSql(env.OUTREACH, "OUTREACH", "u");
  if (outreach === "1 = 0") return queued;
  // Newest first, so one push per person and company is built from the newest contact.
  const contacts = await env.DB.prepare(
    `SELECT cf.user_id, cf.company_id, c.name AS company_name, k.id AS contact_id, k.name
     FROM company_follows cf
     JOIN users u ON u.id = cf.user_id
     CROSS JOIN company_contacts k ON k.company_id = cf.company_id
     JOIN companies c ON c.id = cf.company_id
     WHERE k.status = 'listed'
       AND k.source NOT IN ('test', 'pinkslip-test')
       AND k.created_at > ?
       AND k.created_at > cf.created_at
       AND ${open}
       AND ${outreach}
     ORDER BY k.created_at DESC
     LIMIT ${SWEEP_LIMIT}`
  ).bind(since).all<RecruiterNews>();
  const byCompany = new Map<string, RecruiterNews[]>();
  for (const row of contacts.results ?? []) {
    const key = `${row.user_id}\u0000${row.company_id}`;
    byCompany.set(key, [...(byCompany.get(key) ?? []), row]);
  }
  for (const rows of byCompany.values()) {
    const newest = rows[0]!;
    const dedupeKey = `following_recruiter:${newest.company_id}:${newest.contact_id}`;
    const body = rows.length > 1
      ? `${rows.length} recruiters are on ${newest.company_name}'s page.`
      : `${newest.name || "A recruiter"} is on ${newest.company_name}'s page.`;
    const activity = await recordActivity(env.DB, {
      userId: newest.user_id,
      kind: "reminder_due",
      source: "system",
      detail: {
        type: "following_recruiter",
        notification_kind: "following",
        title: `A recruiter at ${newest.company_name}`,
        body,
        url: notificationLinks.company(newest.company_name, newest.company_id),
        time_sensitive: false,
        dedupe_key: dedupeKey,
        entity_type: "company",
        entity_id: newest.company_id,
      },
      occurredAt: now,
      dedupeKey,
    }, now);
    if (activity && await notifyActivity(env.DB, activity, now)) queued += 1;
  }
  return queued;
}
