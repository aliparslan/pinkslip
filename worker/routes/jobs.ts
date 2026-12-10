import { Hono, type Context } from "hono";
import { edgeCached, waitUntilOf } from "../edge-cache";
import { requireAdmin } from "../auth";
import type { Env, Variables, JobRow, CompanySourceType } from "../types";
import { getAdapter } from "../ats";
import {
  ensureUserEvergreenMatchesReady,
  ensureUserJobMatchesReady,
  keepWarmingUserJobMatches,
  ensureUserJobMatches,
  invalidateJobMatches,
  MATCHER_VERSION,
  rematchJobForMatchedUsers,
} from "../user-job-matches";
import { recordProductEvent } from "../product-events";
import { ensureEligibleJobs } from "../job-scope";
import { isUsJobLocation } from "../us-jobs";
import {
  CAREER_STAGE_OPTIONS,
  LOCATION_OPTIONS,
  MAX_YEARS_EXPERIENCE,
  ROLE_OPTIONS,
  specificRoleSpecialties,
  type CareerStage,
  type RoleId,
} from "../../shared/search-profile";
import { MAX_POSTED_AGE_DAYS } from "../../shared/job-policy";
import { resolveJobId } from "../job-identity";
import { hasApplied, type ApplicationStage } from "../../shared/application-stages";
import {
  legacyMarkApplied,
  legacySaveJob,
  legacyUnmarkApplied,
  legacyUnsaveJob,
} from "../applications";
import type { PayRange } from "../../shared/pay-ranges";
import { SENDABLE_ATS } from "../../shared/auto-apply";

/**
 * Source timestamps arrive with mixed UTC representations and offsets, so the
 * feed must normalize them before ordering. Keep first_seen_at as the factual
 * fallback for sources that publish no date and as the stable tie-breaker for
 * date-only sources.
 */
export const JOB_FEED_ORDER_BY =
  "datetime(COALESCE(j.posted_at, j.first_seen_at)) DESC, j.first_seen_at DESC, j.id DESC";

/** Above this a job's pay is a parsing slip ("$190,000K"), so it sorts with the
 * jobs that don't say. */
const MOST_BELIEVABLE_PAY = 1_000_000;

/** Highest pay first, by the top of the range. Hourly pay and jobs that don't
 * say come last, newest first among themselves. */
export const JOB_FEED_ORDER_BY_PAY = `
  CASE WHEN jf.salary_period = 'year' AND jf.salary_max <= ${MOST_BELIEVABLE_PAY} THEN jf.salary_max END DESC NULLS LAST,
  ${JOB_FEED_ORDER_BY}`;

/** The first page stops counting here when the client says it can show "1000+". */
const MATCHING_COUNT_CAP = 1000;

export const JOB_MATCH_FACT_CASE = `CASE
  WHEN jf.seniority = 'internship' THEN 'Internship'
  WHEN jf.seniority = 'new_grad' THEN 'New-grad role'
  WHEN us.required_years IS NOT NULL THEN 'Asks for ' || us.required_years || '+ years'
  WHEN jf.seniority = 'early_career' THEN 'Early-career role'
  ELSE 'Experience not specified'
END`;

/**
 * How the list reaches a person's matches. The feed is only the jobs that
 * match your saved search; Search (`scope=all` with words to look for) sees
 * every open job, matched or not (owner, 2026-11-08: it promised "every open
 * job and company").
 */
/** Search and a company's page list every open job; everything else, only your matches. */
export const listsEveryJob = (scope: string | undefined, q: string | undefined, companyId: string | undefined) =>
  scope === "all" && ((q !== undefined && q.trim() !== "") || companyId !== undefined);

export const matchJoin = (everyJob: boolean) =>
  `${everyJob ? "LEFT JOIN" : "JOIN"} user_job_matches us ON us.job_id = j.id AND us.user_id = ?`;

const jobs = new Hono<{ Bindings: Env; Variables: Variables }>();

export { MAX_POSTED_AGE_DAYS };

