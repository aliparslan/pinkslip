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

const COUNTRIES = /^(?:us|usa|u\.s\.a?\.?|united states(?: of america)?|amer|americas|north america|canada)$/i;
const US_STATES = new Set([
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware", "florida",
  "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine",
  "maryland", "massachusetts", "michigan", "minnesota", "mississippi", "missouri", "montana", "nebraska",
  "nevada", "new hampshire", "new jersey", "new mexico", "new york", "north carolina", "north dakota", "ohio",
  "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina", "south dakota", "tennessee", "texas",
  "utah", "vermont", "virginia", "washington", "west virginia", "wisconsin", "wyoming",
]);
/** Words that say how or where in a company someone works, not which city. */
const NOT_A_PLACE = /^(?:hybrid|hub|hq|on-?site|in-?office|office|headquarters)$/i;
const PLACEHOLDER = /^(?:na|n\/a|tbd|multiple locations|various|anywhere)$/i;

/** One place's city, from however its board writes it: "US, WA, Seattle",
 * "California - San Francisco", "US-CA-Menlo Park", "Hub - New York",
 * "Greater Seattle Area". Falls back to Remote, then to the country. */
function placeCity(place: string): string | null {
  if (/washington,?\s*(?:d\.?c\.?\b|district of columbia)/i.test(place)) return "Washington, DC";
  const trimmed = place.replace(/^[\s*\-–—]+|[\s*\-–—]+$/g, "");
  // "Remote, Ontario, Canada" is remote work, wherever it's allowed from.
  if (/^remote\b/i.test(trimmed)) return "Remote";
  let remote = false, country: string | null = null, hq: string | null = null;
  const cities: string[] = [];
  for (let segment of trimmed.split(/\s*,\s*|\s+[-–—]\s+/)) {
    // "US-CA-Menlo Park" and "US-Remote": codes before the place.
    segment = segment.replace(/^(?:[A-Z]{2,4}-){1,2}(?=\S)/, "").trim();
    if (!segment || PLACEHOLDER.test(segment)) continue;
    if (/^remote\b|\bremote$/i.test(segment)) { remote = true; continue; }
    if (COUNTRIES.test(segment)) { country ??= "United States"; if (/canada/i.test(segment)) country = "Canada"; continue; }
    if (/^[A-Z]{2}$/.test(segment) || /\d/.test(segment) || NOT_A_PLACE.test(segment)) continue;
    // "Palo Alto HQ" is Palo Alto, but "Betterment HQ - New York City" is New York.
    if (/\s+hq$/i.test(segment)) { hq ??= segment.replace(/\s+hq$/i, ""); continue; }
    if (/bay area/i.test(segment)) { cities.push("Bay Area"); continue; }
    const city = segment.replace(/^greater\s+/i, "").replace(/\s+(?:(?:metro(?:politan)?\s+)?area|campus)$/i, "");
    cities.push(city === city.toUpperCase() && city.length > 3 ? city.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : city);
  }
  // A state's name stands in only when nothing more exact is given ("New York, NY").
  return cities.find((city) => !US_STATES.has(city.toLowerCase())) ?? cities[0] ?? hq ?? (remote ? "Remote" : country);
}

/**
 * A posting's cities: "San Francisco, CA; New York, NY" is San Francisco and
 * New York, and every flavour of remote is Remote. Placeholders ("na",
 * "Multiple locations") name no city.
 */
export function postingCities(location: string | null): string[] {
  // Asides in brackets go first: "Remote (United States | Canada)" is one place.
  const cities = (location ?? "").replace(/\(.*?\)/g, "").split(/\s*(?:;|\||\s\+\s|\sor\s|\s\/\s)\s*/)
    .map(placeCity)
    .filter((city): city is string => Boolean(city));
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
