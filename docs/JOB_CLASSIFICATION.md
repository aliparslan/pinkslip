# Classification audit and Jev shadow pilot

The deterministic catalog policy remains authoritative. This change repairs
verified title and qualification misses and adds a bounded Jev comparison path.
Jev does not write job features, change human labels, or send alerts. Its one say
over the catalog is on locations no filter can read (see "Location rulings"). This
is not a production model classifier rollout.

## Enablement

Apply migration `0078_classification_shadow.sql` with the normal migration process
before enabling either mode. Both modes are off unless explicitly configured:

- `JOB_CLASSIFICATION_AUDIT=true`: progressively record catalog decisions for
  source listings, including rejected rows. Unchanged content and decisions do
  not incur repeated writes. No provider calls.
- `JOB_CLASSIFICATION_SHADOW=true`: also sample listings for Jev. Includes all
  rejection categories, rather than sampling only today's accepted jobs.
- Jev runs on Workers AI as `typesafe/jev` through the existing `AI` binding.
  It is a third-party model, so it is paid from prepaid AI Gateway credits
  (Dashboard → AI → AI Gateway → Credits Available), not the Workers plan.
  With no credits loaded, every call fails with `2021: Insufficient AI Gateway
  credits`. Leave auto top-up off and the loaded balance is a hard ceiling.
- `AI_MONTHLY_BUDGET_USD`: calendar-month cap on reported model spend, default
  10. Admins get a push at 50%, 80% and 100%; at 100% calls pause until the 1st.
  Unreadable values fail closed at $0.
- `JEV_DAILY_CALL_LIMIT`: integer 0–100; default 100, zero pauses calls. Invalid
  values fail closed. This cannot raise the hard 100-call daily ceiling.

Audit at most 25 listings per recording checkpoint. Unseen IDs are prioritized;
after the initial inventory is covered, cached rows rotate on the polling cadence
to detect content changes. This bounds hashing, writes and time spent holding
large source snapshots in memory. Large boards need multiple observations before
the audit covers their full inventory. Ingestion itself still examines the full
source snapshot. Start with a small sample before enabling shadow across sources.
The cache records observed catalog decisions; it is not a historical archive or
the final personalized match decision. Existing human overrides remain separate.
Source adapters that omit descriptions for rejected rows contribute decision
telemetry, but cannot enter the model sample until full content is available.
Reference-only sources record successfully hydrated detail rows, not uninspected
references. No extra crawl is added merely to obtain a rejected description.

## Location rulings

Some locations say how or roughly where, but not whether the US is included:
"Hybrid", "In-Office", "Americas", "Remote, AMER", "Global". The filter has to
reject them, and only the posting's text can settle it. The owner's reviews had
Jev right 18 to 1 on US eligibility, while the rules beat it on job family and
seniority, so this is the only question whose answer reaches users (2026-11-08).

**Status: on since 2026-11-09**, after the eval below, set by
`JEV_LOCATION_RULINGS=true` in `wrangler.toml`. The 18 to 1 came from rows where Jev
and the rules disagreed, and all 27 earlier answers on these locations were on
postings open in the US, so Jev's "no" hadn't been measured. A wrong yes would label
a Bengaluru job "Hybrid, United States".

**Eval, 2026-11-09.** Jev answered the 84 postings it would be asked about, with
admission off, against an answer key fixed from each posting's own text beforehand.

| Answer key | Postings | Would be admitted | Kept out |
|---|---|---|---|
| Foreign only | 22 | 0 | 22 |
| Open to the US | 59 | 52 | 7 |
| Unclear | 3 | 0 | 3 |

On the foreign postings Jev's highest "yes" was 0.17. All 59 US postings got a yes;
the 7 kept out fell under the 0.8 bar (0.63 to 0.76). Limits: all 22 foreign postings
are Cloudflare's and state their location in the text, so this says nothing about a
foreign posting that doesn't. With 22 of 22, the true miss rate could still be as high
as about 13%. The key for the 23 non-Cloudflare postings is a reading of their text.

- **Rules first (2026-12-07).** Before Jev is asked, `ruledByRules` settles two
  kinds without it: a region that contains the US ("North America", "Americas",
  "AMER", "NAMER"), and a posting whose own "Available Locations" line names a US
  place (Cloudflare writes one into most "Hybrid" and "In-Office" postings). On
  Cloudflare's live board it admitted 141 of 455 such postings and no foreign-only
  one; 126 name only foreign places and stay out, and 188 with no line stay with
  Jev. In Jev's 0.63–0.76 misses most were these two kinds. Lowering the 0.8 bar
  isn't the answer: in production Jev said yes at 0.74–0.76 to London, Paris and
  "Europe" postings.
