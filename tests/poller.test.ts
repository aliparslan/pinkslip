import { afterEach, describe, it, expect, spyOn } from "bun:test";
import { readdirSync } from "node:fs";
import {
  companyPollOutcome,
  diffJobs,
  EMPTY_SNAPSHOT_SETTLE_MS,
  fetchPollingSnapshot,
  isSettledEmptySnapshot,
  isTrustworthyJobSnapshot,
  mergeListingContent,
  NEW_JOB_HYDRATION_CHECKPOINT_SIZE,
  NEW_JOB_HYDRATION_LIMIT_PER_COMPANY,
  nextQuarantineState,
  pollCompany,
  NOTIFICATION_CRON_SCHEDULE,
  NOTIFICATION_MATCH_CHECKPOINT_SIZE,
  processNotificationMatchBacklog,
  processDiscoveredJobCheckpoints,
  QUARANTINE_AFTER_FAILURES,
  rotateDiscoveredJobsForPoll,
  runWithConcurrency,
  shouldQueueNotificationsForCompany,
  SOURCE_JOB_INSPECTION_POLICY_VERSION,
  unresolvedJobReferences,
  type NewJobMeta,
  type NotificationBacklogDependencies,
} from "@worker/poller";
import { isCurrentJobScopeListing } from "@worker/job-scope";
import { scheduledCycle } from "@worker/index";
import { buildSourceAlertPayload } from "@worker/admin-alerts";
import type { JobListing, JobReference } from "@worker/adapters/types";
import type { ATSAdapter } from "@worker/adapters/types";
import type { CompanyRow } from "@worker/types";
import { sqliteD1 } from "./sqlite-d1";

/** One reading of the clock for every job built here: two jobs meant to be
 * equal differed by a millisecond now and then. */
const POSTED_AT = new Date().toISOString();

function makeJob(externalId: string, overrides: Partial<JobListing> = {}): JobListing {
  return {
    externalId,
    title: "Software Engineer",
    url: `https://example.com/jobs/${externalId}`,
    location: "Remote",
    department: "Engineering",
    postedAt: POSTED_AT,
    description: null,
    salary: null,
    ...overrides,
  };
}

describe("diffJobs", () => {
  it("returns only jobs whose externalId is not in existingExternalIds", () => {
    const fetched: JobListing[] = [
      makeJob("job-1"),
      makeJob("job-2"),
      makeJob("job-3"),
    ];
    const existingIds = new Set<string>(["job-1"]);

    const result = diffJobs(fetched, existingIds);

    expect(result).toHaveLength(2);
    expect(result.map((j) => j.externalId)).toEqual(
      expect.arrayContaining(["job-2", "job-3"])
    );
    expect(result.map((j) => j.externalId)).not.toContain("job-1");
  });

  it("returns all fetched jobs when existing set is empty", () => {
    const fetched: JobListing[] = [
      makeJob("new-1"),
      makeJob("new-2"),
    ];
    const existingIds = new Set<string>();

    const result = diffJobs(fetched, existingIds);

    expect(result).toHaveLength(2);
    expect(result.map((j) => j.externalId)).toEqual(
      expect.arrayContaining(["new-1", "new-2"])
    );
  });

  it("returns empty array when all fetched jobs are already in existingExternalIds", () => {
    const fetched: JobListing[] = [
      makeJob("known-1"),
      makeJob("known-2"),
    ];
    const existingIds = new Set<string>(["known-1", "known-2"]);

    const result = diffJobs(fetched, existingIds);

    expect(result).toHaveLength(0);
    expect(result).toEqual([]);
  });

  it("returns empty array when fetched list is empty", () => {
    const result = diffJobs([], new Set(["existing-1"]));
    expect(result).toHaveLength(0);
  });
});

describe("initial source notification policy", () => {
  it("suppresses disabled-source backfills and starts after enablement", () => {
    expect(shouldQueueNotificationsForCompany({ enabled: 0 })).toBe(false);
    expect(shouldQueueNotificationsForCompany({ enabled: 1 })).toBe(true);
  });
});

describe("poll reopening scope", () => {
  it("keeps old software roles reopenable while rejecting filtered research roles", () => {
    const old = "2025-01-01T00:00:00.000Z";
    expect(isCurrentJobScopeListing(makeJob("swe", {
      title: "Software Engineer",
      location: "New York, NY",
      postedAt: old,
    }))).toBe(true);
    expect(isCurrentJobScopeListing(makeJob("research", {
      title: "Bloomberg Intelligence - Credit Research Analyst",
      location: "New York, NY",
      postedAt: old,
    }))).toBe(false);
  });
});

describe("isTrustworthyJobSnapshot", () => {
  it("does not trust an empty response for an established board", () => {
    expect(isTrustworthyJobSnapshot(0, 40)).toBe(false);
    expect(isTrustworthyJobSnapshot(0, 1)).toBe(false);
    expect(isTrustworthyJobSnapshot(0, 0)).toBe(true);
  });

  it("still rejects a suspiciously truncated non-empty snapshot", () => {
    expect(isTrustworthyJobSnapshot(3, 40)).toBe(false);
    expect(isTrustworthyJobSnapshot(20, 40)).toBe(true);
  });
});

