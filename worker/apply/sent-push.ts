import { trackJob } from "../applications";
import { DEFAULT_TIME_ZONE, localParts, validTimeZone, zonedTime } from "../local-time";
import { applySentNotification } from "../notification-kinds";
import { companyEvidence, detectStage, domainOf, isHiringService, type EmailContent } from "../email/rules";
import type { Env } from "../types";

/**
 * One push for a send, ever (owner, 2026-12-06, the Apply for me polish
 * round, "Pushes"). A send the site didn't confirm used to push at once,
 * "Sent, but no confirmation yet", and the confirmation email that came
 * minutes later changed nothing the person heard. With AUTO_APPLY_ONE_PUSH
 * on, an unconfirmed send with email forwarding holds its push up to ten
 * minutes: the confirmation email in that time turns it into "Applied,
 * confirmed by email" and the send into a sent one; otherwise it goes as
 * "Sent to {company}". Without forwarding nothing can confirm it, so
 * "Sent to {company}" goes at once. Both are the one notification row a send
 * has (`apply:{id}:unconfirmed`), so there's never a second.
 */
export const SENT_HOLD_MS = 10 * 60_000;

export const onePushOn = (env: Pick<Env, "AUTO_APPLY_ONE_PUSH">) => env.AUTO_APPLY_ONE_PUSH?.trim().toLowerCase() === "on";

/**
 * Sends Apply for me makes on its own, unasked, are told once a day at 6pm
 * where the person is, all in one push ("Applied to 3 jobs"; owner,
 * 2026-12-07). Stops that need the person still push as they come
 * (waiting.ts). Sends the person started are told as they finish.
 */
export const SUMMARY_HOUR = 18;

export const summaryOn = (env: Pick<Env, "AUTO_APPLY_SENT_SUMMARY">) => env.AUTO_APPLY_SENT_SUMMARY?.trim().toLowerCase() === "on";

/** The next 6pm where the person is: today's, or tomorrow's once it has passed. */
export function summaryTime(now: Date, timeZone: string): Date {
  const local = localParts(now, timeZone);
  const day = local.hour < SUMMARY_HOUR ? local.day : local.day + 1;
  const date = new Date(Date.UTC(local.year, local.month - 1, day));
  return zonedTime(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), SUMMARY_HOUR, timeZone);
}

/** When a sent send's push goes: the evening summary for one Apply for me
 * sent unasked, otherwise null. */
export async function summaryAt(db: D1Database, send: { id: string; user_id: string }, now: Date): Promise<Date | null> {
  const row = await db.prepare(
    `SELECT u.time_zone FROM apply_asks a JOIN users u ON u.id = a.user_id
     WHERE a.send_id = ? AND a.user_id = ? AND a.status = 'sent'`
  ).bind(send.id, send.user_id).first<{ time_zone: string | null }>();
  return row ? summaryTime(now, validTimeZone(row.time_zone, DEFAULT_TIME_ZONE)) : null;
}

export async function forwardingOn(db: D1Database, userId: string): Promise<boolean> {
  const row = await db.prepare("SELECT forwarding_confirmed_at FROM email_inboxes WHERE user_id = ?")
    .bind(userId).first<{ forwarding_confirmed_at: string | null }>();
  return Boolean(row?.forwarding_confirmed_at);
}

interface HeldSend {
  notification_id: string;
  send_id: string;
  job_id: string;
  title: string;
  company_id: string;
  name: string;
  website: string | null;
  ats_slug: string;
  /** Waits for the evening summary, so the email only changes its words. */
  summed: number;
}

/**
 * A forwarded email that confirms an application at a company whose send is
 * holding its push: the push says it was confirmed and goes on the next
 * tick, and the send counts as sent, so Tracker has it as applied. Returns
 * the send it confirmed.
 */
export async function confirmHeldSend(db: D1Database, userId: string, email: EmailContent, now = new Date()): Promise<string | null> {
  if (detectStage(email) !== "applied") return null;
  const held = (await db.prepare(
    `SELECT n.id AS notification_id, s.id AS send_id, s.job_id, j.title, c.id AS company_id, c.name, c.website, c.ats_slug,
            EXISTS (SELECT 1 FROM apply_asks a WHERE a.send_id = s.id AND a.status = 'sent') AS summed
     FROM notification_log n
     JOIN apply_sends s ON s.id = n.entity_id
     JOIN jobs j ON j.id = s.job_id
     JOIN companies c ON c.id = j.company_id
     WHERE n.user_id = ? AND n.entity_type = 'apply_send' AND n.status = 'scheduled'
       AND n.dedupe_key = 'apply:' || s.id || ':unconfirmed' AND s.status = 'unconfirmed'
     ORDER BY s.finished_at DESC`
  ).bind(userId).all<HeldSend>()).results ?? [];
  const minimum = isHiringService(domainOf(email.from.address)) ? 1 : 3;
  const send = held.find((row) => companyEvidence({ id: row.company_id, name: row.name, website: row.website ?? "", ats_slug: row.ats_slug }, email) >= minimum);
  if (!send) return null;
  const push = applySentNotification({ company: send.name, title: send.title, jobId: send.job_id }, true);
  const stamp = now.toISOString();
  const moved = await db.prepare("UPDATE notification_log SET body = ?, scheduled_for = CASE WHEN ? THEN scheduled_for ELSE ? END WHERE id = ? AND status = 'scheduled'")
    .bind(push.body, send.summed ? 1 : 0, stamp, send.notification_id).run();
  if (!moved.meta.changes) return null;
  await db.prepare("UPDATE apply_sends SET status = 'submitted', detail = ?, updated_at = ? WHERE id = ? AND status = 'unconfirmed'")
    .bind("Confirmed by email.", stamp, send.send_id).run();
  await trackJob(db, userId, send.job_id, "applied", "auto_apply");
  return send.send_id;
}