- `isUnreadableLocation` decides what counts. A place named anywhere in the text
  ("Remote - EU", "Hybrid - Toronto") stays the filter's call.
- A posting is queued as `location_ruling` only when the location is all that
  stands in its way: every other catalog gate has to pass. These go ahead of the
  samples and have their own 500-row cap, so a full sample queue can't drop them.
- `us_eligibility` must be `yes` at 0.8 or above. The latest answer for a posting
  stands; `no`, `unclear` or a weaker `yes` leaves it rejected.
- On a yes, `pollCompany` rewrites the location before any filter runs ("Hybrid"
  becomes "Hybrid, United States"), so scope, features, matching and alerts need
  no special case. If the source later names a place, the ruling stops applying.
- Sources without descriptions in their listings can't be asked. Today's unreadable
  locations are nearly all on Greenhouse and Ashby, which include them.

To turn this off, set `JEV_LOCATION_RULINGS` to anything else and deploy: jobs it
admitted fail the filter and close as absent on their next polls.

## Solutions roles

Solutions architects, solutions engineers, sales engineers and customer engineers
share a role of their own, `solutions`, shown as the "Solutions" chip. The same job
goes by all of those names. It's customer-facing technical work that a CS graduate
qualifies for, but it isn't what someone picking SWE is asking for, so the chip starts
off. A saved "No preference" includes it. Before this, these titles either had no role
anyone could choose or were rejected as non-technical, so they reached no one.

## Limits and cache

One D1 queue reuses the existing notification cron. Jev runs after notification
delivery, with at most ten calls per invocation, two concurrent calls, and an
eight-second request deadline. Feed reads do not call the provider. Queue capacity
is enforced atomically at 500 pending/running rows. Polling samples at most eight
rows per company/checkpoint and two per first-rejection category. Samples that
cannot enter a full queue remain eligible at the next observation.

The cache key includes source identity, SHA-256 of the full source content, gate
version, requested model and question version. Accepted and rejected results are
both cached. Content, policy or question changes permit a new result; an unchanged
source row is never automatically billed again, including provider failures.
No historical bulk backfill is started by deployment.

Inference descriptions are capped at 12,000 characters and metadata fields at
500 each. Truncated samples are explicitly marked: a requirement omitted past
the cap can change the result, so those results need separate review. Input text
is released after success or ordinary failure; hashes, answers and usage remain.

Daily call reservations are atomic and happen before inference. Timeouts and
crashes consume quota. Expired ten-minute leases can be reclaimed once, with a
maximum two attempts per cache key; ordinary HTTP/malformed-output failures are
retained for review and receive no automatic paid retry. The limit is a request
ceiling, not a dollar cap; `AI_MONTHLY_BUDGET_USD` is the dollar cap. Cost is
recorded as input tokens at Jev's $0.042 per million list price (output and
cached input are free), so it slightly overstates real spend. The budget is
checked once per invocation and can overshoot by at most ten calls, about a cent.

## Review and usage

Admin-only `GET /api/v2/metrics/classification` exposes reason counts, queue
statuses, daily reservations, this month's spend against the budget, reported token/cost totals, average provider latency,
and the 50 latest completed/failed samples with their posting URLs and answers.
Each sample preserves the deterministic facts computed from the full source text
at capture time, so review can compare individual fields with Jev's answers.
Reason counts cover audited rows and are incomplete during initial cache filling.
No key or input description is returned. Counts of stored decisions are not a
live source inventory: sources may remove rows between observations.

The nine core questions cover US eligibility, job family, mandatory experience
band and exact years, required education, doctorate requirements, clearance,
seniority and work mode. The v2 qualification question contract creates a new
cache key; it does not re-enable shadow or raise the daily call limit. Skills extraction is
deliberately deferred until the core policy is calibrated. Explicit `unclear` and
`unknown` answers are preserved. There is no unvalidated confidence threshold
that silently admits or rejects jobs. Probability is not measured accuracy.

The tested provider interface is OpenRouter's `/api/v1/systemone`, requested model
`typesafe/jev-1.13`. Each result records the resolved model ID, request ID, latency,
input/output tokens and provider-reported cost. Missing cost stays unknown;
failed requests may have incurred charges that need provider reconciliation.
Reservations may exceed completed rows after crashes; provider usage is the
source of truth for billing. The same inference key can read OpenRouter's
`/api/v1/key` daily/weekly/monthly usage; no management key is necessary.

Before model decisions influence the feed, label a separate representative set
covering false accepts and false rejects, evaluate each fact and eligibility
outcome, and verify real ingestion-to-alert timing. This stratified queue finds
disagreements; it does not establish a population-wide accuracy rate.