describe("fetchPollingSnapshot", () => {
  const content = async () => ({ description: null, salary: null });

  it("uses a bounded discovery feed without marking it authoritative", async () => {
    let fullFetches = 0;
    const adapter: ATSAdapter = {
      name: "large-board",
      fetchDiscoveryJobs: async () => [makeJob("newest")],
      fetchJobs: async () => {
        fullFetches += 1;
        return [makeJob("full")];
      },
      fetchJobContent: content,
    };

    expect(await fetchPollingSnapshot(adapter, "board")).toEqual({
      jobs: [makeJob("newest")],
      complete: false,
    });
    expect(fullFetches).toBe(0);
  });

  it("tidies stray and doubled spaces out of titles", async () => {
    const adapter: ATSAdapter = {
      name: "spacey-board",
      fetchJobs: async () => [{ ...makeJob("a"), title: " Intermediate  Fullstack Engineer,\tSubscription Lifecycle " }, makeJob("b")],
      fetchJobContent: content,
    };
    const { jobs } = await fetchPollingSnapshot(adapter, "board");
    expect(jobs.map((job) => job.title)).toEqual(["Intermediate Fullstack Engineer, Subscription Lifecycle", makeJob("b").title]);
  });

  it("keeps normal adapter snapshots authoritative", async () => {
    const adapter: ATSAdapter = {
      name: "small-board",
      fetchJobs: async () => [makeJob("full")],
      fetchJobContent: content,
    };

    expect(await fetchPollingSnapshot(adapter, "board")).toEqual({
      jobs: [makeJob("full")],
      complete: true,
    });
  });

  it("passes on a reader's word that its snapshot left postings out", async () => {
    let fullFetches = 0;
    const snapshot = { jobs: [makeJob("whole")], complete: false };
    const adapter: ATSAdapter = {
      name: "patchy-board",
      fetchJobs: async () => {
        fullFetches += 1;
        return [];
      },
      fetchJobsSnapshot: async () => snapshot,
      fetchJobContent: content,
    };

    expect(await fetchPollingSnapshot(adapter, "board")).toEqual({ jobs: [makeJob("whole")], complete: false });
    snapshot.complete = true;
    expect(await fetchPollingSnapshot(adapter, "board", "complete")).toEqual({ jobs: [makeJob("whole")], complete: true });
    expect(fullFetches).toBe(0);
  });

  it("uses the authoritative full feed only when explicitly requested", async () => {
    let discoveryFetches = 0;
    const adapter: ATSAdapter = {
      name: "large-board",
      fetchDiscoveryJobs: async () => {
        discoveryFetches += 1;
        return [makeJob("newest")];
      },
      fetchJobs: async () => [makeJob("full")],
      fetchJobContent: content,
    };

    expect(await fetchPollingSnapshot(adapter, "board", "complete")).toEqual({
      jobs: [makeJob("full")],
      complete: true,
    });
    expect(discoveryFetches).toBe(0);
  });
});

describe("mergeListingContent", () => {
  it("uses detail fields without erasing list metadata when detail omits a value", () => {
    const listing = makeJob("job-1", {
      location: "2 US locations",
      postedAt: null,
      salary: "$100K-$120K",
    });
    expect(mergeListingContent(listing, {
      description: "At least 2 years of experience.",
      salary: null,
      location: "San Francisco, CA",
      postedAt: "2026-07-20T00:00:00.000Z",
    })).toMatchObject({
      description: "At least 2 years of experience.",
      salary: "$100K-$120K",
      location: "San Francisco, CA",
      postedAt: "2026-07-20T00:00:00.000Z",
    });
  });
});

describe("runWithConcurrency", () => {
  it("preserves input order while limiting concurrency", async () => {
    const started: number[] = [];
    const finished: number[] = [];
    let active = 0;
    let maxActive = 0;

    const results = await runWithConcurrency([1, 2, 3, 4], 2, async (item) => {
      started.push(item);
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, item % 2 === 0 ? 5 : 1));
      active--;
      finished.push(item);
      return item * 2;
    });

    expect(maxActive).toBeLessThanOrEqual(2);
    expect(started).toHaveLength(4);
    expect(finished).toHaveLength(4);
    expect(results).toEqual([
      { status: "fulfilled", value: 2 },
      { status: "fulfilled", value: 4 },
      { status: "fulfilled", value: 6 },
      { status: "fulfilled", value: 8 },
    ]);
  });
});

