import { cleanPersonName, deriveTemplates, isRoleAddress } from "../outreach/sourcing/email-pattern";
import { websiteDomain } from "../outreach/sourcing/mail-domain";

/*
 * What forwarded job mail proves about recruiters (owner, 2026-12-07),
 * collected now and used later:
 * - a person at the company's own mail domain writing about a step (an
 *   interview, mostly) is a real recruiter at a real address, and their
 *   address shows the company's format;
 * - mail from a listed recruiter's address means the address works.
 * Only the name and address are kept, never the email. Nobody here reaches
 * users until the owner decides how to use it.
 */

/** Marks a listed address as proven: it wrote to a Pinkslip user. The first
 * proof is kept. */
export async function confirmContactAddress(db: D1Database, address: string, by: "reply" | "mail", now = new Date()): Promise<void> {
  await db.prepare(
    `UPDATE company_contacts SET confirmed_at = COALESCE(confirmed_at, ?), confirmed_by = COALESCE(confirmed_by, ?)
     WHERE lower(email) = ?`
  ).bind(now.toISOString(), by, address.trim().toLowerCase()).run();
}

/** The company's own mail domains: the format you set, sourcing's, its website. */
async function companyDomains(db: D1Database, companyId: string): Promise<string[]> {
  const row = await db.prepare(
    `SELECT c.website, rs.mail_domain, f.domain AS owner_domain
     FROM companies c
     LEFT JOIN recruiter_sourcing rs ON rs.company_id = c.id
     LEFT JOIN company_mail_formats f ON f.company_id = c.id
     WHERE c.id = ?`
  ).bind(companyId).first<{ website: string | null; mail_domain: string | null; owner_domain: string | null }>();
  if (!row) return [];
  return [...new Set([row.owner_domain, row.mail_domain, row.website ? websiteDomain(row.website) : null]
    .filter((domain): domain is string => Boolean(domain)).map((domain) => domain.toLowerCase()))];
}

/**
 * After an email was read as a step at a company: keeps its sender when they
 * write from the company's own domain as a person (not careers@ or a
 * no-reply), with the format their name and address agree on. Returns
 * whether it kept one.
 */
export async function recordRecruiterSighting(db: D1Database, emailId: string, now = new Date()): Promise<boolean> {
  const email = await db.prepare(
    "SELECT company_id, detected_stage, sender_name, sender_address FROM inbound_emails WHERE id = ?"
  ).bind(emailId).first<{ company_id: string | null; detected_stage: string | null; sender_name: string; sender_address: string }>();
  if (!email?.company_id || !email.detected_stage) return false;
  const address = email.sender_address.trim().toLowerCase();
  const [local = "", domain = ""] = address.split("@");
  if (!local || !domain || isRoleAddress(local) || /no-?reply|notification|mailer|bounce/.test(local)) return false;
  const domains = await companyDomains(db, email.company_id);
  if (!domains.some((own) => domain === own || domain.endsWith(`.${own}`))) return false;
  const name = cleanPersonName(email.sender_name);
  const template = name ? deriveTemplates(name, local)[0] ?? null : null;
  const stamp = now.toISOString();
  await db.prepare(
    `INSERT INTO recruiter_sightings (id, company_id, email, name, template, stage, first_seen_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(company_id, email) DO UPDATE SET
       name = CASE WHEN excluded.name != '' THEN excluded.name ELSE recruiter_sightings.name END,
       template = COALESCE(excluded.template, recruiter_sightings.template),
       stage = excluded.stage, last_seen_at = excluded.last_seen_at, times_seen = recruiter_sightings.times_seen + 1`
  ).bind(crypto.randomUUID(), email.company_id, address, name?.display ?? "", template, email.detected_stage, stamp, stamp).run();
  await confirmContactAddress(db, address, "mail", now);
  return true;
}
