import type { RecruiterRun } from "../../../shared/recruiter-review";
import { syncCandidateContact, syncCompanyCandidates } from "../contacts";
import { cleanPersonName, deriveTemplates } from "./email-pattern";
import { githubApi, githubFormat } from "./github-format";
import { lookupMx } from "./mail-domain";
import { serperSearch, sourceCompany, type EmployerEvidence, type PatternSource, type Search } from "./source-company";
import { companyChoices, companyOffices, labelCandidate, ownerFormat, saveSourcing, saveSourcingError, type CompanyToSource } from "./store";
import { isEmployer, profileQuery, readProfileCheck, vetCandidate, type VetCompany } from "./vet";
import type { Env } from "../../types";

/* The recruiter list growing on its own (owner, 2026-12-07): a company at a
 * time is searched, its people vetted by the rules (vet.ts), and the ones
 * that pass listed; the rest wait for the owner with the reason. Listed
 * recruiters are looked up again every quarter, and anyone who moved on is
 * taken off. RECRUITER_SOURCING_PER_DAY caps the companies a day. */

/** "Small": at most SMALL_HEADCOUNT people by search snippets, and search
 * found at most SMALL_RECRUITERS recruiters. An unknown headcount isn't
 * small: a first-name address there may reach someone else. Open jobs can't
 * tell (LinkedIn shows nine, its board is read only partly). */
const SMALL_HEADCOUNT = 200;
const SMALL_RECRUITERS = 1;
/** How long a search or a profile check stays good. */
const STALE_DAYS = 90;
/** Listed recruiters looked up again per tick once the day's companies are done. */
const RECHECKS_PER_TICK = 2;

