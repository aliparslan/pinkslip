# Poll failures, 2026-11-14

Read-only look at production D1 (`companies`, `source_polls`) and the
worker's deployments at about 02:45 UTC on 2026-11-14.

## Summary

Polling itself is healthy: about 2,600 polls an hour ran all day, and
Apple, Greenhouse, Ashby, Amazon and SmartRecruiters jobs kept arriving. Two
outside sources started refusing us, and nothing on our side changed: the
last worker deploy was 2026-11-10 22:41 UTC.

| Source | Companies failing | Since (UTC) | Error |
|---|---|---|---|
| YC company job pages | 607 (all of them) | 2026-11-14 00:00 | `YC jobs page 429` |
| Workday (`*.myworkdayjobs.com`) | 26 of 47 | 2026-11-13 22:00 | `Workday API 521` |
| Workday | 6 (Adobe, Snap, CrowdStrike, Barclays, Blue Origin, Citi) | intermittent since at least 2026-11-12 | `Cannot read properties of undefined (reading 'replace')` |
| Others | 10 | scattered | timeouts, two Ashby 404s, one Workable 429 |

Errors per hour went from 1–17 to 620–645 at 00:00 UTC; the jump is all YC.

## YC

Every YC company is polled once an hour, one page each
(`ycombinator.com/companies/<slug>/jobs`), about 606 requests an hour. That
was steady and error-free for days, then at 00:00 UTC almost every request got
429. The same page loads with 200 from outside Cloudflare, so YC is rate
limiting traffic from Workers (or requests without a browser User-Agent:
`worker/http.ts` sends none), not the page.

Quarantine handles it on its own: after 3 failures a source is retried once a
day (`QUARANTINE_RETRY_MS`) and clears on its first success. At the time of
reading, 319 YC companies were quarantined, and the rest will follow. No YC
jobs arrive until YC lets us back in.

## Workday 521

521 is Cloudflare's "origin is down" error, returned in front of Workday. The
same request from outside Cloudflare (Visa, Adobe) also gets 521, so this is
Workday's side, not a block on us. Quarantine applies the same way.

## Workday `replace` crash

A small, steady crash for some boards, unrelated to tonight. Not traced yet.

## Options for YC (owner picks)

1. **Wait.** Quarantine already cuts YC to one try per company per day and
   recovers by itself. Cost: no YC jobs until the block lifts, and daily
   retries may keep the block going.
2. **Poll YC less often.** For example every 6 hours instead of hourly (about
   100 requests an hour). YC startups post rarely, so little is lost.
3. **Back off the whole host on 429.** The first 429 pauses every YC poll for
   a while, so we stop hammering the site and the block can lift.
4. **Send a User-Agent** that names Pinkslip, in case the rule targets
   anonymous clients.

2 + 3 together is the most likely to get us unblocked and keep us unblocked.

## Decision (owner, 2026-11-14): 2 and 3

- YC sources are due every 6 hours (`YC_POLL_INTERVAL_MS`); the rest of
  tier 2 stays hourly.
- While any YC poll got `YC jobs page 429` in the last hour
  (`YC_RATE_LIMIT_PAUSE_MS`), the dispatcher claims no YC source, and a YC
  message already queued is dropped without fetching and stays due. The pause
  is read from `source_polls`, so there is no new table or migration.
- The watchdog and the latency view use the 6-hour cadence for YC, and the
  watchdog doesn't count YC as overdue during a pause.

While the block holds, each pause ends with one dispatcher tick of YC
attempts (up to the tier-2 per-tick limit, about 45), then another hour off:
roughly 45 requests an hour instead of 600. Quarantined YC sources keep their
daily retry and clear on their first success.

Not done: a User-Agent (option 4), and a separate per-tick cap for YC. The
cron cycle still polls YC hourly if tier 2 is ever taken off the queue
(`QUEUE_POLLING_TIERS`); production queues both tiers.

## Finished (2026-11-14, later)

At 07:00 UTC YC was still answering 429, about 100 times an hour and falling as
more YC sources entered quarantine. Workday's 521s stopped at 04:00 UTC. Over the
five days to Nov 14, the other failures were:

| Failure | Count | What was done |
|---|---|---|
| Lever timeouts | 331 on 58 boards | Lever boards get 30 s and one more try after a timeout or 5xx (the same boards answer in about 1 s from outside Cloudflare) |
| Workday `reading 'replace'` | 30 boards, intermittent | Workday sometimes sends postings with no title or link. Such a page is read up to three times, then the poll fails with a plain message |
| Eightfold "did not stabilize" | PayPal 22, Autodesk 4 | Left as designed: it refuses a snapshot whose order shifted, which would otherwise close live jobs, and the next poll usually works |
| Rippling unique constraint | 4 | Rippling lists a job once per city under one ID (424 jobs in 717 rows). The reader merges them with every city, and the poller keeps the first of any repeated ID |
| Ashby 404 | Formation Bio, Tavily | Formation Bio moved to Ashby `formationbio`, Tavily to Greenhouse `tavily`. 0128 moves them, switched off until backfilled |
| D1 overloaded | about 20, spread out | Left: brief and spread over many boards; the next poll works |
| YC "empty snapshot" | a few | By design: an emptied board is believed after a day |