describe("processDiscoveredJobCheckpoints", () => {
  function metadataFor(jobs: JobListing[]): NewJobMeta[] {
    return jobs.map((listing) => ({
      company: "Example",
      title: listing.title,
      jobId: `stored-${listing.externalId}`,
      listing,
    }));
  }

  it("caps detail hydration per company and leaves overflow for a later poll", async () => {
    const discovered = Array.from(
      { length: NEW_JOB_HYDRATION_LIMIT_PER_COMPANY + 3 },
      (_, index) => makeJob(`job-${index}`)
    );
    const hydrated: string[] = [];
    const persisted: string[] = [];
    const dependencies = {
      hydrate: async (job: JobListing) => {
        hydrated.push(job.externalId);
        return { ...job, description: "Build reliable systems." };
      },
      accept: () => true,
      persist: async (jobs: JobListing[]) => {
        persisted.push(...jobs.map((job) => job.externalId));
        return metadataFor(jobs);
      },
    };

    const first = await processDiscoveredJobCheckpoints(discovered, dependencies);
    expect(first).toHaveLength(NEW_JOB_HYDRATION_LIMIT_PER_COMPANY);
    expect(hydrated).toHaveLength(NEW_JOB_HYDRATION_LIMIT_PER_COMPANY);
    expect(persisted).toEqual(hydrated);
    expect(hydrated).not.toContain(`job-${NEW_JOB_HYDRATION_LIMIT_PER_COMPANY}`);

    const overflow = discovered.slice(NEW_JOB_HYDRATION_LIMIT_PER_COMPANY);
    const second = await processDiscoveredJobCheckpoints(overflow, dependencies);
    expect(second).toHaveLength(3);
    expect(hydrated.slice(-3)).toEqual(overflow.map((job) => job.externalId));
  });

  it("allows an explicit, still-bounded initial catalog backfill", async () => {
    const discovered = Array.from(
      { length: NEW_JOB_HYDRATION_LIMIT_PER_COMPANY + 5 },
      (_, index) => makeJob(`backfill-${index}`)
    );
    const hydrated: string[] = [];
    const returned = await processDiscoveredJobCheckpoints(discovered, {
      hydrate: async (job) => {
        hydrated.push(job.externalId);
        return { ...job, description: "Build reliable systems." };
      },
      accept: () => true,
      persist: async (jobs) => metadataFor(jobs),
    }, {
      limit: discovered.length,
      limitCeiling: discovered.length,
    });

    expect(returned).toHaveLength(discovered.length);
    expect(hydrated).toEqual(discovered.map((job) => job.externalId));
  });

  it("hydrates lightweight manifest references without placeholder metadata", async () => {
    const references: JobReference[] = ["101", "202"].map((externalId) => ({
      externalId,
      url: `https://example.com/jobs/${externalId}`,
    }));
    const hydrated: string[] = [];
    const returned = await processDiscoveredJobCheckpoints(references, {
      hydrate: async (reference) => {
        hydrated.push(reference.externalId);
        return makeJob(reference.externalId, {
          url: reference.url,
          description: "Build reliable systems.",
        });
      },
      accept: () => true,
      persist: async (jobs) => metadataFor(jobs),
    });

    expect(hydrated).toEqual(["101", "202"]);
    expect(returned.map((job) => job.listing.externalId)).toEqual(hydrated);
  });

  it("persists checkpoints before continuing and compacts cron return metadata", async () => {
    const discovered = Array.from({ length: 9 }, (_, index) => makeJob(`job-${index}`));
    const persistBatches: string[][] = [];
    const returned = await processDiscoveredJobCheckpoints(discovered, {
      hydrate: async (job) => ({ ...job, description: `Large description for ${job.externalId}` }),
      accept: () => true,
      persist: async (jobs) => {
        persistBatches.push(jobs.map((job) => job.externalId));
        return metadataFor(jobs);
      },
    }, { compactReturnMetadata: true });

    expect(persistBatches.map((batch) => batch.length)).toEqual([
      NEW_JOB_HYDRATION_CHECKPOINT_SIZE,
      NEW_JOB_HYDRATION_CHECKPOINT_SIZE,
      1,
    ]);
    expect(returned.map((job) => job.listing.externalId))
      .toEqual(discovered.map((job) => job.externalId));
    expect(returned.every((job) => job.listing.description === null)).toBe(true);
  });

  it("continues later checkpoints when individual detail hydration fails", async () => {
    const discovered = Array.from({ length: 9 }, (_, index) => makeJob(`job-${index}`));
    const persisted: string[] = [];
    const returned = await processDiscoveredJobCheckpoints(discovered, {
      hydrate: async (job) => {
        if (job.externalId === "job-1" || job.externalId === "job-5") {
          throw new Error("temporary detail failure");
        }
        return { ...job, description: "Build reliable systems." };
      },
      accept: () => true,
      persist: async (jobs) => {
        persisted.push(...jobs.map((job) => job.externalId));
        return metadataFor(jobs);
      },
    });

    expect(persisted).toEqual([
      "job-0", "job-2", "job-3",
      "job-4", "job-6", "job-7",
      "job-8",
    ]);
    expect(returned.map((job) => job.listing.externalId)).toEqual(persisted);
  });

  it("checkpoints successful accepted and rejected references but leaves failures retryable", async () => {
    const references: JobReference[] = ["accepted", "filtered", "failed"].map(
      (externalId) => ({
        externalId,
        url: `https://example.com/jobs/${externalId}`,
      })
    );
    const events: string[] = [];
    const resolved: string[] = [];
    const returned = await processDiscoveredJobCheckpoints(references, {
      hydrate: async (reference) => {
        if (reference.externalId === "failed") {
          throw new Error("temporary detail failure");
        }
        return makeJob(reference.externalId, {
          description: reference.externalId === "accepted"
            ? "Build reliable systems."
            : null,
        });
      },
      accept: (job) => Boolean(job.description),
      persist: async (jobs) => {
        events.push("persist");
        return metadataFor(jobs);
      },
      afterCheckpoint: async (outcomes) => {
        events.push("checkpoint");
        resolved.push(...outcomes.flatMap(({ discovered, result }) =>
          result.status === "fulfilled" ? [discovered.externalId] : []
        ));
        expect(outcomes.map((outcome) => outcome.accepted)).toEqual([
          true,
          false,
          false,
        ]);
      },
    });

    expect(events).toEqual(["persist", "checkpoint"]);
    expect(resolved).toEqual(["accepted", "filtered"]);
    expect(returned.map((job) => job.listing.externalId)).toEqual(["accepted"]);
  });

  it("does not checkpoint references when accepted-row persistence fails", async () => {
    let checkpointed = false;
    await expect(processDiscoveredJobCheckpoints([
      { externalId: "new", url: "https://example.com/jobs/new" },
    ], {
      hydrate: async (reference) => makeJob(reference.externalId, {
        description: "Build reliable systems.",
      }),
      accept: () => true,
      persist: async () => {
        throw new Error("database unavailable");
      },
      afterCheckpoint: async () => {
        checkpointed = true;
      },
    })).rejects.toThrow("database unavailable");
    expect(checkpointed).toBe(false);
  });

  it("rotates later valid jobs into the cap across polls when early details stay rejected", async () => {
    const sourceJobs = Array.from({ length: 45 }, (_, index) => makeJob(`job-${index}`));
    const permanentlyRejected = new Set(
      sourceJobs.slice(0, NEW_JOB_HYDRATION_LIMIT_PER_COMPANY)
        .map((job) => job.externalId)
    );
    const persisted = new Set<string>();
    let previousPoll = "2026-08-28T12:00:00.000Z";

    for (let poll = 0; poll < 6; poll += 1) {
      const discovered = sourceJobs.filter((job) => !persisted.has(job.externalId));
      const hydrationOrder = rotateDiscoveredJobsForPoll(discovered, previousPoll);
      await processDiscoveredJobCheckpoints(hydrationOrder, {
        hydrate: async (job) => ({ ...job, description: "Build reliable systems." }),
        accept: (job) => !permanentlyRejected.has(job.externalId),
        persist: async (jobs) => {
          jobs.forEach((job) => persisted.add(job.externalId));
          return metadataFor(jobs);
        },
      });
      previousPoll = new Date(
        Date.parse(previousPoll) + 15 * 60 * 1000
      ).toISOString();
    }

    expect([...persisted].sort()).toEqual(
      sourceJobs.slice(NEW_JOB_HYDRATION_LIMIT_PER_COMPANY)
        .map((job) => job.externalId)
        .sort()
    );
  });
});

