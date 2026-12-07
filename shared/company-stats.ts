import { companySlug } from "./public-jobs";

/** One of a company's newest public roles, as a Companies card lists it. */
export interface CompanyRecentRole {
  id: string;
  title: string;
  location: string;
  posted_at: string | null;
  first_seen_at: string;
}

/**
 * What the Companies page says about one company with public roles: how many,
 * how many are new this week, the pay they list, whether they sponsor visas,
 * where they are, and the newest three. Counted from the same public jobs the
 * company's own page lists.
 */
export interface PublicCompanyStat {
  slug: string;
  open: number;
  /** Posted in the last seven days. */
  fresh: number;
  /** The middle half of the yearly US-dollar pay its roles list, or the
   * whole spread when fewer than four list any. */
  pay: { low: number; high: number } | null;
  /** True when any role says it sponsors; false only when some say no and
   * none say yes; null when none says. */
  sponsors: boolean | null;
  /** The two cities its roles name most. */
  cities: string[];
  /** How many other cities its roles name. */
  more_cities: number;
  last_posted: string | null;
  recent: CompanyRecentRole[];
}

export interface PublicCompanyStats {
  companies: PublicCompanyStat[];
}

export interface CompanyStatsRow {
  id: string;
  title: string;
  location: string;
  posted_at: string | null;
  first_seen_at: string;
  company_name: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_period: string | null;
  salary_currency: string | null;
  sponsorship_available: number | null;
}

const WEEK_MS = 7 * 86_400_000;
const PER_YEAR: Record<string, number> = { year: 1, month: 12, week: 52, hour: 2080 };

/**
 * A posting's cities: "San Francisco, CA; New York, NY" is San Francisco and
 * New York, and every flavour of remote is Remote. Placeholders ("na",
 * "Multiple locations") name no city.
 */
export function postingCities(location: string | null): string[] {
  // Asides in brackets go first: "Remote (United States | Canada)" is one place.
  const cities = (location ?? "").replace(/\(.*?\)/g, "").split(/\s*(?:;|\||\s\+\s|\sor\s|\s\/\s)\s*/)
    .map((part) => {
      const city = part.split(",")[0]!.trim();
      return /^remote\b/i.test(city) ? "Remote" : city;
    })
    .filter((city) => city && !/^(na|n\/a|tbd|multiple locations|various)$/i.test(city));
  return [...new Set(cities)];
}

/** A role's yearly US-dollar pay, the middle of its range; null when it lists none we can compare. */
function yearlyPay(row: CompanyStatsRow): number | null {
  const per = PER_YEAR[row.salary_period ?? ""];
  if (row.salary_currency !== "USD" || !per) return null;
  const low = row.salary_min ?? row.salary_max;
  const high = row.salary_max ?? row.salary_min;
  return low == null || high == null ? null : ((low + high) / 2) * per;
}

function middleHalf(values: number[]): { low: number; high: number } | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length < 4) return { low: sorted[0]!, high: sorted[sorted.length - 1]! };
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]!;
  return { low: at(0.25), high: at(0.75) };
}

const postedAt = (row: CompanyStatsRow) => row.posted_at ?? row.first_seen_at;

/** Each company's stats from its public roles. Rows may come in any order. */
export function companyStats(rows: readonly CompanyStatsRow[], now = Date.now()): PublicCompanyStat[] {
  const bySlug = new Map<string, CompanyStatsRow[]>();
  for (const row of rows) {
    const slug = companySlug(row.company_name);
    if (!slug) continue;
    const list = bySlug.get(slug);
    if (list) list.push(row);
    else bySlug.set(slug, [row]);
  }
  return [...bySlug].map(([slug, roles]) => {
    const newest = [...roles].sort((a, b) => Date.parse(postedAt(b)) - Date.parse(postedAt(a)));
    const tally = new Map<string, number>();
    for (const role of roles) for (const city of postingCities(role.location)) tally.set(city, (tally.get(city) ?? 0) + 1);
    const cities = [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([city]) => city);
    const says = roles.map((role) => role.sponsorship_available).filter((value) => value === 0 || value === 1);
    return {
      slug,
      open: roles.length,
      fresh: roles.filter((role) => now - Date.parse(postedAt(role)) < WEEK_MS).length,
      pay: middleHalf(roles.map(yearlyPay).filter((pay): pay is number => pay != null)),
      sponsors: says.includes(1) ? true : says.includes(0) ? false : null,
      cities: cities.slice(0, 2),
      more_cities: Math.max(0, cities.length - 2),
      last_posted: newest[0] ? postedAt(newest[0]) : null,
      recent: newest.slice(0, 3).map(({ id, title, location, posted_at, first_seen_at }) => ({ id, title, location, posted_at, first_seen_at })),
    };
  });
}