/** One company searched and saved; shared with Admin's run. */
export async function sourceAndSave(env: Pick<Env, "DB" | "GITHUB_TOKEN">, company: CompanyToSource, search: Search): Promise<RecruiterRun> {
  const now = new Date().toISOString();
  try {
    const [owner, offices] = await Promise.all([ownerFormat(env.DB, company.id), companyOffices(env.DB, company.id)]);
    const github = githubApi(env.GITHUB_TOKEN);
    const result = await sourceCompany(company.name, company.site, search, lookupMx, {
      owner,
      offices,
      github: (domain) => githubFormat(domain, github),
    });
    await saveSourcing(env.DB, company, result, now);
    // A recruiter already on People keeps up with a changed guess.
    await syncCompanyCandidates(env.DB, company.id);
    const kept = result.people.filter((row) => row.reason === null).length;
    return { company: company.name, kept, left_out: result.people.length - kept, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await saveSourcingError(env.DB, company, message, now);
    return { company: company.name, kept: 0, left_out: 0, error: message };
  }
}

/** What real mail showed about a company's format: recruiters seen in
 * forwarded mail, and listed addresses that wrote back. */
async function seenTemplates(db: D1Database, companyId: string): Promise<string[]> {
  const [sightings, confirmed] = await Promise.all([
    db.prepare("SELECT template FROM recruiter_sightings WHERE company_id = ? AND template IS NOT NULL").bind(companyId).all<{ template: string }>(),
    db.prepare("SELECT name, email FROM company_contacts WHERE company_id = ? AND confirmed_at IS NOT NULL").bind(companyId).all<{ name: string; email: string }>(),
  ]);
  const fromContacts = (confirmed.results ?? []).flatMap((row) => {
    const name = cleanPersonName(row.name);
    return name ? deriveTemplates(name, row.email.split("@")[0] ?? "").slice(0, 1) : [];
  });
  return [...new Set([...(sightings.results ?? []).map((row) => row.template), ...fromContacts])];
}

async function vetCompanyFacts(db: D1Database, companyId: string): Promise<VetCompany | null> {
  const row = await db.prepare(
    `SELECT c.name, rs.linkedin_name, COALESCE(f.pattern, rs.pattern) AS template,
            CASE WHEN f.pattern IS NOT NULL THEN 'owner' ELSE rs.pattern_source END AS template_source,
            rs.pattern_votes, rs.pattern_sources, rs.headcount,
            (SELECT COUNT(*) FROM recruiter_candidates rc WHERE rc.company_id = c.id AND rc.left_out_reason IS NULL
               AND rc.kind IN ('early_career', 'technical', 'recruiter')) AS recruiters
     FROM companies c
     JOIN recruiter_sourcing rs ON rs.company_id = c.id
     LEFT JOIN company_mail_formats f ON f.company_id = c.id
     WHERE c.id = ?`
  ).bind(companyId).first<{
    name: string; linkedin_name: string | null; template: string | null; template_source: PatternSource | null;
    pattern_votes: number; pattern_sources: number; headcount: number | null; recruiters: number;
  }>();
  if (!row) return null;
  const listed = await db.prepare("SELECT name FROM company_contacts WHERE company_id = ? AND status = 'listed'")
    .bind(companyId).all<{ name: string }>();
  return {
    name: row.name,
    linkedinName: row.linkedin_name,
    template: row.template,
    templateSource: row.template_source,
    templateVotes: row.pattern_votes,
    templateTotal: row.pattern_sources,
    small: row.headcount !== null && row.headcount <= SMALL_HEADCOUNT && row.recruiters <= SMALL_RECRUITERS,
    headcount: row.headcount,
    seenTemplates: await seenTemplates(db, companyId),
    listedNames: (listed.results ?? []).map((contact) => contact.name),
  };
}

export interface VetSummary {
  listed: number;
  held: number;
  checks: number;
}

/**
 * Runs the rules over a company's kept people nobody has labelled, each once
 * per search of the company. A pass is labelled the way the owner would
 * (labelCandidate) and listed through the usual path, so suppression still
 * applies. With no search, nobody gets the profile check, so nobody lists.
 */
export async function vetCompany(db: D1Database, companyId: string, search: Search | null, now = new Date()): Promise<VetSummary> {
  const company = await vetCompanyFacts(db, companyId);
  const summary: VetSummary = { listed: 0, held: 0, checks: 0 };
  if (!company) return summary;
  const stamp = now.toISOString();
  const candidates = (await db.prepare(
    `SELECT rc.id, rc.name, rc.profile_url, rc.headline, rc.current_title, rc.current_employer, rc.employer_evidence, rc.email_guess
     FROM recruiter_candidates rc JOIN recruiter_sourcing rs ON rs.company_id = rc.company_id
     WHERE rc.company_id = ? AND rc.left_out_reason IS NULL AND rc.works_there IS NULL
       AND (rc.vetted_at IS NULL OR rc.vetted_at < rs.ran_at)
     ORDER BY rc.found_at, rc.rowid`
  ).bind(companyId).all<{
    id: string; name: string; profile_url: string; headline: string; current_title: string | null;
    current_employer: string | null; employer_evidence: EmployerEvidence; email_guess: string | null;
  }>()).results ?? [];
  for (const candidate of candidates) {
    let vet = vetCandidate(candidate, company);
    if (vet.verdict === "check") {
      if (!search) continue;
      const check = readProfileCheck(await search(profileQuery(candidate.profile_url), 1), candidate.profile_url);
      summary.checks += 1;
      await db.prepare("UPDATE recruiter_candidates SET school = ?, profile_checked_at = ? WHERE id = ?")
        .bind(check?.school ?? null, stamp, candidate.id).run();
      // Google not returning the profile proves nothing: the search that found
      // them named the employer already.
      const fallback = !check && candidate.employer_evidence === "current employer" && candidate.current_employer
        ? { name: candidate.name, employer: candidate.current_employer, title: candidate.current_title, location: null, school: null, text: "" }
        : null;
      vet = check || fallback ? vetCandidate(candidate, company, check ?? fallback) : { verdict: "held", reason: "search didn't return the profile" };
    }
    if (vet.verdict === "listed") {
      await labelCandidate(db, candidate.id, vet.labels, stamp);
      await syncCandidateContact(db, candidate.id, now);
      company.listedNames.push(candidate.name);
      summary.listed += 1;
    } else {
      summary.held += 1;
    }
    await db.prepare("UPDATE recruiter_candidates SET vet_verdict = ?, vet_reason = ?, vetted_at = ? WHERE id = ?")
      .bind(vet.verdict === "listed" ? "listed" : "held", vet.verdict === "held" ? vet.reason : null, stamp, candidate.id).run();
  }
  return summary;
}

/**
 * Looks up listed recruiters whose profile wasn't checked this quarter, and
 * takes off anyone whose profile now names another employer. A profile the
 * search doesn't return proves nothing, so they stay.
 */
export async function recheckListed(db: D1Database, search: Search, limit: number, now = new Date()): Promise<number> {
  const stamp = now.toISOString();
  const since = new Date(now.getTime() - STALE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const rows = (await db.prepare(
    `SELECT rc.id, rc.profile_url, c.name AS company, rs.linkedin_name
     FROM company_contacts cc
     JOIN recruiter_candidates rc ON rc.id = cc.candidate_id
     JOIN companies c ON c.id = rc.company_id
     LEFT JOIN recruiter_sourcing rs ON rs.company_id = rc.company_id
     WHERE cc.status = 'listed' AND (rc.profile_checked_at IS NULL OR rc.profile_checked_at < ?)
     ORDER BY rc.profile_checked_at IS NOT NULL, rc.profile_checked_at
     LIMIT ?`
  ).bind(since, limit).all<{ id: string; profile_url: string; company: string; linkedin_name: string | null }>()).results ?? [];
  let removed = 0;
  for (const row of rows) {
    const check = readProfileCheck(await search(profileQuery(row.profile_url), 1), row.profile_url);
    await db.prepare("UPDATE recruiter_candidates SET school = COALESCE(?, school), profile_checked_at = ? WHERE id = ?")
      .bind(check?.school ?? null, stamp, row.id).run();
    if (!check?.employer || isEmployer(check.employer, { name: row.company, linkedinName: row.linkedin_name })) continue;
    await labelCandidate(db, row.id, { works_there: "no" }, stamp);
    await db.prepare("UPDATE recruiter_candidates SET vet_verdict = 'held', vet_reason = ?, vetted_at = ? WHERE id = ?")
      .bind(`moved on: now at ${check.employer}`, stamp, row.id).run();
    await syncCandidateContact(db, row.id, now);
    removed += 1;
  }
  return removed;
}

/** The next company to search: where people are looking and nobody is
 * listed first, then the most open jobs never searched. A website already
 * searched under another listing is skipped. */
async function nextCompany(db: D1Database, now: Date): Promise<CompanyToSource | null> {
  const since = new Date(now.getTime() - STALE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const sites = new Set(((await db.prepare("SELECT site FROM recruiter_sourcing WHERE ran_at > ?").bind(since).all<{ site: string }>()).results ?? [])
    .map((row) => row.site));
  for (const filter of ["wanted", "not_searched"] as const) {
    for (const choice of await companyChoices(db, { filter, limit: 50 }, now)) {
      if (sites.has(choice.site) || (choice.searched_at && choice.searched_at > since)) continue;
      return { id: choice.id, name: choice.name, site: choice.site };
    }
  }
  return null;
}

/** One tick of the notifications cron: a company when the day has room,
 * else a few listed recruiters looked up again. */
export async function runRecruiterTick(env: Env, now = new Date()): Promise<string | null> {
  const perDay = Number(env.RECRUITER_SOURCING_PER_DAY ?? "0");
  if (!env.SERPER_API_KEY || !Number.isFinite(perDay) || perDay <= 0) return null;
  const search = serperSearch(env.SERPER_API_KEY);
  const dayStart = `${now.toISOString().slice(0, 10)}T00:00:00.000Z`;
  const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM recruiter_sourcing WHERE ran_at >= ?").bind(dayStart).first<{ n: number }>();
  if ((today?.n ?? 0) < perDay) {
    const company = await nextCompany(env.DB, now);
    if (company) {
      const run = await sourceAndSave(env, company, search);
      if (run.error) return `Recruiters: ${company.name} failed (${run.error})`;
      const vet = await vetCompany(env.DB, company.id, search, now);
      return `Recruiters: ${company.name} ${run.kept} kept, ${vet.listed} listed, ${vet.held} held, ${vet.checks} profile checks`;
    }
  }
  const removed = await recheckListed(env.DB, search, RECHECKS_PER_TICK, now);
  return removed > 0 ? `Recruiters: ${removed} taken off after moving on` : null;
}
