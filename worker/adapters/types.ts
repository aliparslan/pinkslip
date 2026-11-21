import type { PayRange } from "../../shared/pay-ranges";

export interface JobListing {
  externalId: string;
  title: string;
  url: string;
  location: string;
  department: string | null;
  /**
   * When the source says the role was posted, or null if it doesn't say. Never
   * a last-updated or modified time: an undated job reads "Found" and stays
   * eligible while listed, while a wrong date tells people something false.
   * Greenhouse's last edit is used only while `REAL_POSTED_DATES_FROM`
   * (shared/job-policy.ts) is off.
   */
  postedAt: string | null;
  description: string | null;
  salary: string | null;
  /** Each pay range with its zone or places, when the source lists them. */
  payRanges?: PayRange[] | null;
}

export interface JobContent {
  description: string | null;
  salary: string | null;
  payRanges?: PayRange[] | null;
  location?: string | null;
  postedAt?: string | null;
}

/**
 * A cheap, stable identity from a complete public manifest such as a sitemap.
 * The poller compares these references with D1 before requesting job details,
 * so large boards do not have to download every description on every cycle.
 */
export interface JobReference {
  externalId: string;
  url: string;
}

export interface ATSAdapter {
  name: string;
  /**
   * Optional complete identity manifest used to discover unknown jobs and track
   * removals without downloading every detail page. Adapters exposing it must
   * also implement `fetchJobListing` and return a complete, validated snapshot.
   */
  fetchDiscoveryJobReferences?(slug: string): Promise<JobReference[]>;
  /** Fetch and validate one complete listing referenced by the manifest above. */
  fetchJobListing?(
    slug: string,
    externalId: string,
    jobUrl?: string
  ): Promise<JobListing>;
  /**
   * Optional newest-first discovery feed for boards whose authoritative catalog
   * is too large to fetch inside every scheduled poll. Results from this method
   * must never be used to infer that an absent job has closed.
   */
  fetchDiscoveryJobs?(slug: string): Promise<JobListing[]>;
  fetchJobs(slug: string): Promise<JobListing[]>;
  /**
   * Optional: the list `fetchJobs` returns, but allowed to leave out a few
   * postings the board sent broken, saying so with `complete: false`. Polls use
   * it in place of `fetchJobs`; an incomplete snapshot adds and updates jobs but
   * never closes an absent one.
   */
  fetchJobsSnapshot?(slug: string): Promise<{ jobs: JobListing[]; complete: boolean }>;
  fetchJobContent(slug: string, externalId: string, jobUrl?: string): Promise<JobContent>;
}