The User-Agent (option 4) and a separate per-tick cap for YC are still not done.

## Still quarantined (2026-11-14, 19:10 UTC)

633 sources are quarantined (the admin alert said 705 earlier; some came back).
A quarantined source is retried once a day, 24 hours after its last poll.

**Should come back by themselves (32):**

| Sources | Why they failed | Retry |
|---|---|---|
| 26 Workday boards (Visa, Zoom, Red Hat, Micron, BlackRock…) | Workday answered 521 from 00:25 to 03:35 UTC on Nov 14 | Nov 15, 00:25 to 03:35 UTC. Other Workday boards poll cleanly now (148 polls since the deploy, 3 errors) |
| CrowdStrike, Snap, Adobe, Blue Origin | The untitled-posting crash, fixed in Worker 352142f5 | Nov 14, 20:14 to 22:09 UTC |
| The Home Depot, NVIDIA | Workday took over 15 s | Nov 14, 20:09 and 20:33 UTC. Workday still has a 15 s limit, so a repeat would need Lever's longer wait |

**Won't come back by themselves:**

| Sources | What's happening |
|---|---|
| YC: 594 quarantined, 175 more overdue | YC still refuses the Worker. After each hour's pause about five reads pass, then a 429, so the 769 YC companies would each be read about once a week. Their 447 open jobs stay listed, unchecked |
| Rippling, Boom Supersonic, Prisma (Rippling) | Worked through 13:36 UTC with the fix, then 403 from 13:44 on |
| Hugging Face (Workable) | 429 since Nov 10, even with a named User-Agent |
| Netflix (Workday) | The board now lists no jobs. Pinkslip has none open for Netflix |
| Shield AI (Lever) | The board is empty; 7 jobs are held open by the empty-board guard. New board not found yet |
| Hilbert (Ashby) | The board is gone (404); no open jobs |

YC, Rippling and Workable all answer normally from outside Cloudflare, even with
no User-Agent, and all three sit behind Cloudflare. A Worker's request to another
Cloudflare site carries a `CF-Worker: pinkslip.work` header that can't be
removed, so these sites can limit Pinkslip's traffic on its own. That fits what's
happening, but it isn't proven.

Ways out for the refused group, for the owner to pick:

1. **Read them from outside Cloudflare.** A small relay the Worker asks to fetch
   those three hosts. Fixes all of them at once; one more thing to run and pay for.
2. **Move YC companies to their own boards.** Only 9 of the 769 are already in
   Pinkslip under Ashby or Greenhouse; the rest would need finding one by one.
3. **Wait.** The blocks may lift; the daily retry would notice.

A cheap first step: a throwaway Worker on `workers.dev` (a different
`CF-Worker` value) reading a few YC pages would show whether the block is on
Pinkslip's zone or on Workers in general.

## YC from a throwaway Worker (2026-11-21, 04:00 UTC)

By now 302 sources are quarantined: 292 YC, 4 Workday, 4 Ashby, one each on Lever
and Eightfold. Rippling's block lifted by its first daily retry (Nov 15, 14:15
UTC) and Hugging Face's by Nov 17. YC still ends nearly every hourly window with a
429, about 24 a day, so only 12 to 72 YC pages are read a day against the 769 it
needs every 6 hours.

A throwaway Worker on `workers.dev` (`pinkslip-fetch-probe`, deleted afterwards)
read twelve YC company job pages the way the Pinkslip Worker does. Its requests
carried `CF-Worker: <account>.workers.dev`, not `pinkslip.work`.

| Pace | Reads that passed | Notes |
|---|---|---|
| Back to back | 2 of 12, then 3 of 12 thirty seconds later | Every 429 has an empty body, no `Retry-After`, answered in about 70 ms |
| 2 s apart | 3 of 12 | |
| 5 s apart | 7 of 12 | |
| 15 s apart | 8 of 12 | Refusals scattered through the run, not at the end |
| This Mac, back to back | 12 of 12 | Same pages, a minute later |

A User-Agent made no difference: reads with and without one were refused alike.

**What it means.** YC limits requests that come through Cloudflare Workers in
general, not Pinkslip's zone, and not by User-Agent. The window is seconds long:
it allows a short burst and then refuses, and even at one read every 15 seconds
about a third are refused. That fits a limit on the shared addresses Workers send
from, which other people's traffic also uses up.