describe("unresolvedJobReferences", () => {
  it("hydrates only new or URL-changed identities", () => {
    const references: JobReference[] = [
      { externalId: "stable", url: "https://example.com/jobs/stable" },
      { externalId: "changed", url: "https://example.com/jobs/changed-v2" },
      { externalId: "existing", url: "https://example.com/jobs/existing" },
      { externalId: "blocked", url: "https://example.com/jobs/blocked" },
      { externalId: "new", url: "https://example.com/jobs/new" },
    ];
    const resolved = new Map([
      ["stable", "https://example.com/jobs/stable"],
      ["changed", "https://example.com/jobs/changed-v1"],
    ]);

    expect(unresolvedJobReferences(
      references,
      resolved,
      new Set(["existing"]),
      new Set(["blocked"])
    ).map((reference) => reference.externalId)).toEqual(["changed", "new"]);
  });

  it("rehydrates a reference once when its inspection policy is stale", () => {
    const references: JobReference[] = [
      { externalId: "stale", url: "https://example.com/jobs/stale" },
      { externalId: "current", url: "https://example.com/jobs/current" },
      { externalId: "existing", url: "https://example.com/jobs/existing" },
    ];
    const urls = new Map(references.map((reference) => [
      reference.externalId,
      reference.url,
    ]));
    const policies = new Map([
      ["stale", SOURCE_JOB_INSPECTION_POLICY_VERSION - 1],
      ["current", SOURCE_JOB_INSPECTION_POLICY_VERSION],
      ["existing", SOURCE_JOB_INSPECTION_POLICY_VERSION - 1],
    ]);

    expect(unresolvedJobReferences(
      references,
      urls,
      new Set(["existing"]),
      new Set(),
      policies
    ).map((reference) => reference.externalId)).toEqual(["stale"]);
  });
});

describe("nextQuarantineState", () => {
  const NOW = "2026-07-27T12:00:00.000Z";

  it("does not quarantine a transient blip", () => {
    // 46 of 221 sources fail permanently, but timeouts and 502s happen to
    // healthy ones too — those must not be taken out of rotation.
    expect(nextQuarantineState(0, null, NOW)).toEqual({ failureCount: 1, quarantinedAt: null });
    expect(nextQuarantineState(1, null, NOW)).toEqual({ failureCount: 2, quarantinedAt: null });
  });

  it("quarantines once the streak reaches the threshold", () => {
    const state = nextQuarantineState(QUARANTINE_AFTER_FAILURES - 1, null, NOW);
    expect(state.failureCount).toBe(QUARANTINE_AFTER_FAILURES);
    expect(state.quarantinedAt).toBe(NOW);
  });

  it("preserves the original quarantine timestamp across later failures", () => {
    // quarantined_at is the "broken since" value an admin reads. Overwriting it
    // on every 24h retry would make every dead source look newly broken.
    const first = "2026-07-01T09:30:00.000Z";
    const state = nextQuarantineState(12, first, NOW);
    expect(state.failureCount).toBe(13);
    expect(state.quarantinedAt).toBe(first);
  });
});

