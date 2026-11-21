import { notifyAdminsOfQuarantinedSources } from "./admin-alerts";
import { sourceDecisionRecorder } from "./classification-shadow";
import { loadCustomTitles } from "./job-scope";
import { requestNotificationRun } from "./notification-queue";
import { companyPollOutcome, pollCompany, QUARANTINE_RETRY_MS } from "./poller";
import {
  isYcRefusal,
  queuedPollingTiers,
  SOURCE_POLL_INTERVAL_MS,
  sourcePollRecord,
  YC_POLL_INTERVAL_MS,
  YC_READ_SPACING_MS,
  YC_SOURCE_TYPE,
  ycPausedUntil,
  type PollTier,
} from "./poll-schedule";
import type { CompanyRow, Env } from "./types";

// ─── Queue-based source polling ──────────────────────────────────────────────
//
// A once-a-minute cron claims sources whose tier cadence has elapsed and sends
// each to a queue. Every source then polls in its own consumer invocation with
// a fresh CPU, memory, and subrequest budget, instead of all of them sharing
// one cron invocation. Tiers move onto the queue individually through
// QUEUE_POLLING_TIERS, and the cron cycle skips exactly those tiers, so the two
// paths never poll the same source.

export const SOURCE_DISPATCH_CRON_SCHEDULE = "* * * * *";

/**
 * The dispatcher only runs once a minute, so a source due at 12:15:30 would
 * otherwise wait until 12:16 and its cadence would drift a minute late every
 * cycle. Treating it as due one tick early keeps polls at or under the cadence.
 */
const DISPATCH_TICK_MS = 60 * 1000;

/**
 * Per-tick ceilings spread a cold start (every source due at once) across a
 * few minutes instead of firing hundreds of polls at shared ATS hosts in the
 * same second. The ceiling is twice the tier's steady-state need, so the
 * catalog can grow without a tier quietly falling behind its cadence.
 */
export const SOURCE_DISPATCH_HEADROOM = 2;
const SOURCE_DISPATCH_MIN_PER_TICK = 10;

export function dispatchLimitPerTick(tier: PollTier, pollableSources: number): number {
  const cadenceTicks = SOURCE_POLL_INTERVAL_MS[tier] / DISPATCH_TICK_MS;
  return Math.max(
    SOURCE_DISPATCH_MIN_PER_TICK,
    Math.ceil((pollableSources / cadenceTicks) * SOURCE_DISPATCH_HEADROOM)
  );
}

/** YC pages per dispatcher tick, so one goes out every YC_READ_SPACING_MS. */
export const YC_READS_PER_TICK = DISPATCH_TICK_MS / YC_READ_SPACING_MS;

async function pollableSourceCount(db: D1Database, tier: PollTier): Promise<number> {
  const row = await db.prepare(
    `SELECT COUNT(*) AS count
     FROM companies
     WHERE enabled = 1
       AND COALESCE(source_type, ats_type) NOT IN ('custom', ?)
       AND COALESCE(poll_tier, 1) = ?`
  ).bind(YC_SOURCE_TYPE, tier).first<{ count: number }>();
  return row?.count ?? 0;
}

/**
 * A consumer invocation can run for at most 15 minutes of wall time. A claim
 * older than that belongs to a poll that died without reporting back, so the
 * source becomes claimable again rather than going dark.
 */
export const SOURCE_POLL_CLAIM_TTL_MS = 20 * 60 * 1000;

export const SOURCE_POLL_PRIORITY_QUEUE_NAME = "pinkslip-source-poll-priority";
export const SOURCE_POLL_QUEUE_NAME = "pinkslip-source-poll";

export interface SourcePollMessage {
  companyId: string;
  tier: PollTier;
  /** Must equal companies.poll_claimed_at for the consumer to poll. */
  claimedAt: string;
}

/**
 * Atomically claims up to `limit` due sources in one tier. The claim and the
 * due check happen in a single UPDATE so two overlapping dispatcher ticks can
 * never both enqueue the same source. YC is claimed separately, a few pages a
 * tick (claimDueYcSources).
 */