Production makes it worse. The dispatcher sends several YC reads in the same
second, the fourth or fifth is refused, and that one refusal pauses all of YC for
an hour. Each refusal also counts toward quarantine.

**Options:**

1. **Pace YC in the Worker.** One YC read at a time, about 20 s apart. A 429 sends
   that company to the back of the line without counting as a failure, and the
   pause drops from an hour to a couple of minutes. At the rate measured above that
   is about 2 good reads a minute, so all 769 every 6 to 7 hours. Free, but it
   depends on traffic Pinkslip can't see.
2. **Read YC from outside Cloudflare.** A small relay; this Mac read all twelve at
   full speed. Reliable, but it's a server to run and pay for.

Option 1 first, then option 2 if it falls short.

**Also stuck: Snap, Adobe, Blue Origin, Barclays (Workday).** Not every poll, as
first written here: 93 to 100% of their polls worked, but now and then Workday
sent a posting without a title or link on every reread for about 45 minutes, and
three failed polls in a row quarantined the board for a day.

## Built (2026-11-21)

The owner asked for both fixes and a look at what else was behind. Commits
0c83381, 9a22c62 and b976291 on main; not deployed yet.

**YC, one page at a time.** YC has its own claim of four pages a minute, queued 15
seconds apart. A refusal is logged but isn't a failure: the company keeps its
status, failure streak and last poll time, so it is first in line next minute and
YC's limit can't quarantine it. YC pauses only after five refusals in a row, for
10 minutes. At the 15-second rate measured above, about 160 pages get through an
hour against the 128 a six-hour cycle needs. The 733 behind or quarantined should
catch up within a day.

**Workday, past a few broken postings.** After three reads, up to three postings
without a title or link are left out, and the snapshot is marked incomplete (a new
optional `fetchJobsSnapshot` on readers). New jobs still arrive and stored ones
update, but an incomplete snapshot closes no absent job. More than three broken
postings still fails the poll.

**Everything else on the health pages**, as of 04:15 UTC:

| Check | State |
|---|---|
| Polling, every reader but YC | On time; nothing overdue |
| Cron runs | 96 in the last day, none failed |
| Error list | Nothing new in 24 hours |
| Alert backlog | Empty. 54 pending alerts belong to one person on the daily digest, due at their next digest |
| Site checks (feed, sign-in, push) | All passing |

**Boards that moved** (migration 0129, switched off until backfilled):

| Company | Was | Now |
|---|---|---|
| Browserbase | Ashby, 404 since Nov 17 | Greenhouse `browserbaseinc`, 16 jobs |
| Nectar Social | Ashby `nectar-social`, 404 | Ashby `nectar`, 25 jobs |
| Tutor Intelligence | Lever, empty since Nov 20 | Ashby `tutor-intelligence`, 86 jobs |
| Netflix | Workday, empty, settled to no jobs | Eightfold, 442 US jobs |

**Left:** Shield AI's Lever board settled to empty and its site turns automated
readers away, so its new board isn't found. Oso's and Hilbert's Ashby boards are
gone with nothing open. PayPal is in quarantine again on Eightfold's stability
check. Ten companies are off waiting for a backfill: the four above, 0126's four
(Aledade, Marshall Wace, McMaster-Carr, SEP), Formation Bio and Tavily.

## Deployed and backfilled (2026-11-21)

- 04:31 UTC: Worker 5e380722 from main d9cf168, applying 0129. D1 bookmark before
  it: `00004783-00003198-0000512a-7c9377326b3b8a2972be75a2bbabe232`.
- 04:36 to 04:37: the ten switched-off companies backfilled by a throwaway Worker
  (`pinkslip-backfill-once`, deleted after) running the admin route's own code,
  `pollCompany` with `fullBackfill` then `matchJobsForAllProfiles`, one company per
  request, refusing any switched on. 45 jobs stored, every one with a
  description, no alerts queued. Netflix brought 22 (19 senior, one intern, and
  three Netflix level-5 roles the level reader calls early-career: it doesn't
  know Netflix's numbered levels yet). Bookmark before:
  `00004783-000032b9-0000512a-86f91717b937c6c68ff85c955333b5e4`.
- 04:39: 0130 switched the ten on. Bookmark before:
  `00004783-00003803-0000512a-d353f7c5790f31611f62b8de6168945a`. Jobs left from a
  moved board's old board were counted missing once by the backfill and close on
  the next poll.

**YC, first quarter hour.** Reads went out about 15 seconds apart. 7 of the first 8
went through, then six refusals in a row started the 10-minute pause (04:35).
After it, 11 of 13 went through in three minutes, so YC's budget refills while
Pinkslip waits. A second, longer budget sits behind the short one the probe saw.