describe("processNotificationMatchBacklog", () => {
  it("processes every queued job across bounded batches", async () => {
    const queue: NewJobMeta[] = Array.from({ length: 151 }, (_, index) => ({
      company: "Example",
      title: `Software Engineer ${index}`,
      jobId: `job-${index}`,
      listing: makeJob(`external-${index}`, { description: "Build useful software." }),
    }));
    const matched: string[] = [];
    const candidates: string[] = [];
    const matchBatchSizes: number[] = [];
    const dependencies: NotificationBacklogDependencies = {
      load: async (_db, limit) => queue.slice(0, limit),
      match: async (_db, jobs) => {
        matchBatchSizes.push(jobs.length);
        matched.push(...jobs.map((job) => job.jobId));
      },
      createCandidates: async (_db, jobIds) => {
        candidates.push(...jobIds);
        return jobIds.length;
      },
      clear: async (_db, jobIds) => {
        const cleared = new Set(jobIds);
        queue.splice(0, queue.length, ...queue.filter((job) => !cleared.has(job.jobId)));
      },
    };
    const db = null as unknown as D1Database;

    expect(await processNotificationMatchBacklog(db, 150, dependencies)).toBe(150);
    expect(queue).toHaveLength(1);
    expect(await processNotificationMatchBacklog(db, 150, dependencies)).toBe(1);

    expect(queue).toHaveLength(0);
    expect(matched).toHaveLength(151);
    expect(candidates).toEqual(matched);
    expect(new Set(candidates).size).toBe(151);
    expect(matchBatchSizes).toEqual([
      ...Array(6).fill(NOTIFICATION_MATCH_CHECKPOINT_SIZE),
      1,
    ]);
  });

  it("asks about strong matches after the alerts are made and before the batch clears", async () => {
    const queue: NewJobMeta[] = [{
      company: "Example",
      title: "Software Engineer",
      jobId: "job-1",
      listing: makeJob("external-1", { description: "Build useful software." }),
    }];
    const steps: string[] = [];
    const dependencies: NotificationBacklogDependencies = {
      load: async () => [...queue],
      match: async () => { steps.push("match"); },
      createCandidates: async (_db, jobIds) => { steps.push("candidates"); return jobIds.length; },
      ask: async (jobs) => { steps.push(`ask ${jobs.map((job) => job.jobId).join(",")}`); },
      clear: async () => { steps.push("clear"); queue.splice(0); },
    };
    expect(await processNotificationMatchBacklog(null as unknown as D1Database, 10, dependencies)).toBe(1);
    expect(steps).toEqual(["match", "candidates", "ask job-1", "clear"]);
  });

  it("keeps the batch queued when candidate creation fails", async () => {
    const queue = [
      {
        company: "Example",
        title: "Software Engineer",
        jobId: "job-1",
        listing: makeJob("external-1", { description: "Build useful software." }),
      },
    ];
    let cleared = false;
    const dependencies: NotificationBacklogDependencies = {
      load: async () => queue,
      match: async () => undefined,
      createCandidates: async () => {
        throw new Error("temporary database failure");
      },
      clear: async () => {
        cleared = true;
      },
    };

    await expect(
      processNotificationMatchBacklog(null as unknown as D1Database, 150, dependencies)
    ).rejects.toThrow("temporary database failure");
    expect(cleared).toBe(false);
  });

  it("keeps completed checkpoints cleared when a later checkpoint fails", async () => {
    const queue: NewJobMeta[] = Array.from({ length: 60 }, (_, index) => ({
      company: "Example",
      title: `Software Engineer ${index}`,
      jobId: `job-${index}`,
      listing: makeJob(`external-${index}`, { description: "Build useful software." }),
    }));
    let candidateCalls = 0;
    const dependencies: NotificationBacklogDependencies = {
      load: async (_db, limit) => queue.slice(0, limit),
      match: async () => undefined,
      createCandidates: async (_db, jobIds) => {
        candidateCalls += 1;
        if (candidateCalls === 2) throw new Error("temporary database failure");
        return jobIds.length;
      },
      clear: async (_db, jobIds) => {
        const cleared = new Set(jobIds);
        queue.splice(0, queue.length, ...queue.filter((job) => !cleared.has(job.jobId)));
      },
    };

    await expect(
      processNotificationMatchBacklog(null as unknown as D1Database, 60, dependencies)
    ).rejects.toThrow("temporary database failure");

    expect(queue).toHaveLength(35);
    expect(queue[0]?.jobId).toBe(`job-${NOTIFICATION_MATCH_CHECKPOINT_SIZE}`);
  });
});

describe("scheduledCycle", () => {
  it("routes the offset cron to a fresh notification invocation", () => {
    expect(scheduledCycle(NOTIFICATION_CRON_SCHEDULE)).toBe("notifications");
    expect(scheduledCycle("*/15 * * * *")).toBe("poll");
  });
});

describe("buildSourceAlertPayload", () => {
  it("names the broken sources rather than only counting them", () => {
    // The first thing you want to know is whether it is one obscure board or
    // something central, so the companies are named in the body.
    const payload = buildSourceAlertPayload(
      [{ name: "Stripe", error: "Greenhouse API 404" }],
      12
    );
    expect(payload.title).toBe("1 job source stopped working");
    expect(payload.body).toBe("Stripe — 12 total need fixing");
    expect(payload.data.url).toBe("/you/companies");
  });

  it("caps the list and reports the overflow", () => {
    const sources = ["A", "B", "C", "D", "E"].map((name) => ({ name, error: null }));
    const payload = buildSourceAlertPayload(sources, 46);
    expect(payload.title).toBe("5 job sources stopped working");
    expect(payload.body).toBe("A, B, C +2 more — 46 total need fixing");
  });
});

describe("companyPollOutcome", () => {
  const companySchema = `
    CREATE TABLE companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      last_poll_status TEXT,
      last_poll_error TEXT,
      last_polled_at TEXT,
      poll_failure_count INTEGER NOT NULL DEFAULT 0,
      quarantined_at TEXT
    )`;

  function company(overrides: Partial<CompanyRow> = {}): CompanyRow {
    return {
      id: "c1",
      name: "Example",
      ats_type: "greenhouse",
      source_type: "greenhouse",
      ats_slug: "example",
      website: "example.com",
      enabled: 1,
      added_at: "2026-01-01T00:00:00.000Z",
      last_poll_status: "error",
      last_poll_error: "boom",
      last_polled_at: null,
      poll_failure_count: 2,
      quarantined_at: null,
      ...overrides,
    };
  }

  it("clears the failure streak and quarantine on success", async () => {
    const { sqlite, db } = sqliteD1();
    sqlite.run(companySchema);
    sqlite.run(
      "INSERT INTO companies VALUES ('c1', 'Example', 'error', 'boom', NULL, 4, '2026-10-01T00:00:00.000Z')"
    );

    const outcome = companyPollOutcome(
      db,
      company({ poll_failure_count: 4, quarantined_at: "2026-10-01T00:00:00.000Z" }),
      { status: "fulfilled", value: [] },
      "2026-10-04T12:00:00.000Z"
    );
    await outcome.statement.run();

    expect(outcome.error).toBeNull();
    expect(outcome.newlyQuarantined).toBeNull();
    expect(sqlite.query("SELECT * FROM companies").get()).toMatchObject({
      last_poll_status: "ok",
      last_poll_error: null,
      last_polled_at: "2026-10-04T12:00:00.000Z",
      poll_failure_count: 0,
      quarantined_at: null,
    });
  });

  it("reports quarantine only on the failure that crosses the threshold", async () => {
    const { sqlite, db } = sqliteD1();
    sqlite.run(companySchema);
    sqlite.run("INSERT INTO companies VALUES ('c1', 'Example', 'error', 'boom', NULL, 2, NULL)");

    const crossing = companyPollOutcome(
      db,
      company({ poll_failure_count: QUARANTINE_AFTER_FAILURES - 1 }),
      { status: "rejected", reason: new Error("HTTP 404") },
      "2026-10-04T12:00:00.000Z"
    );
    await crossing.statement.run();
    expect(crossing.error).toBe("HTTP 404");
    expect(crossing.newlyQuarantined).toEqual({ name: "Example", error: "HTTP 404" });
    expect(sqlite.query("SELECT quarantined_at FROM companies").get()).toEqual({
      quarantined_at: "2026-10-04T12:00:00.000Z",
    });

    const repeated = companyPollOutcome(
      db,
      company({
        poll_failure_count: QUARANTINE_AFTER_FAILURES,
        quarantined_at: "2026-10-04T12:00:00.000Z",
      }),
      { status: "rejected", reason: new Error("HTTP 404") },
      "2026-10-05T12:00:00.000Z"
    );
    expect(repeated.newlyQuarantined).toBeNull();
  });
});