export async function claimDueSources(
  db: D1Database,
  tier: PollTier,
  now: Date,
  limit?: number
): Promise<Array<{ id: string; poll_claimed_at: string }>> {
  const tickLimit = limit ?? dispatchLimitPerTick(tier, await pollableSourceCount(db, tier));
  const dueBefore = new Date(
    now.getTime() - SOURCE_POLL_INTERVAL_MS[tier] + DISPATCH_TICK_MS
  ).toISOString();
  return claim(db, {
    tier,
    now,
    sourceTest: "COALESCE(source_type, ats_type) NOT IN ('custom', ?)",
    dueBefore,
    limit: tickLimit,
  });
}

/**
 * Claims up to `limit` due YC pages in one tier, unless YC is paused. YC keeps
 * its own six-hour cadence. A page YC refused keeps its old last_polled_at
 * (pollQueuedSource), so it stays first in line for the next tick.
 */
export async function claimDueYcSources(
  db: D1Database,
  tier: PollTier,
  now: Date,
  limit = YC_READS_PER_TICK
): Promise<Array<{ id: string; poll_claimed_at: string }>> {
  if (limit <= 0 || (await ycPausedUntil(db, now)) !== null) return [];
  return claim(db, {
    tier,
    now,
    sourceTest: "COALESCE(source_type, ats_type) = ?",
    dueBefore: new Date(now.getTime() - YC_POLL_INTERVAL_MS + DISPATCH_TICK_MS).toISOString(),
    limit,
  });
}

async function claim(
  db: D1Database,
  args: { tier: PollTier; now: Date; sourceTest: string; dueBefore: string; limit: number }
): Promise<Array<{ id: string; poll_claimed_at: string }>> {
  const { now } = args;
  // Quarantined sources keep the existing one-retry-a-day backoff.
  const quarantineRetryBefore = new Date(now.getTime() - QUARANTINE_RETRY_MS).toISOString();
  const claimExpiredBefore = new Date(now.getTime() - SOURCE_POLL_CLAIM_TTL_MS).toISOString();
  const result = await db.prepare(
    `UPDATE companies
     SET poll_claimed_at = ?
     WHERE id IN (
       SELECT id
       FROM companies
       WHERE enabled = 1
         AND ${args.sourceTest}
         AND COALESCE(poll_tier, 1) = ?
         AND (poll_claimed_at IS NULL OR poll_claimed_at < ?)
         AND (
           last_polled_at IS NULL
           OR (quarantined_at IS NULL AND last_polled_at < ?)
           OR (quarantined_at IS NOT NULL AND last_polled_at < ?)
         )
       ORDER BY datetime(COALESCE(last_polled_at, added_at)) ASC, added_at ASC
       LIMIT ?
     )
     RETURNING id, poll_claimed_at`
  ).bind(
    now.toISOString(),
    YC_SOURCE_TYPE,
    args.tier,
    claimExpiredBefore,
    args.dueBefore,
    quarantineRetryBefore,
    args.limit
  ).all<{ id: string; poll_claimed_at: string }>();
  return result.results ?? [];
}

export interface SourceDispatchResult {
  tier: PollTier;
  dispatched: number;
}

export async function dispatchDueSources(
  env: Env,
  now = new Date()
): Promise<SourceDispatchResult[]> {
  const results: SourceDispatchResult[] = [];
  // One budget of YC pages per tick, whichever tiers they sit in.
  let ycBudget = YC_READS_PER_TICK;
  for (const tier of queuedPollingTiers(env.QUEUE_POLLING_TIERS)) {
    const queue = tier === 1 ? env.SOURCE_POLL_PRIORITY_QUEUE : env.SOURCE_POLL_QUEUE;
    if (!queue) {
      throw new Error(`Polling tier ${tier} is queued but its queue binding is missing`);
    }

    const sources = await claimDueSources(env.DB, tier, now);
    const ycSent = YC_READS_PER_TICK - ycBudget;
    const yc = await claimDueYcSources(env.DB, tier, now, ycBudget);
    ycBudget -= yc.length;
    const claimed = [...sources, ...yc];
    if (claimed.length === 0) {
      results.push({ tier, dispatched: 0 });
      continue;
    }

    const message = (row: { id: string; poll_claimed_at: string }) => ({
      companyId: row.id,
      tier,
      claimedAt: row.poll_claimed_at,
    } satisfies SourcePollMessage);
    try {
      await queue.sendBatch([
        ...sources.map((row) => ({ body: message(row) })),
        // Spaced through the minute, so YC sees one page at a time.
        ...yc.map((row, index) => {
          const slot = ycSent + index;
          return { body: message(row), ...(slot > 0 ? { delaySeconds: (slot * YC_READ_SPACING_MS) / 1000 } : {}) };
        }),
      ]);
    } catch (error) {
      // Release the claims so the next tick retries immediately instead of
      // waiting out the claim TTL.
      await releaseClaims(env.DB, claimed);
      throw error;
    }
    results.push({ tier, dispatched: claimed.length });
  }
  return results;
}

