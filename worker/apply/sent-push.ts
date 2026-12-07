import { trackJob } from "../applications";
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
    `SELECT n.id AS notification_id, s.id AS send_id, s.job_id, j.title, c.id AS company_id, c.name, c.website, c.ats_slug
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
  const moved = await db.prepare("UPDATE notification_log SET body = ?, scheduled_for = ? WHERE id = ? AND status = 'scheduled'")
    .bind(push.body, stamp, send.notification_id).run();
  if (!moved.meta.changes) return null;
  await db.prepare("UPDATE apply_sends SET status = 'submitted', detail = ?, updated_at = ? WHERE id = ? AND status = 'unconfirmed'")
    .bind("Confirmed by email.", stamp, send.send_id).run();
  await trackJob(db, userId, send.job_id, "applied", "auto_apply");
  return send.send_id;
}