describe("isSettledEmptySnapshot", () => {
  const since = "2026-10-01T00:00:00.000Z";
  const after = (ms: number) => new Date(Date.parse(since) + ms).toISOString();

  it("believes an empty board only after it has stayed empty for a day", () => {
    expect(isSettledEmptySnapshot(null, after(EMPTY_SNAPSHOT_SETTLE_MS))).toBe(false);
    expect(isSettledEmptySnapshot(since, after(EMPTY_SNAPSHOT_SETTLE_MS - 1))).toBe(false);
    expect(isSettledEmptySnapshot(since, after(EMPTY_SNAPSHOT_SETTLE_MS))).toBe(true);
  });
});

describe("pollCompany with an empty board", () => {
  let fetchSpy: ReturnType<typeof spyOn> | null = null;
  afterEach(() => fetchSpy?.mockRestore());

  function stubGreenhouse(jobs: unknown[]) {
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () =>
      new Response(JSON.stringify({ jobs }), { headers: { "content-type": "application/json" } })
    ) as unknown as typeof fetch);
  }

  async function setup(emptySince: string | null) {
    const { sqlite, db } = sqliteD1();
    const dir = new URL("../migrations/", import.meta.url).pathname;
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
      sqlite.run(await Bun.file(`${dir}${file}`).text());
    }
    sqlite.query(
      `INSERT INTO companies (id, name, ats_type, source_type, ats_slug, empty_snapshot_since)
       VALUES ('acme', 'Acme', 'greenhouse', 'greenhouse', 'acme-empty-test', ?)`
    ).run(emptySince);
    sqlite.run(
      `INSERT INTO jobs (id, company_id, external_id, title, url, location)
       VALUES ('j1', 'acme', '101', 'Software Engineer', 'https://example.com/101', 'Remote')`
    );
    const row = () => sqlite.query("SELECT * FROM companies WHERE id = 'acme'").get() as CompanyRow;
    const job = () => sqlite.query("SELECT missed_polls, closed_at FROM jobs WHERE id = 'j1'").get() as {
      missed_polls: number; closed_at: string | null;
    };
    return { db, row, job };
  }

  it("keeps erroring, and remembers when, until the board has been empty for a day", async () => {
    const { db, row, job } = await setup(null);
    stubGreenhouse([]);

    await expect(pollCompany(row(), db)).rejects.toThrow("empty snapshot while 1 jobs are still open");
    const since = row().empty_snapshot_since;
    expect(since).toBeString();
    await expect(pollCompany(row(), db)).rejects.toThrow("empty snapshot");
    expect(row().empty_snapshot_since).toBe(since);
    expect(job()).toEqual({ missed_polls: 0, closed_at: null });
  });

  it("closes the jobs through the usual misses once the empty board has settled", async () => {
    const dayAgo = new Date(Date.now() - EMPTY_SNAPSHOT_SETTLE_MS - 60_000).toISOString();
    const { db, row, job } = await setup(dayAgo);
    stubGreenhouse([]);

    await pollCompany(row(), db);
    expect(job()).toMatchObject({ missed_polls: 1, closed_at: null });
    await pollCompany(row(), db);
    expect(job().closed_at).toBeString();
  });

  it("forgets the empty streak as soon as the board lists anything", async () => {
    const { db, row, job } = await setup("2026-10-01T00:00:00.000Z");
    stubGreenhouse([{
      id: 101, title: "Software Engineer", absolute_url: "https://example.com/101",
      location: { name: "Remote" }, updated_at: new Date().toISOString(), content: "", departments: [],
    }]);

    await pollCompany(row(), db);
    expect(row().empty_snapshot_since).toBeNull();
    expect(job()).toEqual({ missed_polls: 0, closed_at: null });
  });
});

