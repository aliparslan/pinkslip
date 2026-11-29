import { describe, expect, it } from "bun:test";
import { movedRoles, type StoredRole } from "@worker/moved-roles";
import type { JobListing } from "@worker/adapters/types";

const NOW = new Date("2026-11-29T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
const yc = (id: string, title: string, extra: Partial<StoredRole> = {}): StoredRole => ({
  external_id: id, title, url: `https://www.ycombinator.com/companies/acme/jobs/${id}`, closed_at: null, missed_polls: 0, ...extra,
});
const posting = (id: string, title: string): JobListing => ({
  externalId: id, title, url: `https://jobs.ashbyhq.com/acme/${id}`, location: "New York", department: null,
  postedAt: "2026-07-27T00:00:00Z", description: null, salary: null,
});
const moves = (stored: StoredRole[], board: JobListing[]) =>
  movedRoles(stored, board, 2, NOW).map(({ from, to }) => [from, to.externalId]);

describe("roles from a board the company moved off", () => {
  it("take their new posting's ID by title, open or closed by the move's misses", () => {
    expect(moves(
      [yc("1", "Software Engineer, Data"), yc("2", "Founding Product Engineer", { closed_at: daysAgo(2), missed_polls: 2 })],
      [posting("a", "Software engineer — data"), posting("b", "Founding Product Engineer")],
    )).toEqual([["1", "a"], ["2", "b"]]);
  });

  it("leave a role closed long ago, or closed by Pinkslip's own scope cleanup", () => {
    expect(moves([yc("1", "ML Engineer", { closed_at: daysAgo(30), missed_polls: 2 })], [posting("a", "ML Engineer")])).toEqual([]);
    expect(moves([yc("1", "ML Engineer", { closed_at: daysAgo(1), missed_polls: 0 })], [posting("a", "ML Engineer")])).toEqual([]);
  });

  it("leave a role reposted on the same board as a new job", () => {
    const same = { ...yc("1", "ML Engineer"), url: "https://jobs.ashbyhq.com/acme/1" };
    expect(moves([same], [posting("a", "ML Engineer")])).toEqual([]);
  });

  it("never take a posting another stored job has, or guess between two of a title", () => {
    expect(moves([yc("1", "ML Engineer"), { ...yc("a", "ML Engineer"), url: "https://jobs.ashbyhq.com/acme/a" }], [posting("a", "ML Engineer")])).toEqual([]);
    expect(moves([yc("1", "ML Engineer")], [posting("a", "ML Engineer"), posting("b", "ML Engineer")])).toEqual([]);
    expect(moves([yc("1", "ML Engineer"), yc("2", "ML Engineer")], [posting("a", "ML Engineer")])).toEqual([]);
  });
});