## Education and experience preferences

Apply `0079_qualification_requirements.sql` before deploying classifier v23 and
matcher v17. Qualification groups are extracted deterministically once per
listing and cached in `job_features.qualification_requirements_json`. All groups
must be satisfied, but any complete route in each group can qualify. For
`bachelor's + 4 years OR master's + 2 years`, the catalog sees the two-year route;
a bachelor's graduate cannot borrow its years without also meeting its degree.
Independent minimums still apply. Experience ranges use their lower bound.

Search profile v5 adds optional highest completed education, a numeric
`years_experience`, `max_required_years` (null follows personal experience), and
`include_unspecified_experience`. Default migration keeps the former three-year
ceiling, includes unstated experience, and applies no new education filter.
Existing v4 role/stage choices and internship consent remain intact. Older
clients that omit the new fields preserve the saved values. Preference edits
invalidate matches and cancel pending alerts so feed and delivery use the same
policy. Migration resets cursors even for users with no former matches.

Mandatory completed degrees filter only when users select their education.
Preferred and contextual mentions do not gate, explicit equivalent-experience
routes remain available, and unstated education stays included. Current
enrollment is distinct from a completed credential and is not inferred from the
completed-education preference. No extra model calls occur when users change
preferences. Additional Jev shadow
questions support comparison only; independent lowest-degree and lowest-years
answers cannot safely represent conditional routes and never drive matching.


## Five-year catalog and doctoral eligibility

Apply `0080_five_years_doctoral_matches.sql` before classifier v24 and matcher
v19. The catalog permits numeric minimums through five years, including senior
individual-contributor titles only when their stated experience is within that
limit. Staff, management, non-US, stale and mandatory-clearance exclusions remain.
The migration persists `user_job_matches.required_years` so feed labels and year
filters use the complete qualification route available to that user.

Profile v6 distinguishes `doctoral_student` from highest completed education.
Completed-doctorate jobs require a completed doctorate; doctoral-enrollment jobs
require current enrollment. Doctoral students selecting internships see both
PhD-only internships and mixed cohorts that explicitly accept PhD students.
Ordinary internships and postings without doctoral-eligibility evidence remain
excluded from that search. The former exclusive-mode preference is normalized to
`eligible` for older clients; there is no separate PhD-only restriction.

Existing saved experience caps are preserved, while new profile defaults allow
up to five years. Feed matching and notification delivery share the same policy
and cached qualification facts. Jev remains a disabled comparison path in the
production configuration; this expansion adds no model calls.

## Doctoral bullets (classifier v25)

A bullet that opens with the doctorate counts as a requirement when a heading
above it asks for qualifications, including headings written as sentences ("The
ideal candidate will have"). A bullet with no such heading stays with a person.
"Or a related field with 5+ years of experience" no longer reads as a route
around the doctorate: the experience has to follow the "or" directly.

Checked on 2026-11-08 against all 2,271 open jobs mentioning a doctorate: 15
became doctoral and 2 stopped being, with no other field changing. A reviewed
job keeps its review, so a role rejected as doctoral has to be approved again
for doctorate holders to see it.

Classifier v26 stores "currently has or is in the process of obtaining a PhD" as
`completed_or_enrolled`, which matches doctorate holders and current PhD students.
That wording is one status, so it no longer splits a following "or equivalent
practical experience" away from the doctorate. A trailing "strongly preferred" on
a doctorate-only list covers the whole list.

## Early-career and mid-career stages (profile v7)

Profile v7 splits the former "Early / mid-career (1–5 years)" stage in two:
- Early career is up to three years.
- Mid-career is three to five years.
- A role asking for exactly three years belongs to both.

`catalogCareerStages` places senior and mid-level titles by their stated
minimum, so a senior role asking for two years is early career. Without a
stated minimum, those titles stay out, as before.

Saved profiles older than v7 that chose early career gain mid-career, so no
one's feed narrows. The stage comes from the existing `seniority` and
`min_years`, so there's no migration, classifier change or matcher-version
bump: migrated profiles match the same jobs as before.

The feed accepts `mid_career` in `stages` only after the backend deploy, so the
backend ships before clients that offer the new stage.

## Startup sources

Investor boards such as a16z, Accel, Sequoia and Techstars are discovery sources.
Resolve company identity and follow the original application link during
onboarding or source repair, then poll the employer's supported ATS directly.
Keep the investor URL as provenance and deduplicate against existing ATS/company
identities. Stable investor-board IDs do not establish employer ownership or
freshness. A platform-native listing without an employer ATS can be a primary
source if its provenance and closure behavior are validated. Investor-board
discovery adapters are not included in this classifier change.
