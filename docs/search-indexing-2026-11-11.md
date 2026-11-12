# Search indexing (2026-11-11)

From the Search Console "Pages" export the owner downloaded on Nov 11. Its data runs
to Nov 5. The export holds counts only, not URLs, so each reason below is read
against how the site behaves today.

## Where it stands

350 pages indexed, 442 not. Impressions are small (0 to 13 a day). The count of
indexed pages rose from 38 on Oct 9 to 350 on Oct 23 and hasn't moved since.

| Reason | Pages | Verdict |
|---|---|---|
| Discovered, currently not indexed | 314 | The real problem (below) |
| Not found (404) | 67 | Normal: closed jobs |
| Soft 404 | 32 | Probably the old site; needs example URLs |
| Alternate page with proper canonical tag | 18 | Fine |
| Duplicate, Google chose a different canonical | 9 | Same role posted for several cities |
| Excluded by noindex | 2 | Fine |

## What's already right

- A closed, hidden or unknown job page answers 404 with `noindex`. Checked live.
- The sitemap lists only open public jobs (467 today), each with its posting date,
  and every job page carries Google's `JobPosting` data, a canonical URL and its
  own title.
- Private pages (`/you`, the library) send `noindex`; old Svelte paths redirect to
  their new pages.

## Each reason

**Not found (67).** Jobs close and their pages go away. Google found them while
they were open and keeps reporting them for a while. Nothing to fix, and no point
asking Search Console to validate them.

**Soft 404 (32).** A page that answers 200 but looks like an error. Today's site
doesn't produce one that I could find. The jump to 541 unindexed pages came on
Oct 9, the day before the React site replaced the Svelte one, which answered 200
for every path and showed "not found" in the browser. Opening "Soft 404" in Search
Console and exporting its examples would settle it; if they're old paths, validate
the fix there.

**Duplicates (9).** Of the 467 jobs in the sitemap, 49 repeat another job's title
at the same company: one role posted for several cities with the same text. Google
keeps one and drops the rest. Fix: give each role one page that lists every city,
point the copies' canonical at it, and list only that page in the sitemap.

**Discovered, not indexed (314).** Google knows these URLs from the sitemap but
hasn't fetched them. The home page links the 30 newest jobs, and a job page links no
other job, so about 437 of the 467 can only be found through the sitemap. On a young
site Google fetches those slowly, and many close before it gets to them.

## What would help, in order

1. **Google's Indexing API.** Made for job pages: Pinkslip tells Google when a job
   page opens and when it closes, and Google fetches it within hours instead of
   weeks. The default allowance is 200 pages a day, more than Pinkslip's daily
   churn. It needs four steps from the owner, then the Worker sends the updates
   from its cron:
   1. In Google Cloud, create a project and turn on the "Web Search Indexing API".
   2. Create a service account in it and download a JSON key.
   3. In Search Console, Settings, Users and permissions, add the service account's
      email as an **Owner** (anything less gets refused).
   4. Store the key as a Worker secret yourself:
      `wrangler secret put GOOGLE_INDEXING_KEY < key.json`.
2. **One page per role** (the duplicates fix above). Code only, no change people
   see beyond the city list on the job page.
3. **Links between job pages**, such as more roles at the same company under a
   job. That gives Google a path to every job without the sitemap. It's a visible
   change, so it starts in Paper.

Sources on the Indexing API: Google's [overview](https://developers.google.com/search/apis/indexing-api)
and a [summary of its quota page](https://ppc.land/google-drops-the-quota-form-from-its-200-a-day-indexing-api-page/).