async function releaseClaims(
  db: D1Database,
  claimed: Array<{ id: string; poll_claimed_at: string }>
): Promise<void> {
  await db.batch(claimed.map((row) =>
    db.prepare(
      "UPDATE companies SET poll_claimed_at = NULL WHERE id = ? AND poll_claimed_at = ?"
    ).bind(row.id, row.poll_claimed_at)
  )).catch(() => undefined);
}

export interface SourcePollDependencies {
  poll: typeof pollCompany;
  loadCustomTitles: typeof loadCustomTitles;
  decisionRecorder: typeof sourceDecisionRecorder;
  notifyAdmins: typeof notifyAdminsOfQuarantinedSources;
  /** Called after a poll persists new jobs for an enabled source. */
  onNewJobs: (env: Env, count: number) => Promise<void>;
}

const sourcePollDependencies: SourcePollDependencies = {
  poll: pollCompany,
  loadCustomTitles,
  decisionRecorder: sourceDecisionRecorder,
  notifyAdmins: notifyAdminsOfQuarantinedSources,
  onNewJobs: requestNotificationRun,
};

export type SourcePollResult =
  | { status: "polled"; newJobs: number; error: string | null }
  | { status: "skipped"; reason: "missing" | "stale_claim" | "not_queued" | "rate_limited" };

/**
 * Polls one claimed source. Adapter failures are recorded through the shared
 * quarantine logic and the message is still acknowledged: a queue retry would
 * only hammer a broken board, and the source's next cadence retries it anyway.
 * Only infrastructure failures (D1 writes) propagate, so the queue retries.
 */
