import type { ListSection } from "../jobs/list-section";

interface DatedJob {
  posted_at: string | null;
  first_seen_at: string | null;
}

const DAY = 24 * 60 * 60 * 1000;

function stamp(job: DatedJob): number {
  const at = new Date(job.posted_at ?? job.first_seen_at ?? 0).getTime();
  return Number.isFinite(at) ? at : 0;
}

/** "9:12 AM" today, "yesterday", "Monday" this week, then "Nov 3". */
export function sinceLabel(since: number, now = new Date()): string {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const then = new Date(since);
  if (since >= midnight) return then.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (since >= midnight - DAY) return "yesterday";
  if (since >= midnight - 6 * DAY) return then.toLocaleDateString([], { weekday: "long" });
  return then.toLocaleDateString([], { month: "short", day: "numeric" });
}

export interface SectionInput {
  /** When the person last looked, or null when there's nothing to compare with. */
  since: number | null;
  /** More pages are left to load. */
  more: boolean;
  /** What the feed matched in all, when the API said. */
  total?: number;
  byPay?: boolean;
  now?: Date;
}

/**
 * The headings of the wide Jobs list. First what's new since the last look
 * (nothing when nothing is), counted: the rows at the top dated after it (the list is newest first, so
 * they're together). Then the app's own groups by the posting's local date,
 * "New today", "Earlier this week" and "Older" (`feedSections` in the iOS
 * app). A job found since the last look but posted before it stays in its
 * dated group. Sorted by pay there are no dates to group by, so one heading
 * says so.
 *
 * Counts follow the app: a group above the last loaded one is complete; the
 * last one is still filling while pages remain, so it says "25+", or, for
 * Older, the rest of what the feed matched.
 */
export function listSections(jobs: readonly DatedJob[], { since, more, total, byPay, now = new Date() }: SectionInput): ListSection[] {
  if (jobs.length === 0) return [];
  if (byPay) return [{ title: "Highest pay", start: 0, count: total ?? (more ? `${jobs.length}+` : jobs.length) }];

  const sections: ListSection[] = [];
  let fresh = 0;
  if (since !== null) {
    while (fresh < jobs.length && stamp(jobs[fresh]) > since) fresh++;
    // With nothing new the dated groups say enough (owner, 2026-11-30).
    if (fresh > 0) sections.push({ title: `New since ${sinceLabel(since, now)}`, start: 0, count: fresh });
  }

  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  // After a "New since" group, the rest of today's were already there to see.
  const titles = [fresh > 0 ? "Earlier today" : "New today", "Earlier this week", "Older"];
  let current: string | null = null;
  let start = fresh;
  for (let index = fresh; index <= jobs.length; index++) {
    const at = index < jobs.length ? stamp(jobs[index]) : null;
    const title = at === null ? null : titles[at >= midnight ? 0 : at >= midnight - 6 * DAY ? 1 : 2];
    if (title === current) continue;
    if (current !== null) sections.push({ title: current, start, count: index - start });
    current = title;
    start = index;
  }

  if (more) {
    const last = sections[sections.length - 1];
    const loaded = typeof last.count === "number" ? last.count : 0;
    last.count = last.title !== "Older" ? `${loaded}+`
      : total === undefined ? undefined : Math.max(loaded, total - last.start);
  }
  return sections;
}
