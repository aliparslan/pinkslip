import { Hono } from "hono";
import type { Env } from "../types";
import { companySlug, type PublicCompany, type PublicJob, type PublicJobSummary } from "../../shared/public-jobs";
import { MAX_POSTED_AGE_DAYS } from "../../shared/job-policy";
import { companyStats, type PublicCompanyStats } from "../../shared/company-stats";
import { edgeCached, waitUntilOf } from "../edge-cache";
import { resolveJobId } from "../job-identity";
import { rowToListing, storedJobFeaturesFromRow, type FeatureJobRow, type StoredJobFeatureColumns } from "../job-features";
import { evaluateJobForProfile } from "../user-job-matches";
import { DEFAULT_SEARCH_PROFILE, normalizeSearchProfile } from "../../shared/search-profile";

const publicJobs = new Hono<{ Bindings: Env }>();

/** Rows the sitemap reads before eligibility filtering. */
const SITEMAP_SCAN_LIMIT = 2000;
/** Rows a company page reads before eligibility: Amazon had 856 public roles
 * among more than 500 open ones (Dec 2026), so a lower cap cut its list short
 * of the count Companies shows. */
const COMPANY_SCAN_LIMIT = 5000;

// Anonymous reads never run session resolution, user matching, content
// backfills, or other writes. Ingestion owns catalog eligibility.
const fields = `
  j.id, j.title, j.url, j.location, j.department, j.salary,
  j.posted_at, j.first_seen_at, j.evergreen,
  j.external_id, j.description,
  c.name AS company_name, c.website AS company_domain,
  jf.role_family, jf.specialties_json, jf.seniority, jf.min_years, jf.max_years,
  jf.work_mode, jf.countries_json, jf.metro_areas_json, jf.salary_min,
  jf.salary_max, jf.salary_currency, jf.salary_period, jf.sponsorship_available,
  jf.requires_advanced_degree, jf.requires_security_clearance,
  jf.qualification_requirements_json, jf.classifier_version, jf.confidence
`;
/** `fields` for lists that never send a description: eligibility only asks
 * whether a job has one, so a flag stands in for the text. */
const listFields = fields.replace("j.description,", "CASE WHEN trim(COALESCE(j.description, '')) = '' THEN '' ELSE 'y' END AS description,");
const fromPublished = `
  FROM jobs j
  JOIN companies c ON c.id = j.company_id
  JOIN job_features jf ON jf.job_id = j.id
  LEFT JOIN job_review_queue review ON review.job_id = j.id
  WHERE c.enabled = 1 AND j.closed_at IS NULL
    AND (review.job_id IS NULL OR review.state = 'approved')
    AND (j.evergreen = 1 OR j.posted_at IS NULL
      OR datetime(j.posted_at) > datetime('now', '-${MAX_POSTED_AGE_DAYS + 1} days'))
`;
type SummaryRow = Omit<PublicJobSummary, "evergreen"> & FeatureJobRow & StoredJobFeatureColumns & {
  evergreen: number;
};

/** A new guest's search profile: software roles at every early-career stage
 * in the default US metros. Public pages show exactly what that guest's feed
 * would, so they never list roles the app itself hides (senior, non-software,
 * clearance-only, outside the US). */
const GUEST_PROFILE = normalizeSearchProfile(DEFAULT_SEARCH_PROFILE);

function eligible(row: SummaryRow): boolean {
  return evaluateJobForProfile(
    row.id,
    rowToListing(row),
    storedJobFeaturesFromRow(row),
    GUEST_PROFILE,
    row.evergreen === 1,
  ).plausible;
}

/** The feed's match fact (JOB_MATCH_FACT_CASE in routes/jobs.ts) from the
 * job's own features: the years it asks for, not a person's match. */
function publicMatchFact(row: SummaryRow): string | null {
  if (row.seniority === "internship") return "Internship";
  if (row.seniority === "new_grad") return "New-grad role";
  if (typeof row.min_years === "number") return `Asks for ${row.min_years}+ years`;
  if (row.seniority === "early_career") return "Early-career role";
  return null;
}

// Explicit serialization prevents a future SQL join from accidentally leaking
// personal fields, source configuration, or moderation notes into SSR.
function summary(row: SummaryRow): PublicJobSummary {
  return {
    id: row.id, title: row.title, url: row.url,
    company_name: row.company_name, company_domain: row.company_domain,
    location: row.location, department: row.department, salary: row.salary,
    posted_at: row.posted_at, first_seen_at: row.first_seen_at,
    evergreen: row.evergreen === 1,
    match_fact: publicMatchFact(row),
  };
}

publicJobs.get("/jobs", async (c) => {
  // A bounded public preview, not the user's filtered or personalized feed.
  const { results } = await c.env.DB.prepare(`
    SELECT ${fields} ${fromPublished}
    ORDER BY datetime(COALESCE(j.posted_at, j.first_seen_at)) DESC,
      j.first_seen_at DESC, j.id DESC
    LIMIT 150
  `).all<SummaryRow>();
  // Location eligibility is code, not SQL, so over-fetch and filter here.
  return c.json({ jobs: results.filter(eligible).slice(0, 30).map(summary) });
});

publicJobs.get("/jobs/:id", (c) => edgeCached(c.req.url, 600, async () => {
  const id = await resolveJobId(c.env.DB, c.req.param("id"));
  const row = await c.env.DB.prepare(`
    SELECT ${fields} ${fromPublished} AND j.id = ?
  `).bind(id).first<SummaryRow>();
  if (!row || !eligible(row)) return c.json({ error: "Job not found" }, 404);
  return c.json({ ...summary(row), description: row.description } satisfies PublicJob);
}, waitUntilOf(c)));