describe("pollCompany after a company moves boards", () => {
  let fetchSpy: ReturnType<typeof spyOn> | undefined;
  afterEach(() => { fetchSpy?.mockRestore(); fetchSpy = undefined; });

  it("keeps a saved role from the old board as the same job when the new board lists it", async () => {
    const { sqlite, db } = sqliteD1();
    const dir = new URL("../migrations/", import.meta.url).pathname;
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
      sqlite.run(await Bun.file(`${dir}${file}`).text());
    }
    sqlite.run(`INSERT INTO companies (id, name, ats_type, source_type, ats_slug)
      VALUES ('acme', 'Acme', 'greenhouse', 'greenhouse', 'acme-moved-test')`);
    // Read from YC until the move; the move's first reads closed it.
    const closed = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    sqlite.run(`INSERT INTO jobs (id, company_id, external_id, title, url, location, closed_at, missed_polls)
      VALUES ('j1', 'acme', '101758', 'Software Engineer, Data', 'https://www.ycombinator.com/companies/acme/jobs/2C7MiL1', 'New York, NY', ?, 2)`, [closed]);
    // Listed on the new board since July: past the window for new jobs, but still up.
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () => new Response(JSON.stringify({ jobs: [{
      id: 555, title: "Software Engineer, Data", absolute_url: "https://job-boards.greenhouse.io/acme/jobs/555",
      location: { name: "New York, NY" }, updated_at: "2026-07-27T00:00:00Z", first_published: "2026-07-27T00:00:00Z",
      content: "", departments: [],
    }] }), { headers: { "content-type": "application/json" } })) as unknown as typeof fetch);

    await pollCompany(sqlite.query("SELECT * FROM companies WHERE id = 'acme'").get() as CompanyRow, db);

    expect(sqlite.query("SELECT id, external_id, url, closed_at, missed_polls FROM jobs").all()).toEqual([{
      id: "j1", external_id: "555", url: "https://job-boards.greenhouse.io/acme/jobs/555", closed_at: null, missed_polls: 0,
    }]);
  });
});

describe("pollCompany with a location Jev has ruled on", () => {
  let fetchSpy: ReturnType<typeof spyOn> | null = null;
  afterEach(() => fetchSpy?.mockRestore());

  const posting = (location: string) => [{
    id: 202, title: "Software Engineer", absolute_url: "https://example.com/202",
    location: { name: location }, updated_at: new Date().toISOString(), departments: [],
    content: "<p>Build backend services in TypeScript. 1+ years of experience. A bachelor's degree in computer science.</p>".repeat(3),
  }];

  async function setup(answer?: { choice: string; yes: number }) {
    const { sqlite, db } = sqliteD1();
    const dir = new URL("../migrations/", import.meta.url).pathname;
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
      sqlite.run(await Bun.file(`${dir}${file}`).text());
    }
    sqlite.query(`INSERT INTO companies (id, name, ats_type, source_type, ats_slug) VALUES ('ruled', 'Ruled Co', 'greenhouse', 'greenhouse', 'ruled-test')`).run();
    if (answer) {
      sqlite.query(`INSERT INTO job_classification_shadow(cache_key, company_id, external_id, reason, queued_at, status, completed_at, answers_json)
        VALUES ('k', 'ruled', '202', 'location_ruling', 'now', 'complete', 'now', ?)`)
        .run(JSON.stringify({ us_eligibility: { choice: answer.choice, probabilities: { yes: answer.yes } } }));
    }
    const company = sqlite.query("SELECT * FROM companies WHERE id = 'ruled'").get() as CompanyRow;
    const stored = () => sqlite.query("SELECT location, closed_at FROM jobs WHERE company_id = 'ruled'").all();
    return { db, company, stored };
  }

  const stub = (location: string) => {
    fetchSpy?.mockRestore();
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () =>
      new Response(JSON.stringify({ jobs: posting(location) }), { headers: { "content-type": "application/json" } })
    ) as unknown as typeof fetch);
  };

  it("leaves it out until Jev says yes", async () => {
    const { db, company, stored } = await setup();
    stub("Hybrid");
    await pollCompany(company, db);
    expect(stored()).toEqual([]);
  });

  it("ignores even a confident yes until admission is turned on", async () => {
    const { db, company, stored } = await setup({ choice: "yes", yes: 0.99 });
    stub("Hybrid");
    await pollCompany(company, db);
    expect(stored()).toEqual([]);
  });

  it("leaves it out on a no or an unsure yes", async () => {
    for (const answer of [{ choice: "no", yes: 0 }, { choice: "yes", yes: 0.5 }]) {
      const { db, company, stored } = await setup(answer);
      stub("Hybrid");
      await pollCompany(company, db, [], { admitLocationRulings: true });
      expect(stored()).toEqual([]);
    }
  });

  it("admits it on a confident yes, and still honours a place the source names later", async () => {
    const { db, company, stored } = await setup({ choice: "yes", yes: 0.93 });
    stub("Hybrid");
    await pollCompany(company, db, [], { admitLocationRulings: true });
    expect(stored()).toEqual([{ location: "Hybrid, United States", closed_at: null }]);

    stub("London, UK");
    await pollCompany(company, db, [], { admitLocationRulings: true });
    const [row] = stored() as { location: string; closed_at: string | null }[];
    expect(row!.location).not.toBe("London, UK");
  });
});

