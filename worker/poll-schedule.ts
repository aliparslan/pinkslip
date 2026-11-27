import type { CompanyRow } from "./types";

// Poll cadence per tier, shared by the cron cycle, the queue dispatcher, the
// watchdog, and the admin latency view.

export type PollTier = 1 | 2;

/** Tier 1 keeps today's 15-minute cadence; the YC-heavy long tail is hourly. */
export const SOURCE_POLL_INTERVAL_MS: Record<PollTier, number> = {
  1: 15 * 60 * 1000,
  2: 60 * 60 * 1000,
};

/**
 * YC company pages are polled every 12 hours rather than with tier 2. Hourly
 * was about 600 requests an hour to ycombinator.com, and on 2026-11-14 YC
 * began answering nearly all of them with 429. Paced one page at a time, YC
 * lets about 64 through an hour (2026-11-27), so six hours was never met;
 * twelve is what it can carry. YC startups post rarely, and the ones with
 * their own board are read from it instead (docs/poll-failures-2026-11-14.md).
 */
export const YC_SOURCE_TYPE = "yc";
export const YC_POLL_INTERVAL_MS = 12 * 60 * 60 * 1000;

/** The error `YcAdapter` throws when YC rate limits a page. */
export const YC_RATE_LIMITED_ERROR = "YC jobs page 429";

/**
 * YC refuses requests from Cloudflare Workers in short bursts, whatever the
 * zone or User-Agent. On 2026-11-21 a throwaway Worker got 2 of 12 pages back
 * to back, 7 of 12 five seconds apart and 8 of 12 fifteen seconds apart, while
 * a Mac got all 12. So YC pages go out one at a time, this far apart.
 */
export const YC_READ_SPACING_MS = 15 * 1000;

/**
 * A single refusal is noise from the addresses Workers share, so it isn't a
 * failure and pauses nothing. This many refusals in a row means YC is turning
 * everything away, and then no YC page is fetched until YC_RATE_LIMIT_PAUSE_MS
 * after the latest. While a full block holds, each pause ends with a few
 * attempts and, if they're refused, another pause.
 */
export const YC_REFUSALS_BEFORE_PAUSE = 5;
export const YC_RATE_LIMIT_PAUSE_MS = 10 * 60 * 1000;

/** How far back the pause looks for YC's latest answers. */
const YC_PAUSE_LOOKBACK_MS = 3 * YC_RATE_LIMIT_PAUSE_MS;

/** How often a source is due: its tier's cadence, or YC's own. */
export function sourcePollIntervalMs(tier: PollTier, sourceType: string): number {
  return sourceType === YC_SOURCE_TYPE ? YC_POLL_INTERVAL_MS : SOURCE_POLL_INTERVAL_MS[tier];
}

/** Whether a poll's error is YC turning the page away rather than a fault. */
export function isYcRefusal(sourceType: string, error: string | null): boolean {
  return sourceType === YC_SOURCE_TYPE && error === YC_RATE_LIMITED_ERROR;
}

/**
 * Until when YC polls are paused, or null when they aren't: paused once the
 * latest YC_REFUSALS_BEFORE_PAUSE YC polls were all refused. Read from the poll
 * history, so it needs no state of its own.
 */
export async function ycPausedUntil(db: D1Database, now: Date): Promise<Date | null> {
  const rows = await db.prepare(
    `SELECT sp.started_at, sp.error
     FROM source_polls sp
     JOIN companies c ON c.id = sp.company_id
     WHERE sp.started_at >= ?
       AND COALESCE(c.source_type, c.ats_type) = ?
     ORDER BY sp.started_at DESC
     LIMIT ?`
  ).bind(
    new Date(now.getTime() - YC_PAUSE_LOOKBACK_MS).toISOString(),
    YC_SOURCE_TYPE,
    YC_REFUSALS_BEFORE_PAUSE
  ).all<{ started_at: string; error: string | null }>();
  const latest = rows.results ?? [];
  if (latest.length < YC_REFUSALS_BEFORE_PAUSE) return null;
  if (!latest.every((poll) => poll.error === YC_RATE_LIMITED_ERROR)) return null;
  const until = new Date(Date.parse(latest[0]!.started_at) + YC_RATE_LIMIT_PAUSE_MS);
  return until > now ? until : null;
}

export function queuedPollingTiers(value: string | undefined): Set<PollTier> {
  const tiers = new Set<PollTier>();
  for (const part of (value ?? "").split(",")) {
    const tier = Number(part.trim());
    if (tier === 1 || tier === 2) tiers.add(tier);
  }
  return tiers;
}

export function sourcePollRecord(
  db: D1Database,
  args: {
    company: Pick<CompanyRow, "id" | "last_polled_at">;
    tier: number;
    mode: "cron" | "queue";
    startedAt: string;
    finishedAt: string;
    newJobs: number;
    error: string | null;
  }
): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO source_polls (
       id, company_id, poll_tier, mode, status, previous_polled_at,
       started_at, finished_at, new_jobs, error
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    crypto.randomUUID(),
    args.company.id,
    args.tier,
    args.mode,
    args.error === null ? "ok" : "error",
    args.company.last_polled_at,
    args.startedAt,
    args.finishedAt,
    args.newJobs,
    args.error?.slice(0, 1000) ?? null
  );
}
