import { describe, expect, it } from "bun:test";
import { companyStats, postingCities, type CompanyStatsRow } from "../shared/company-stats";

const NOW = Date.parse("2026-12-07T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
let next = 0;
function role(overrides: Partial<CompanyStatsRow> = {}): CompanyStatsRow {
  next += 1;
  return {
    id: `job-${next}`, title: "Software Engineer", location: "Chicago, IL", posted_at: daysAgo(10), first_seen_at: daysAgo(10),
    company_name: "Acme", salary_min: null, salary_max: null, salary_period: null, salary_currency: null, sponsorship_available: null,
    ...overrides,
  };
}

describe("a posting's cities", () => {
  it("names each city once, without its state", () => {
    expect(postingCities("San Francisco, CA; New York, NY")).toEqual(["San Francisco", "New York"]);
    expect(postingCities("Chicago + New York")).toEqual(["Chicago", "New York"]);
    expect(postingCities("Austin, TX | Austin, TX")).toEqual(["Austin"]);
  });

  it("calls every kind of remote Remote, and drops placeholders", () => {
    expect(postingCities("Remote - US")).toEqual(["Remote"]);
    expect(postingCities("Remote (United States | Canada)")).toEqual(["Remote"]);
    expect(postingCities("na")).toEqual([]);
    expect(postingCities("Multiple Locations")).toEqual([]);
    expect(postingCities(null)).toEqual([]);
  });

  it("finds the city however a board writes the place", () => {
    const cases: [string, string[]][] = [
      ["US, WA, Seattle", ["Seattle"]],
      ["US, TX, Austin / US, CA, NORTHRIDGE", ["Austin", "Northridge"]],
      ["California - San Francisco", ["San Francisco"]],
      ["USA - Illinois - Chicago", ["Chicago"]],
      ["AMER - United States - Massachusetts - Boston - Drydock", ["Boston"]],
      ["US-CA-Menlo Park", ["Menlo Park"]],
      ["US-Remote", ["Remote"]],
      ["-REMOTE", ["Remote"]],
      ["United States - Remote", ["Remote"]],
      ["Hub - New York", ["New York"]],
      ["Hybrid - San Francisco", ["San Francisco"]],
      ["*HQ - San Francisco", ["San Francisco"]],
      ["Betterment HQ - New York City", ["New York City"]],
      ["NY7 - 50 Hudson Yards", []],
      ["Greater Seattle Area", ["Seattle"]],
      ["San Francisco Bay Area", ["Bay Area"]],
      ["New York, NY", ["New York"]],
      ["New York City, Remote", ["New York City"]],
      ["Washington, DC", ["Washington, DC"]],
      ["Toronto, ON, CA", ["Toronto"]],
      ["United States", ["United States"]],
      ["Canada - Remote", ["Remote"]],
      ["Remote, Ontario, Canada", ["Remote"]],
      [" -REMOTE, USA-", ["Remote"]],
      ["Washington, District of Columbia, United States", ["Washington, DC"]],
      ["Palo Alto HQ", ["Palo Alto"]],
      ["Washington - Seattle Campus", ["Seattle"]],
    ];
    for (const [place, cities] of cases) expect([place, postingCities(place)]).toEqual([place, cities]);
  });
});

describe("each company's stats", () => {
  it("joins sources that share a name and counts their roles", () => {
    const [acme] = companyStats([role(), role({ company_name: "ACME" })], NOW);
    expect(acme).toMatchObject({ slug: "acme", open: 2 });
  });

  it("counts as new only the roles posted in the last seven days", () => {
    const [acme] = companyStats([role({ posted_at: daysAgo(1) }), role({ posted_at: daysAgo(6.9) }), role({ posted_at: daysAgo(8) })], NOW);
    expect(acme!.fresh).toBe(2);
  });

  it("dates a role it never saw posted by when it was first seen", () => {
    const [acme] = companyStats([role({ posted_at: null, first_seen_at: daysAgo(2) })], NOW);
    expect(acme).toMatchObject({ fresh: 1, last_posted: daysAgo(2) });
  });

  it("gives the middle half of the yearly dollar pay, from hourly too, and ignores other currencies", () => {
    const paid = (low: number, high: number) => role({ salary_min: low, salary_max: high, salary_period: "year", salary_currency: "USD" });
    const [acme] = companyStats([
      paid(100_000, 100_000), paid(140_000, 160_000), paid(180_000, 200_000), paid(300_000, 300_000),
      role({ salary_min: 50, salary_max: 50, salary_period: "hour", salary_currency: "USD" }),
      role({ salary_min: 900_000, salary_max: 900_000, salary_period: "year", salary_currency: "EUR" }),
    ], NOW);
    expect(acme!.pay).toEqual({ low: 104_000, high: 190_000 });
  });

  it("gives the whole spread when fewer than four roles list pay, and none when none do", () => {
    const [few] = companyStats([role({ salary_min: 120_000, salary_max: 140_000, salary_period: "year", salary_currency: "USD" }),
      role({ salary_min: 160_000, salary_max: null, salary_period: "year", salary_currency: "USD" })], NOW);
    expect(few!.pay).toEqual({ low: 130_000, high: 160_000 });
    expect(companyStats([role({ company_name: "Quiet" })], NOW)[0]!.pay).toBeNull();
  });

  it("says it sponsors when any role does, doesn't only when some say no and none yes", () => {
    expect(companyStats([role({ sponsorship_available: 0 }), role({ sponsorship_available: 1 })], NOW)[0]!.sponsors).toBe(true);
    expect(companyStats([role({ sponsorship_available: 0 }), role()], NOW)[0]!.sponsors).toBe(false);
    expect(companyStats([role()], NOW)[0]!.sponsors).toBeNull();
  });

  it("names the two cities it posts in most and counts the rest", () => {
    const [acme] = companyStats([
      role({ location: "Seattle, WA" }), role({ location: "Seattle, WA; Austin, TX" }), role({ location: "Austin, TX" }),
      role({ location: "Seattle, WA" }), role({ location: "Denver, CO" }), role({ location: "Boston, MA" }),
    ], NOW);
    expect(acme).toMatchObject({ cities: ["Seattle", "Austin"], more_cities: 2 });
  });

  it("lists the newest three roles, newest first", () => {
    const [acme] = companyStats([1, 5, 3, 2].map((days) => role({ title: `${days}d`, posted_at: daysAgo(days) })), NOW);
    expect(acme!.recent.map((recent) => recent.title)).toEqual(["1d", "2d", "3d"]);
    expect(acme!.last_posted).toBe(daysAgo(1));
  });
});