jobs.use("/*", async (c, next) => {
  await ensureEligibleJobs(c.env.DB);
  await next();
});
const JOB_LIST_FIELDS = `
  j.id,
  j.company_id,
  j.external_id,
  j.title,
  j.url,
  j.location,
  j.department,
  j.posted_at,
  j.first_seen_at,
  j.evergreen,
  ${JOB_MATCH_FACT_CASE} AS match_fact,
  jf.specialties_json,
  jf.sponsorship_available,
  CAST(
    EXISTS(
      SELECT 1
      FROM dismissed_jobs d
      WHERE d.user_id = ? AND d.job_id = j.id
  ) AS INTEGER
  ) AS dismissed,
  NULL AS description,
  j.salary,
  j.closed_at,
  (
    SELECT a.stage
    FROM applications a
    WHERE a.user_id = ? AND a.job_id = j.id
  ) AS application_stage,
  (
    SELECT a.applied_at
    FROM applications a
    WHERE a.user_id = ? AND a.job_id = j.id
  ) AS applied_at,
  c.name AS company_name,
  c.website AS company_domain,
  COALESCE(c.source_type, c.ats_type) AS source_type
`;

const JOB_DETAIL_FIELDS = `
  j.id,
  j.company_id,
  j.external_id,
  j.title,
  j.url,
  j.location,
  j.department,
  j.posted_at,
  j.first_seen_at,
  j.evergreen,
  ${JOB_MATCH_FACT_CASE} AS match_fact,
  jf.specialties_json,
  jf.sponsorship_available,
  CAST(
    EXISTS(
      SELECT 1
      FROM dismissed_jobs d
      WHERE d.user_id = ? AND d.job_id = j.id
    ) AS INTEGER
  ) AS dismissed,
  j.description,
  j.salary,
  j.pay_ranges,
  j.closed_at,
  (
    SELECT a.stage
    FROM applications a
    WHERE a.user_id = ? AND a.job_id = j.id
  ) AS application_stage,
  (
    SELECT a.applied_at
    FROM applications a
    WHERE a.user_id = ? AND a.job_id = j.id
  ) AS applied_at,
  c.name AS company_name,
  c.website AS company_domain,
  COALESCE(c.source_type, c.ats_type) AS source_type
`;

type JobListRow = JobRow & {
  company_name: string;
  company_domain: string;
  application_stage: ApplicationStage | null;
  applied_at: string | null;
  match_fact: string;
  specialties_json: string;
  sponsorship_available: number | null;
  /** The detail's pay ranges as stored (JSON); list rows don't carry it. */
  pay_ranges?: string | null;
};

const ROLE_IDS = new Set<string>(ROLE_OPTIONS.map((option) => option.id));
const CAREER_STAGE_IDS = new Set<string>(
  CAREER_STAGE_OPTIONS.map((option) => option.id)
);

function serializeJob(row: JobListRow) {
  let specialties: string[] = [];
  try {
    const parsed = JSON.parse(row.specialties_json);
    specialties = Array.isArray(parsed)
      ? specificRoleSpecialties(parsed.filter(
          (value): value is RoleId => typeof value === "string" && ROLE_IDS.has(value)
        ))
      : [];
  } catch {
    specialties = [];
  }
  const { specialties_json: _, applied_at, pay_ranges: payRanges, ...job } = row;
  const stage = row.application_stage;
  return {
    ...job,
    ...(payRanges !== undefined ? { pay_ranges: parsePayRanges(payRanges) } : {}),
    // Saved is the first stage of an application; every later stage is applied.
    saved: stage === "saved" ? 1 : 0,
    applied: stage !== null && hasApplied(stage) ? 1 : 0,
    ...(applied_at ? { applied_at } : {}),
    specialties,
    sponsorship_available: row.sponsorship_available === null
      ? null
      : row.sponsorship_available === 1,
  };
}

/** A job's stored pay ranges; anything unreadable is none. */
function parsePayRanges(json: string | null): PayRange[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed as PayRange[] : [];
  } catch {
    return [];
  }
}

const LOCATION_ALIASES: Record<string, string[]> = {
  Remote: ["remote"],
  // Metro ids from the shared catalog — what the app sends. Covers every
  // onboarding metro (Seattle, Austin, LA, …), not just the original six.
  ...Object.fromEntries(
    LOCATION_OPTIONS.map((option) => [option.id, [...option.aliases]])
  ),
  // Legacy display-label keys, kept so older clients' saved filters still work.
  NYC: ["new york", "nyc", "brooklyn"],
  "SF Bay Area": [
    "san francisco",
    "bay area",
    "sf",
    "palo alto",
    "mountain view",
    "sunnyvale",
    "san jose",
    "menlo park",
    "redwood city",
  ],
  Chicago: ["chicago"],
  Boston: ["boston", "cambridge, ma"],
  DC: ["washington", "d.c.", "dc", "arlington, va", "mclean, va"],
};

