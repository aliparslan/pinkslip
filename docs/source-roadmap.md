# Job sources: what's built and what's left

Pinkslip finds a company's own posting as early as it can, tells each person
once, and keeps one job record. This page replaces the July 2026
`ATS_INTEGRATION_ROADMAP.md`; the long research behind it is in git
(`git show 10c01be:ATS_INTEGRATION_ROADMAP.md`).

## Built

- **Board adapters** (`worker/adapters`): Greenhouse, Lever, Ashby, Workday,
  Rippling, Gem, SmartRecruiters, Avature, Workable, Eightfold and Oracle.
- **One-company adapters:** Amazon, Apple, Google, Meta, Uber, Tesla,
  Atlassian and Bloomberg, each written against that company's own careers
  site.
- **YC:** curated company boards, polled per company.
- **Polling at scale:** due sources go to Cloudflare Queues every minute, in
  two tiers (15 minutes and hourly), with a watchdog and a dead-letter queue.
  See `docs/DEPLOYMENT.md`.
- **A company changing boards:** `job_aliases` and the title match in
  `worker/moved-roles.ts` keep a moved role the same job.

## Left

### 1. A way in for careers sites nobody wrote an adapter for

Today a company on an unsupported site needs its own adapter or stays out.
The plan was a constrained, generic path instead:

1. When an admin submits a careers URL, detect the provider behind it from
   the hostname, paths, scripts and page metadata. Branded sites often turn
   out to be Workday, Avature or another board already supported.
2. Failing that, read `JobPosting` JSON-LD from an allowlisted index or
   sitemap, or a JSON or XML feed with a checked-in field mapping.
3. If nothing safe parses, file a review item. Never save a source that
   can't be polled.

No selectors or scripts stored in the database: they can't be validated and
they hide failures. Every parser ships with list, detail, zero-job and
schema-drift fixtures.

Done when a branded careers URL either resolves to a working source or
produces a clear "unsupported" result.

### 2. One job from several sources

A company still has one source, and a job is unique by company and external
id. That blocks a second source for one company (a university portal beside
the main board, a subsidiary on another system) and any network beyond YC.

- `company_sources` and `job_sources` tables, with poll status moved off
  `companies`.
- Match order: source identity, then normalized URL, then a conservative
  content fingerprint with a review queue for near matches.
- A job closes when its authoritative source drops it, not when any one
  listing disappears.
- A notification is created only for a new canonical job.

Done when the same fixture arriving from two sources makes one job and one
notification.

## Rules that still hold

- Add an adapter for named companies worth having, not for a board's market
  share.
- A company's own board comes before any aggregator.
- No LinkedIn, Indeed, Glassdoor or ZipRecruiter ingestion.
- A network (Wellfound, Welcome to the Jungle) only with formal access, only
  for listings that exist nowhere else, and only after item 2 above.
