/**
 * Workday's "verify your email" link, for hands-free account setup. A person
 * whose mail forwards to their Pinkslip inbox has the link caught here, kept
 * for half an hour in RESUME_BUCKET (deleted with the account), and handed
 * once to their phone, which opens it on the same Workday site.
 */

const KEEP_MS = 30 * 60 * 1000;
const WORKDAY_SENDER = /@([a-z0-9-]+\.)*(myworkday|workday)\.com$/i;
const WORKDAY_SITE = /^https:\/\/([a-z0-9-]+\.)+myworkdayjobs\.com\//i;
const VERIFY_WORDS = /verif|activat|confirm/i;

/** Mail from Workday itself, for whichever employer. */
export const isWorkdaySender = (address: string) => WORKDAY_SENDER.test(address.trim());

export const workdayVerifyKey = (userId: string) => `apply/${userId}/workday-verify.json`;

/** The link in Workday's verification email, or null for any other mail. */
export function workdayVerifyLink(fromAddress: string, subject: string, text: string, links: string[]): string | null {
  if (!isWorkdaySender(fromAddress)) return null;
  if (!VERIFY_WORDS.test(`${subject}\n${text.slice(0, 4000)}`)) return null;
  return links.find((link) => WORKDAY_SITE.test(link) && VERIFY_WORDS.test(link.replace(WORKDAY_SITE, ""))) ?? null;
}

export async function saveWorkdayVerifyLink(bucket: R2Bucket, userId: string, link: string, now = new Date()) {
  await bucket.put(workdayVerifyKey(userId), JSON.stringify({ link, at: now.toISOString() }), {
    httpMetadata: { contentType: "application/json" },
  });
}

/** The waiting link for this Workday site, once: it is deleted as it's read. */
export async function takeWorkdayVerifyLink(bucket: R2Bucket, userId: string, host: string, now = new Date()): Promise<string | null> {
  const object = await bucket.get(workdayVerifyKey(userId));
  if (!object) return null;
  const kept = await object.json<{ link?: unknown; at?: unknown }>().catch(() => null);
  const link = typeof kept?.link === "string" ? kept.link : "";
  const at = typeof kept?.at === "string" ? Date.parse(kept.at) : Number.NaN;
  if (!link || !(now.getTime() - at < KEEP_MS)) {
    await bucket.delete(workdayVerifyKey(userId));
    return null;
  }
  const linkHost = link.match(/^https:\/\/([^/?#]+)/i)?.[1]?.toLowerCase();
  if (linkHost !== host.trim().toLowerCase()) return null;
  await bucket.delete(workdayVerifyKey(userId));
  return link;
}