function parseListParam(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Parses the optional feed role filter.
 *
 * `undefined` means the caller did not ask to filter by role. `null` means the
 * parameter was present but invalid, which lets the route reject malformed or
 * stale client values instead of silently widening the feed.
 */
export function parseRoleFilter(value: string | undefined): RoleId[] | undefined | null {
  if (value === undefined) return undefined;

  const requested = [...new Set(parseListParam(value))];
  if (requested.length === 0 || requested.some((role) => !ROLE_IDS.has(role))) {
    return null;
  }

  return requested as RoleId[];
}

/** Strictly parses the v4 career-stage feed filter. */
export function parseStageFilter(
  value: string | undefined
): CareerStage[] | undefined | null {
  if (value === undefined) return undefined;

  // Empty CSV segments are malformed, not harmless whitespace. Rejecting them
  // prevents a typo such as `internship,` from silently becoming a broader
  // valid request after parseListParam drops the empty token.
  if (value.split(",").some((item) => item.trim() === "")) return null;

  const requested = [...new Set(parseListParam(value))];
  if (
    requested.length === 0
    || requested.some((stage) => !CAREER_STAGE_IDS.has(stage))
  ) {
    return null;
  }
  return requested as CareerStage[];
}

export function buildStageExperienceFilter(
  stageFilter: CareerStage[] | undefined,
  minYoe: number | null,
  maxYoe: number | null
): { conditions: string[]; bindings: Array<string | number> } {
  if (stageFilter !== undefined) {
    // The same stage rules as catalogCareerStages: early career is up to three
    // years, mid-career three to five, and levelled titles count by their
    // stated minimum.
    const direct = stageFilter.filter((stage) => stage === "internship" || stage === "new_grad");
    const clauses: string[] = [];
    if (direct.length > 0) clauses.push(`jf.seniority IN (${direct.map(() => "?").join(", ")})`);
    if (stageFilter.includes("early_career")) {
      clauses.push("(jf.seniority = 'early_career' OR (jf.seniority IN ('mid_level', 'senior') AND jf.min_years <= 3))");
    }
    if (stageFilter.includes("mid_career")) {
      clauses.push("(jf.seniority IN ('early_career', 'mid_level', 'senior') AND jf.min_years BETWEEN 3 AND 5 OR jf.seniority IN ('mid_level', 'senior') AND jf.min_years IS NULL)");
    }
    return { conditions: [`(${clauses.join(" OR ")})`], bindings: direct };
  }

  const conditions: string[] = [];
  const bindings: Array<string | number> = [];
  if (maxYoe !== null) {
    conditions.push("(us.required_years IS NULL OR us.required_years <= ?)");
    bindings.push(maxYoe);
  }
  if (minYoe !== null && minYoe > 0) {
    conditions.push("us.required_years IS NOT NULL AND us.required_years >= ?");
    bindings.push(minYoe);
  }
  return { conditions, bindings };
}

function buildLocationFilter(location: string | undefined, locations: string | undefined) {
  const selected = parseListParam(locations ?? location).filter((item) => item !== "All");
  if (selected.length === 0) {
    return null;
  }

  const aliases = selected.flatMap((item) => LOCATION_ALIASES[item] ?? [item.toLowerCase()]);
  return {
    clause: `(${aliases
      .map(() => "LOWER(COALESCE(j.location, '')) LIKE ?")
      .join(" OR ")})`,
    bindings: aliases.map((alias) => `%${alias.toLowerCase()}%`),
  };
}

function parseMoneyToken(token: string): number | null {
  const hasThousandsSuffix = /k\b/i.test(token);
  const normalized = token.replace(/[$,]/g, "").replace(/USD/gi, "").replace(/k\b/i, "").trim();
  const numeric = Number.parseFloat(normalized);
  if (!Number.isFinite(numeric)) return null;
  return hasThousandsSuffix || numeric < 1000 ? Math.round(numeric * 1000) : Math.round(numeric);
}

export function parseSalaryRange(salary: string | null): { min: number; max: number } | null {
  if (!salary) return null;
  if (/(?:\/|\b)(?:hr|hour|hourly)\b/i.test(salary)) return null;

  const matches = salary.match(/(?:\$|USD\s*)?\s*\d[\d,]*(?:\.\d+)?\s*k?/gi) ?? [];
  const values = matches
    .map(parseMoneyToken)
    .filter((value): value is number => value !== null && value >= 1000);

  if (values.length === 0) return null;
  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

/** Seconds a visitor's feed page is kept at the edge. Every visitor reads as
 * the catalog account, so the answer is the same for each, and a burst of
 * page loads overloaded D1 on December 10, 2026. */
const ANONYMOUS_FEED_TTL = 120;

jobs.get("/", (c) => c.get("sessionState") === "anonymous"
  ? edgeCached(c.req.url, ANONYMOUS_FEED_TTL, () => listFeed(c), waitUntilOf(c))
  : listFeed(c));

async function listFeed(c: Context<{ Bindings: Env; Variables: Variables }>): Promise<Response> {
  const userId = c.get("userId");
  const {
    company_id,
    dismissed,
    limit,
    offset,
    location,
    locations,
    saved,
    q,
    min_salary,
    max_salary,
    min_yoe,
    max_yoe,
    posted,
    roles,
    scope,
    stages,
    sort,
    count_cap,
    sends,
    following,
  } = c.req.query();
  const everyJob = listsEveryJob(scope, q, company_id);
  const roleFilter = parseRoleFilter(roles);
  if (roleFilter === null) {
    return c.json({ error: "Invalid roles filter" }, 400);
  }
  const stageFilter = parseStageFilter(stages);
  if (stageFilter === null) {
    return c.json({ error: "Invalid stages filter" }, 400);
  }

  // The first page has just done this; later pages are the same list.
  const firstPage = !(parseInt(offset ?? "0", 10) > 0);
  if (firstPage && posted === "evergreen") {
    await ensureUserEvergreenMatchesReady(c.env.DB, userId);
  } else if (firstPage && !everyJob) {
    await ensureUserJobMatchesReady(c.env.DB, userId);
    c.executionCtx.waitUntil(
      keepWarmingUserJobMatches(c.env.DB, userId).catch((error) => {
        console.error("Warming job matches failed:", error);
      })
    );
  }

  const parsedLimit = parseInt(limit ?? "300", 10);
  const parsedOffset = parseInt(offset ?? "0", 10);
  const limitVal = Math.max(1, Math.min(Number.isFinite(parsedLimit) ? parsedLimit : 300, 1000));
  const offsetVal = Math.max(0, Number.isFinite(parsedOffset) ? parsedOffset : 0);
  const minSalary = min_salary !== undefined ? parseInt(min_salary, 10) : Number.NaN;
  const maxSalary = max_salary !== undefined ? parseInt(max_salary, 10) : Number.NaN;
  const parsedMinYoe = min_yoe !== undefined ? parseInt(min_yoe, 10) : Number.NaN;
  const parsedMaxYoe = max_yoe !== undefined ? parseInt(max_yoe, 10) : Number.NaN;
  const minYoe = Number.isFinite(parsedMinYoe)
    ? Math.max(0, Math.min(MAX_YEARS_EXPERIENCE, parsedMinYoe))
    : null;
  const maxYoe = Number.isFinite(parsedMaxYoe)
    ? Math.max(0, Math.min(MAX_YEARS_EXPERIENCE, parsedMaxYoe))
    : null;

  const conditions: string[] = [
    "c.enabled = 1",
    "j.closed_at IS NULL",
    ...(everyJob ? [] : ["us.matcher_version = ?"]),
    `(us.required_years IS NULL OR us.required_years <= ${MAX_YEARS_EXPERIENCE})`,
    "(jrq.job_id IS NULL OR jrq.state = 'approved')",
    `NOT EXISTS (
      SELECT 1 FROM user_blocked_companies ubc
      WHERE ubc.user_id = ? AND ubc.company_id = j.company_id
    )`,
    // A posting with a real date older than 30 days is normally stale. The
    // evergreen flag is the explicit exception for roles the current board
    // still lists, and those remain visible in the normal feed.
    //
    // Undated jobs are deliberately kept. They are not "unknown age" — they come
    // from boards that only list a role while it is genuinely open (startups),
    // so absence of a date is itself a freshness signal.
    //
    // datetime() is REQUIRED here, unlike first_seen_at: posted_at comes from
    // upstream ATS feeds in mixed formats — Greenhouse emits "-04:00" offsets,
    // Ashby "+00:00", Lever/Workday "Z" — so lexicographic comparison would sort
    // local times against UTC times incorrectly.
    `(j.evergreen = 1 OR j.posted_at IS NULL OR datetime(j.posted_at) > datetime('now', '-${MAX_POSTED_AGE_DAYS + 1} days'))`,
  ];
  const bindings: (string | number)[] = [
    userId,
    userId,
    userId,
    userId,
    ...(everyJob ? [] : [MATCHER_VERSION]),
    userId,
  ];

  if (dismissed === "true") {
    conditions.push(
      `EXISTS (
        SELECT 1
        FROM dismissed_jobs d
        WHERE d.user_id = ? AND d.job_id = j.id
      )`
    );
    bindings.push(userId);
  } else if (dismissed === undefined || dismissed === "false") {
    conditions.push(
      `NOT EXISTS (
        SELECT 1
        FROM dismissed_jobs d
        WHERE d.user_id = ? AND d.job_id = j.id
      )`,
      // A job you've moved past Saved lives in Tracker, not the feed: one
      // email tracking marked applied or rejected was never hidden, so it
      // came back in Jobs (owner, 2026-11-08: rejected jobs in the feed).
      `NOT EXISTS (
        SELECT 1
        FROM applications a
        WHERE a.user_id = ? AND a.job_id = j.id AND a.stage <> 'saved'
      )`
    );
    bindings.push(userId, userId);
  }

  // `posted=undated` isolates postings from boards that publish no date. Those
  // are overwhelmingly startup roles, which stay listed only while genuinely
  // open — so "no date" is a useful signal to filter *for*, not a gap to hide.
  if (posted === "undated") {
    conditions.push("j.posted_at IS NULL");
  } else if (posted === "evergreen") {
    // The default feed includes these; this mode deliberately narrows to them.
    conditions.push("j.evergreen = 1");
  } else if (posted === "dated") {
    conditions.push("j.posted_at IS NOT NULL AND j.evergreen = 0");
  }

  if (company_id !== undefined) {
    conditions.push("j.company_id = ?");
    bindings.push(company_id);
  }

  // `sends=1`: only the forms Pinkslip's own sends can fill (the website's
  // "Pinkslip can send" filter).
  if (sends === "1") {
    const sendable = [...SENDABLE_ATS];
    conditions.push(`COALESCE(c.source_type, c.ats_type) IN (${sendable.map(() => "?").join(", ")})`);
    bindings.push(...sendable);
  }

  if (roleFilter !== undefined) {
    const placeholders = roleFilter.map(() => "?").join(", ");
    conditions.push(
      `EXISTS (
        SELECT 1
        FROM json_each(
          CASE WHEN json_valid(jf.specialties_json) THEN jf.specialties_json ELSE '[]' END
        ) specialty
        WHERE specialty.value IN (${placeholders})
      )`
    );
    bindings.push(...roleFilter);
  }

  if (q !== undefined && q.trim() !== "") {
    const term = `%${q.trim().toLowerCase()}%`;
    conditions.push(
      `(LOWER(j.title) LIKE ? OR LOWER(c.name) LIKE ?)`
    );
    bindings.push(term, term);
  }

  if (saved === "true") {
    conditions.push(
      `EXISTS (
        SELECT 1
        FROM applications a
        WHERE a.user_id = ? AND a.job_id = j.id AND a.stage = 'saved'
      )`
    );
    bindings.push(userId);
  }

  // `following=1`: only companies the person follows (it only narrows).
  if (following === "1") {
    conditions.push(
      `EXISTS (
        SELECT 1 FROM company_follows cf
        WHERE cf.user_id = ? AND cf.company_id = j.company_id
      )`
    );
    bindings.push(userId);
  }

  // `stages` takes precedence. Legacy YOE filters remain only for clients
  // released before profile v4.
  const stageExperienceFilter = buildStageExperienceFilter(
    stageFilter,
    minYoe,
    maxYoe
  );
  conditions.push(...stageExperienceFilter.conditions);
  bindings.push(...stageExperienceFilter.bindings);

  const locationFilter = buildLocationFilter(location, locations);
  if (locationFilter) {
    conditions.push(locationFilter.clause);
    bindings.push(...locationFilter.bindings);
  }

  // Yearly pay only, as the feed has always filtered it: an hourly rate can't
  // be compared with a yearly floor.
  if (Number.isFinite(minSalary)) {
    conditions.push("jf.salary_period = 'year' AND jf.salary_max >= ?");
    bindings.push(minSalary);
  }
  if (Number.isFinite(maxSalary)) {
    conditions.push("jf.salary_period = 'year' AND jf.salary_min <= ?");
    bindings.push(maxSalary);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  // Feed order is intentionally factual: newest source/detection date first.
  // User eligibility is binary, so there is no hidden score affecting rank.
  const orderBy = sort === "pay" ? JOB_FEED_ORDER_BY_PAY : JOB_FEED_ORDER_BY;

  const fromWhere = `
    FROM jobs j
    JOIN companies c ON j.company_id = c.id
    JOIN job_features jf ON jf.job_id = j.id
    ${matchJoin(everyJob)}
    LEFT JOIN job_review_queue jrq ON jrq.job_id = j.id
    ${where}
  `;
  const sql = `
    SELECT ${JOB_LIST_FIELDS}
    ${fromWhere}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `;

  // Everything the feed matches, counted once on the first page so the app
  // can count its last section (owner, 2026-10-13: a count on every section).
  // A client that can show "1000+" asks to stop there: counting every match
  // cost more than reading the page. Older builds still get the exact number.
  const capCount = count_cap === "1";
  // The count has no columns, so it skips the values bound to the columns'
  // own placeholders (the user's saved and applied flags), which come first.
  const countBindings = bindings.slice((JOB_LIST_FIELDS.match(/\?/g) ?? []).length);
  bindings.push(limitVal + 1, offsetVal);

  const stmt = c.env.DB.prepare(sql);
  const [result, counted] = await Promise.all([
    stmt.bind(...bindings).all<JobListRow>(),
    firstPage
      ? c.env.DB.prepare(capCount
        ? `SELECT COUNT(*) AS n FROM (SELECT 1 ${fromWhere} LIMIT ${MATCHING_COUNT_CAP})`
        : `SELECT COUNT(*) AS n ${fromWhere}`).bind(...countBindings).first<{ n: number }>()
      : Promise.resolve(null),
  ]);
  const found = result.results ?? [];
  const rows = found.slice(0, limitVal);

  return c.json({
    jobs: rows.map(serializeJob),
    meta: {
      total: found.length,
      count: rows.length,
      has_more: found.length > limitVal,
      next_offset: offsetVal + rows.length,
      ...(counted ? { matching: counted.n } : {}),
      ...(counted && capCount && counted.n >= MATCHING_COUNT_CAP ? { matching_capped: true } : {}),
    },
  });
}

async function backfillJobContent(
  db: D1Database,
  job: {
    id: string;
    external_id: string;
    title: string;
    url: string;
    location: string;
    department: string | null;
    posted_at: string | null;
    description: string | null;
    salary: string | null;
    pay_ranges?: string | null;
    ats_type: string;
    source_type: string | null;
    ats_slug: string;
  },
  viewerUserId?: string
) {
  const adapter = getAdapter((job.source_type ?? job.ats_type) as CompanySourceType);
  if (!adapter) return;

  const content = await adapter.fetchJobContent(job.ats_slug, job.external_id, job.url);
  if (!content.description && !content.salary && !content.location && !content.postedAt) return;
  if (content.location && !isUsJobLocation(content.location)) {
    await db.prepare(
      "UPDATE jobs SET closed_at = ? WHERE id = ? AND closed_at IS NULL"
    ).bind(new Date().toISOString(), job.id).run();
    await invalidateJobMatches(db, job.id);
    return;
  }

  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  if (content.description) {
    sets.push("description = ?");
    vals.push(content.description);
  }
  if (content.salary) {
    sets.push("salary = ?");
    vals.push(content.salary);
  }
  if (content.location) {
    sets.push("location = ?");
    vals.push(content.location);
  }
  if (content.postedAt) {
    sets.push("posted_at = ?");
    vals.push(content.postedAt);
  }
  if (content.payRanges !== undefined) {
    sets.push("pay_ranges = ?");
    vals.push(content.payRanges?.length ? JSON.stringify(content.payRanges) : "[]");
  }
  vals.push(job.id);
  await db.prepare(`UPDATE jobs SET ${sets.join(", ")} WHERE id = ?`).bind(...vals).run();
  await rematchJobForMatchedUsers(db, job.id, viewerUserId);
}

/** Pay by place for a job saved before it (2026-10-19): reads the source's
 * ranges once and stores them, '[]' when it lists none, so it isn't asked
 * again. Nothing else on the job changes. */
async function backfillPayRanges(
  db: D1Database,
  job: { id: string; external_id: string; url: string; ats_type: string; source_type: string | null; ats_slug: string },
) {
  const adapter = getAdapter((job.source_type ?? job.ats_type) as CompanySourceType);
  const content = adapter ? await adapter.fetchJobContent(job.ats_slug, job.external_id, job.url) : null;
  const ranges = content?.payRanges?.length ? JSON.stringify(content.payRanges) : "[]";
  await db.prepare("UPDATE jobs SET pay_ranges = ? WHERE id = ? AND pay_ranges IS NULL").bind(ranges, job.id).run();
}

jobs.get("/:id", async (c) => {
  const id = await resolveJobId(c.env.DB, c.req.param("id"));
  const userId = c.get("userId");
  const db = c.env.DB;
  await ensureUserJobMatches(db, userId, [id]);

  const result = await db.prepare(
    `SELECT ${JOB_DETAIL_FIELDS}, c.ats_type, c.ats_slug
     FROM jobs j
     JOIN companies c ON j.company_id = c.id
     JOIN job_features jf ON jf.job_id = j.id
     LEFT JOIN user_job_matches us ON us.job_id = j.id AND us.user_id = ?
     WHERE j.id = ?`
  )
    .bind(userId, userId, userId, userId, id)
    .first<JobListRow & { ats_type: string; source_type: string | null; ats_slug: string }>();

  if (!result) {
    return c.json({ error: "Not found" }, 404);
  }

  let contentPending = false;
  if (result.description === null) {
    contentPending = true;
    c.executionCtx.waitUntil(
      backfillJobContent(db, result, userId).catch((error) => {
        console.error("Description backfill failed:", error);
      })
    );
  } else if (result.pay_ranges === null) {
    // A job saved before pay by place reads its ranges the first time it's
    // opened; the page shows them on the next visit.
    c.executionCtx.waitUntil(
      backfillPayRanges(db, result).catch((error) => {
        console.error("Pay ranges backfill failed:", error);
      })
    );
  }

  // Email recruiter shows only where someone is listed (owner, 2026-12-07).
  const recruiters = await db.prepare("SELECT COUNT(*) AS n FROM company_contacts WHERE company_id = ? AND status = 'listed'")
    .bind(result.company_id).first<{ n: number }>();

  return c.json({
    ...serializeJob(result),
    recruiters: recruiters?.n ?? 0,
    content_pending: contentPending,
    content_refresh_after_ms: contentPending ? 1500 : null,
  });
});

jobs.patch("/:id", async (c) => {
  const userId = c.get("userId");
  const id = await resolveJobId(c.env.DB, c.req.param("id"));
  const body = await c.req.json<{ dismissed?: boolean; saved?: boolean; applied?: boolean }>().catch(() => null);
  if (!body) return c.json({ error: "Invalid request", code: "invalid_request" }, 400);
  await ensureUserJobMatches(c.env.DB, userId, [id]);

  if (body.dismissed === undefined && body.saved === undefined && body.applied === undefined) {
    return c.json({ error: "No fields to update" }, 400);
  }

  if (body.dismissed !== undefined) {
    if (body.dismissed) {
      await c.env.DB.prepare(
        `INSERT OR IGNORE INTO dismissed_jobs (user_id, job_id, dismissed_at)
         VALUES (?, ?, ?)`
      ).bind(userId, id, new Date().toISOString()).run();
    } else {
      await c.env.DB.prepare(
        `DELETE FROM dismissed_jobs WHERE user_id = ? AND job_id = ?`
      ).bind(userId, id).run();
    }
    await recordProductEvent(c.env.DB, {
      userId,
      sessionId: c.get("sessionId"),
      name: body.dismissed ? "job_dismissed" : "job_restored",
      entityType: "job",
      entityId: id,
    }).catch(() => undefined);
  }

  if (body.saved !== undefined) {
    if (body.saved) {
      await legacySaveJob(c.env.DB, userId, id);
    } else {
      await legacyUnsaveJob(c.env.DB, userId, id);
    }
    await recordProductEvent(c.env.DB, {
      userId,
      sessionId: c.get("sessionId"),
      name: body.saved ? "job_saved" : "job_unsaved",
      entityType: "job",
      entityId: id,
    }).catch(() => undefined);
  }

  if (body.applied !== undefined) {
    if (body.applied) {
      await legacyMarkApplied(c.env.DB, userId, id);
    } else {
      await legacyUnmarkApplied(c.env.DB, userId, id);
    }
    await recordProductEvent(c.env.DB, {
      userId,
      sessionId: c.get("sessionId"),
      name: body.applied ? "application_added" : "application_removed",
      entityType: "job",
      entityId: id,
    }).catch(() => undefined);
  }

  const updated = await c.env.DB.prepare(
    `SELECT ${JOB_DETAIL_FIELDS}
     FROM jobs j
     JOIN companies c ON j.company_id = c.id
     JOIN job_features jf ON jf.job_id = j.id
     LEFT JOIN user_job_matches us ON us.job_id = j.id AND us.user_id = ?
     WHERE j.id = ? AND j.closed_at IS NULL`
  )
    .bind(userId, userId, userId, userId, id)
    .first<JobListRow>();

  if (!updated) {
    return c.json({ error: "Not found" }, 404);
  }

  return c.json(serializeJob(updated));
});

// Blocking is global, not per-user: the poller skips blocked external_ids, so the
// job never returns from a later poll of the same company.
jobs.delete("/:id/block", requireAdmin, async (c) => {
  const id = await resolveJobId(c.env.DB, c.req.param("id"));

  const job = await c.env.DB.prepare(
    "SELECT id, company_id, external_id, title FROM jobs WHERE id = ?"
  )
    .bind(id)
    .first<{ id: string; company_id: string; external_id: string; title: string }>();

  if (!job) {
    return c.json({ error: "Not found" }, 404);
  }

  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO blocked_jobs (id, company_id, external_id, title, blocked_at)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), job.company_id, job.external_id, job.title, new Date().toISOString())
    .run();

  // Saved applications went with the job when saved jobs were their own table;
  // applications past Saved keep their history, detached from the job.
  await c.env.DB.batch([
    c.env.DB.prepare(
      `DELETE FROM application_events
       WHERE application_id IN (SELECT id FROM applications WHERE job_id = ? AND stage = 'saved')`
    ).bind(id),
    c.env.DB.prepare("DELETE FROM applications WHERE job_id = ? AND stage = 'saved'").bind(id),
    c.env.DB.prepare("DELETE FROM jobs WHERE id = ?").bind(id),
  ]);

  return c.body(null, 204);
});

jobs.get("/saved/list", async (c) => {
  const userId = c.get("userId");
  await ensureUserJobMatches(c.env.DB, userId);
  const result = await c.env.DB.prepare(
    `SELECT ${JOB_LIST_FIELDS}
     FROM jobs j
     JOIN companies c ON j.company_id = c.id
     JOIN job_features jf ON jf.job_id = j.id
     JOIN applications a ON a.job_id = j.id AND a.user_id = ? AND a.stage = 'saved'
     LEFT JOIN user_job_matches us ON us.job_id = j.id AND us.user_id = ?
     WHERE j.closed_at IS NULL
       AND NOT EXISTS (
       SELECT 1 FROM user_blocked_companies ubc
       WHERE ubc.user_id = ? AND ubc.company_id = j.company_id
     )
     ORDER BY datetime(COALESCE(j.posted_at, j.first_seen_at)) DESC, j.first_seen_at DESC`
  ).bind(userId, userId, userId, userId, userId, userId).all<JobListRow>();

  return c.json({ jobs: (result.results ?? []).map(serializeJob) });
});

// Every application past Saved, whatever its stage. Tracker reads stages from
// /applications.
jobs.get("/applied/list", async (c) => {
  const userId = c.get("userId");
  await ensureUserJobMatches(c.env.DB, userId);
  const result = await c.env.DB.prepare(
    `SELECT ${JOB_LIST_FIELDS}
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     JOIN companies c ON j.company_id = c.id
     JOIN job_features jf ON jf.job_id = j.id
     LEFT JOIN user_job_matches us ON us.job_id = j.id AND us.user_id = ?
     WHERE a.user_id = ? AND a.stage != 'saved'
     ORDER BY julianday(a.applied_at) DESC, a.id DESC`
  ).bind(userId, userId, userId, userId, userId).all<JobListRow>();

  return c.json({ jobs: (result.results ?? []).map(serializeJob) });
});

export default jobs;