async function sitemapRows(db: D1Database): Promise<SummaryRow[]> {
  const { results } = await db.prepare(`
    SELECT ${listFields} ${fromPublished}
    ORDER BY datetime(COALESCE(j.posted_at, j.first_seen_at)) DESC, j.id DESC
    LIMIT ${SITEMAP_SCAN_LIMIT}
  `).all<SummaryRow>();
  return results.filter(eligible);
}

/** Every published row, with no cap: the Companies page counts each
 * company's roles, and the sitemap's 2000 newest left most companies out
 * (11,434 published rows, Dec 2026). */
async function publishedRowsForStats(db: D1Database): Promise<SummaryRow[]> {
  const { results } = await db.prepare(`SELECT ${listFields} ${fromPublished}`).all<SummaryRow>();
  return results.filter(eligible);
}

/** Every public job page, newest first, with the same eligibility as the
 * pages themselves: the sitemap and the Indexing API never name a URL that
 * would 404. */
export async function listPublicJobs(db: D1Database): Promise<Array<{ id: string; lastmod: string | null }>> {
  return (await sitemapRows(db)).map((row) => ({ id: row.id, lastmod: row.posted_at ?? row.first_seen_at }));
}

/** Company pages worth a search engine's time: those with a public job now,
 * dated by their newest. A company with none is still a page people can
 * open, but it says only "No open jobs". */
function publicCompanies(rows: SummaryRow[]): Array<{ slug: string; lastmod: string | null }> {
  const newest = new Map<string, string | null>();
  for (const row of rows) {
    const slug = companySlug(row.company_name);
    if (slug && !newest.has(slug)) newest.set(slug, row.posted_at ?? row.first_seen_at);
  }
  return [...newest].map(([slug, lastmod]) => ({ slug, lastmod }));
}

/** A company's page: every enabled source under its name, and their public
 * jobs, newest first. Names are matched in code, so the address can't drift
 * from `companySlug`; the first word narrows the scan. */
publicJobs.get("/companies/:slug", async (c) => {
  const slug = c.req.param("slug").toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return c.json({ error: "Company not found" }, 404);
  const { results: candidates } = await c.env.DB.prepare(
    "SELECT id, name, website FROM companies WHERE enabled = 1 AND lower(name) LIKE ? ORDER BY rowid"
  ).bind(`%${slug.split("-")[0]}%`).all<{ id: string; name: string; website: string | null }>();
  const sources = candidates.filter((row) => companySlug(row.name) === slug);
  const first = sources[0];
  if (!first) return c.json({ error: "Company not found" }, 404);
  const ids = sources.map((row) => row.id);
  const { results } = await c.env.DB.prepare(`
    SELECT ${listFields}, j.company_id ${fromPublished} AND j.company_id IN (${ids.map(() => "?").join(", ")})
    ORDER BY datetime(COALESCE(j.posted_at, j.first_seen_at)) DESC, j.id DESC
    LIMIT ${COMPANY_SCAN_LIMIT}
  `).bind(...ids).all<SummaryRow & { company_id: string }>();
  const jobs = results.filter(eligible);
  // The page takes its name from the source with the most open jobs, the
  // oldest on a tie, so a later "ACME" board doesn't rename "Acme".
  const count = (id: string) => jobs.filter((job) => job.company_id === id).length;
  const lead = sources.reduce((best, row) => (count(row.id) > count(best.id) ? row : best), first);
  // Sources keep the site as typed ("https://stripe.com", "airbnb.com"); the
  // page wants the host, as a job's company_domain is.
  const site = lead.website ?? sources.find((row) => row.website)?.website ?? null;
  const website = site?.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[/?#].*$/, "").toLowerCase() || null;
  return c.json({
    company: { slug, name: lead.name, website },
    jobs: jobs.map(summary),
  } satisfies PublicCompany, 200, { "cache-control": "public, max-age=300" });
});

/** The web Worker's sitemap. The website reaches this through its service
 * binding, which skips the edge, so a cache-control header alone kept
 * nothing: each crawl of /sitemap.xml was a full scan. */
publicJobs.get("/sitemap", (c) => edgeCached(
  new URL("/api/v2/public/sitemap", c.req.url).toString(),
  3600,
  async () => {
    const rows = await sitemapRows(c.env.DB);
    const jobs = rows.map((row) => ({ id: row.id, lastmod: row.posted_at ?? row.first_seen_at }));
    return c.json({ jobs, companies: publicCompanies(rows) });
  },
  waitUntilOf(c),
));

/** How long a Companies table's numbers are kept at the edge, in seconds. */
const COMPANY_STATS_TTL = 600;

/** Every company with a public role, and what the Companies page says about
 * it, from the same public jobs the sitemap and the company pages list. The
 * scan reads every published row, so the answer is kept in the edge cache
 * for ten minutes rather than run for each visit (the D1 overload of
 * December 2026 came from repeated scans). */
publicJobs.get("/companies", (c) => edgeCached(
  new URL("/api/v2/public/companies", c.req.url).toString(),
  COMPANY_STATS_TTL,
  async () => {
    const body: PublicCompanyStats = { companies: companyStats(await publishedRowsForStats(c.env.DB)) };
    return c.json(body);
  },
  waitUntilOf(c),
));

// Unknown paths and writes stop here, before the session-creating middleware.
publicJobs.all("*", (c) => c.json({ error: "Not found" }, 404));
export default publicJobs;