export async function pollQueuedSource(
  env: Env,
  message: SourcePollMessage,
  dependencies: SourcePollDependencies = sourcePollDependencies,
  now = () => new Date()
): Promise<SourcePollResult> {
  const db = env.DB;
  const company = await db.prepare("SELECT * FROM companies WHERE id = ?")
    .bind(message.companyId)
    .first<CompanyRow>();
  if (!company) return { status: "skipped", reason: "missing" };
  // A redelivered message, or one whose claim expired and was re-issued,
  // must not poll the same source twice.
  if (company.poll_claimed_at !== message.claimedAt) {
    return { status: "skipped", reason: "stale_claim" };
  }

  const tier = (company.poll_tier ?? 1) as PollTier;
  if (company.enabled !== 1 || !queuedPollingTiers(env.QUEUE_POLLING_TIERS).has(tier)) {
    // Disabled, or the tier moved back to the cron path since dispatch.
    await db.prepare(
      "UPDATE companies SET poll_claimed_at = NULL WHERE id = ? AND poll_claimed_at = ?"
    ).bind(company.id, message.claimedAt).run();
    return { status: "skipped", reason: "not_queued" };
  }

  // A YC page queued before a rate-limit pause began waits for the pause to
  // end instead of adding to it. last_polled_at stays put, so it is due again
  // as soon as the pause lifts.
  if (
    (company.source_type ?? company.ats_type) === YC_SOURCE_TYPE
    && (await ycPausedUntil(db, now())) !== null
  ) {
    await db.prepare(
      "UPDATE companies SET poll_claimed_at = NULL WHERE id = ? AND poll_claimed_at = ?"
    ).bind(company.id, message.claimedAt).run();
    return { status: "skipped", reason: "rate_limited" };
  }

  const startedAt = now().toISOString();
  const customTitles = await dependencies.loadCustomTitles(db);
  // Same classification audit and shadow sampling as the cron cycle, so
  // moving a tier onto the queue does not silently stop collecting decisions.
  const recordDecisions = await dependencies.decisionRecorder(
    db,
    env.JOB_CLASSIFICATION_AUDIT === "true" || env.JOB_CLASSIFICATION_SHADOW === "true",
    env.JOB_CLASSIFICATION_SHADOW === "true"
  );
  const result = await dependencies.poll(company, db, customTitles, {
    compactReturnMetadata: true,
    recordDecisions,
    admitLocationRulings: env.JEV_LOCATION_RULINGS === "true",
  }).then(
    (value): PromiseSettledResult<Awaited<ReturnType<typeof pollCompany>>> =>
      ({ status: "fulfilled", value }),
    (reason): PromiseSettledResult<Awaited<ReturnType<typeof pollCompany>>> =>
      ({ status: "rejected", reason })
  );
  const newJobs = result.status === "fulfilled" ? result.value.length : 0;

  // YC turning a page away says nothing about the company. The poll is logged
  // (the pause reads it), but the failure streak, status and last_polled_at
  // stay as they were, so the page is first in line next tick and a refusal
  // never quarantines anything. No previous_polled_at either: it isn't a gap.
  const refusal = result.status === "rejected"
    ? (result.reason instanceof Error ? result.reason.message : String(result.reason))
    : null;
  if (isYcRefusal(company.source_type ?? company.ats_type, refusal)) {
    await db.batch([
      db.prepare(
        "UPDATE companies SET poll_claimed_at = NULL WHERE id = ? AND poll_claimed_at = ?"
      ).bind(company.id, message.claimedAt),
      sourcePollRecord(db, {
        company: { id: company.id, last_polled_at: null },
        tier,
        mode: "queue",
        startedAt,
        finishedAt: now().toISOString(),
        newJobs: 0,
        error: refusal,
      }),
    ]);
    return { status: "polled", newJobs: 0, error: refusal };
  }

  // last_polled_at records when the poll started, so cadence is measured
  // start-to-start regardless of how long a large board takes.
  const outcome = companyPollOutcome(db, company, result, startedAt);

  await db.batch([
    outcome.statement,
    db.prepare(
      "UPDATE companies SET poll_claimed_at = NULL WHERE id = ? AND poll_claimed_at = ?"
    ).bind(company.id, message.claimedAt),
    sourcePollRecord(db, {
      company,
      tier,
      mode: "queue",
      startedAt,
      finishedAt: now().toISOString(),
      newJobs,
      error: outcome.error,
    }),
  ]);

  if (outcome.newlyQuarantined) {
    // Alerting must never fail the poll it reports on.
    await (async () => {
      const total = await db.prepare(
        "SELECT COUNT(*) AS count FROM companies WHERE quarantined_at IS NOT NULL"
      ).first<{ count: number }>();
      await dependencies.notifyAdmins(
        db,
        env,
        [outcome.newlyQuarantined!],
        total?.count ?? 1
      );
    })().catch((error) => {
      console.error("Quarantine alert failed:", error instanceof Error ? error.message : String(error));
    });
  }

  if (newJobs > 0) {
    await dependencies.onNewJobs(env, newJobs).catch((error) => {
      // The notification cron still drains the backlog; this only costs speed.
      console.error("New-job notification trigger failed:", error instanceof Error ? error.message : String(error));
    });
  }

  return { status: "polled", newJobs, error: outcome.error };
}

export async function handleSourcePollBatch(
  batch: MessageBatch<SourcePollMessage>,
  env: Env,
  dependencies: SourcePollDependencies = sourcePollDependencies
): Promise<void> {
  for (const message of batch.messages) {
    try {
      const result = await pollQueuedSource(env, message.body, dependencies);
      if (result.status === "polled") {
        console.log(
          `Source poll ${message.body.companyId} (tier ${message.body.tier}): `
          + (result.error ? `error ${result.error}` : `${result.newJobs} new`)
        );
      }
      message.ack();
    } catch (error) {
      console.error(
        `Source poll ${message.body.companyId} failed to record:`,
        error instanceof Error ? error.message : String(error)
      );
      message.retry();
    }
  }
}