describe("pollCompany with real posted dates", () => {
  let fetchSpy: ReturnType<typeof spyOn> | null = null;
  afterEach(() => fetchSpy?.mockRestore());

  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  // Stored date, kept flag, and the date the board lists now.
  const jobs = {
    hidden: { ext: "301", stored: daysAgo(60), evergreen: 0, listed: daysAgo(120) },
    looksNew: { ext: "302", stored: daysAgo(3), evergreen: 0, listed: daysAgo(90) },
    fresh: { ext: "303", stored: daysAgo(5), evergreen: 0, listed: daysAgo(5) },
    kept: { ext: "304", stored: daysAgo(70), evergreen: 1, listed: daysAgo(70) },
    agesOutLater: { ext: "305", stored: daysAgo(31), evergreen: 0, listed: daysAgo(31) },
    undatedShown: { ext: "306", stored: daysAgo(10), evergreen: 0, listed: null },
    undatedKept: { ext: "307", stored: daysAgo(300), evergreen: 1, listed: null },
    undatedHidden: { ext: "308", stored: daysAgo(60), evergreen: 0, listed: null },
  } satisfies Record<string, { ext: string; stored: string; evergreen: number; listed: string | null }>;

  async function setup() {
    const { sqlite, db } = sqliteD1();
    const dir = new URL("../migrations/", import.meta.url).pathname;
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
      sqlite.run(await Bun.file(`${dir}${file}`).text());
    }
    sqlite.query(`INSERT INTO companies (id, name, ats_type, source_type, ats_slug) VALUES ('gh', 'GH Co', 'greenhouse', 'greenhouse', 'gh-dates-test')`).run();
    for (const [name, job] of Object.entries(jobs)) {
      sqlite.query(
        `INSERT INTO jobs (id, company_id, external_id, title, url, location, posted_at, evergreen)
         VALUES (?, 'gh', ?, 'Software Engineer', ?, 'Remote', ?, ?)`
      ).run(name, job.ext, `https://example.com/${job.ext}`, job.stored, job.evergreen);
    }
    // The listed date goes in both fields, so the board reads the same whichever
    // date the registry's adapter takes; the adapter's own test covers that.
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () =>
      new Response(JSON.stringify({
        jobs: Object.values(jobs).map((job) => ({
          id: Number(job.ext), title: "Software Engineer", absolute_url: `https://example.com/${job.ext}`,
          location: { name: "Remote" }, updated_at: job.listed, first_published: job.listed, content: "", departments: [],
        })),
      }), { headers: { "content-type": "application/json" } })
    ) as unknown as typeof fetch);
    const company = sqlite.query("SELECT * FROM companies WHERE id = 'gh'").get() as CompanyRow;
    const stored = () => Object.fromEntries(
      (sqlite.query(
        `SELECT id, posted_at, evergreen,
                (evergreen = 1 OR posted_at IS NULL OR datetime(posted_at) > datetime('now', '-30 days')) AS visible
         FROM jobs`
      ).all() as Array<{ id: string; posted_at: string | null; evergreen: number; visible: number }>)
        .map((row) => [row.id, row])
    );
    const queued = () => (sqlite.query("SELECT COUNT(*) AS n FROM notification_match_backlog").get() as { n: number }).n;
    return { db, company, stored, queued };
  }

  it("moves dates to the real ones, keeps the hidden job hidden and alerts no one", async () => {
    const { db, company, stored, queued } = await setup();
    for (let poll = 0; poll < 2; poll += 1) {
      await pollCompany(company, db, [], { realPostedDatesFrom: daysAgo(2) });
      const rows = stored();
      expect(rows.hidden).toMatchObject({ posted_at: jobs.hidden.listed, evergreen: 0, visible: 0 });
      expect(rows.looksNew).toMatchObject({ posted_at: jobs.looksNew.listed, evergreen: 1, visible: 1 });
      expect(rows.fresh).toMatchObject({ posted_at: jobs.fresh.stored, evergreen: 0, visible: 1 });
      expect(rows.kept).toMatchObject({ evergreen: 1, visible: 1 });
      expect(rows.agesOutLater).toMatchObject({ evergreen: 1, visible: 1 });
      // No first-published date: undated, so it reads "Found" and stays while
      // listed, except a job the age rule already hides.
      expect(rows.undatedShown).toMatchObject({ posted_at: null, evergreen: 0, visible: 1 });
      expect(rows.undatedKept).toMatchObject({ posted_at: null, evergreen: 0, visible: 1 });
      expect(rows.undatedHidden).toMatchObject({ posted_at: jobs.undatedHidden.stored, evergreen: 0, visible: 0 });
    }
    expect(queued()).toBe(0);
  });

  it("leaves stored dates alone while switched off", async () => {
    const { db, company, stored } = await setup();
    await pollCompany(company, db, [], { realPostedDatesFrom: null });
    const rows = stored();
    for (const [name, job] of Object.entries(jobs)) expect(rows[name].posted_at).toBe(job.stored);
    // Without the hold, an old listed date brings the hidden job back.
    expect(rows.hidden).toMatchObject({ evergreen: 1, visible: 1 });
  });
});

describe("pollCompany with a job listed twice", () => {
  let fetchSpy: ReturnType<typeof spyOn> | null = null;
  afterEach(() => fetchSpy?.mockRestore());

  it("stores it once instead of failing the poll", async () => {
    const { sqlite, db } = sqliteD1();
    const dir = new URL("../migrations/", import.meta.url).pathname;
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
      sqlite.run(await Bun.file(`${dir}${file}`).text());
    }
    sqlite.query(`INSERT INTO companies (id, name, ats_type, source_type, ats_slug) VALUES ('twice', 'Twice Co', 'greenhouse', 'greenhouse', 'twice-test')`).run();
    const now = new Date().toISOString();
    const listing = (location: string) => ({
      id: 303, title: "Software Engineer", absolute_url: "https://example.com/303",
      location: { name: location }, updated_at: now, first_published: now, departments: [],
      content: "<p>Build backend services in TypeScript. 1+ years of experience. A bachelor's degree in computer science.</p>".repeat(3),
    });
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () =>
      new Response(JSON.stringify({ jobs: [listing("New York, NY"), listing("Seattle, WA")] }), { headers: { "content-type": "application/json" } })
    ) as unknown as typeof fetch);
    const company = sqlite.query("SELECT * FROM companies WHERE id = 'twice'").get() as CompanyRow;

    await pollCompany(company, db);

    expect(sqlite.query("SELECT external_id, location FROM jobs WHERE company_id = 'twice'").all())
      .toEqual([{ external_id: "303", location: "New York, NY" }]);
  });
});
