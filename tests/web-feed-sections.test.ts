import { describe, expect, test } from "bun:test";
import { recordLook } from "../apps/webapp/src/features/feed/look";
import { listSections, sinceLabel } from "../apps/webapp/src/features/feed/sections";

// Local noon, so "today" and "yesterday" hold in any time zone.
const now = new Date(2026, 10, 13, 12, 0, 0);
const HOUR = 60 * 60 * 1000;
const at = (hoursAgo: number) => ({ posted_at: new Date(now.getTime() - hoursAgo * HOUR).toISOString(), first_seen_at: null });
const found = (hoursAgo: number) => ({ posted_at: null, first_seen_at: new Date(now.getTime() - hoursAgo * HOUR).toISOString() });

describe("the wide Jobs list's headings", () => {
  const jobs = [at(1), at(2), at(5), at(30), at(50), at(24 * 9)];

  test("without a last look, the app's dated groups", () => {
    expect(listSections(jobs, { since: null, more: false, now })).toEqual([
      { title: "New today", start: 0, count: 3 },
      { title: "Earlier this week", start: 3, count: 2 },
      { title: "Older", start: 5, count: 1 },
    ]);
  });

  test("what's new since the last look comes first, counted", () => {
    const since = now.getTime() - 3 * HOUR;
    const sections = listSections(jobs, { since, more: false, now });
    expect(sections[0]).toEqual({ title: `New since ${sinceLabel(since, now)}`, start: 0, count: 2 });
    expect(sections[1]).toEqual({ title: "Earlier today", start: 2, count: 1 });
    expect(sections.map((section) => section.title).slice(2)).toEqual(["Earlier this week", "Older"]);
  });

  test("nothing new says so as a quiet note, above the first dated group", () => {
    const since = now.getTime() - 0.5 * HOUR;
    const sections = listSections(jobs, { since, more: false, now });
    expect(sections[0]).toEqual({ title: `Nothing new since ${sinceLabel(since, now)}`, start: 0, note: true });
    expect(sections[1]).toEqual({ title: "New today", start: 0, count: 3 });
  });

  test("a job with no posting date goes by when it was found", () => {
    expect(listSections([found(1), at(30)], { since: null, more: false, now }).map((section) => section.title))
      .toEqual(["New today", "Earlier this week"]);
  });

  test("while pages remain, the last group is still filling", () => {
    expect(listSections(jobs.slice(0, 3), { since: null, more: true, now }).at(-1)?.count).toBe("3+");
    // Older is the rest of what the feed matched.
    expect(listSections(jobs, { since: null, more: true, total: 40, now }).at(-1)).toEqual({ title: "Older", start: 5, count: 35 });
    expect(listSections(jobs, { since: null, more: true, now }).at(-1)?.count).toBeUndefined();
    // Everything loaded so far is new: there may be more of it.
    expect(listSections(jobs.slice(0, 2), { since: now.getTime() - 3 * HOUR, more: true, now })[0].count).toBe("2+");
  });

  test("sorted by pay there are no dates to group by", () => {
    expect(listSections(jobs, { since: now.getTime() - 3 * HOUR, more: true, total: 40, byPay: true, now }))
      .toEqual([{ title: "Highest pay", start: 0, count: 40 }]);
  });

  test("no jobs, no headings", () => {
    expect(listSections([], { since: null, more: false, now })).toEqual([]);
  });

  test("the last look reads as a time today, then a day", () => {
    expect(sinceLabel(now.getTime() - 26 * HOUR, now)).toBe("yesterday");
    expect(sinceLabel(now.getTime() - 24 * 3 * HOUR, now)).toBe(new Date(now.getTime() - 24 * 3 * HOUR).toLocaleDateString([], { weekday: "long" }));
    expect(sinceLabel(now.getTime() - 2 * HOUR, now)).toMatch(/10:00/);
  });
});

describe("the last look", () => {
  const MINUTE = 60 * 1000;
  test("a first visit has nothing to compare with", () => {
    expect(recordLook(null, 1000)).toEqual({ since: null, seen: 1000 });
  });
  test("coming back within the visit keeps its start", () => {
    expect(recordLook({ since: 500, seen: 1000 }, 1000 + 10 * MINUTE)).toEqual({ since: 500, seen: 1000 + 10 * MINUTE });
  });
  test("coming back after a gap starts from when Jobs was last on screen", () => {
    expect(recordLook({ since: 500, seen: 1000 }, 1000 + 45 * MINUTE)).toEqual({ since: 1000, seen: 1000 + 45 * MINUTE });
  });
});
