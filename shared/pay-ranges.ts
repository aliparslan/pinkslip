/**
 * Pay by place (owner, 2026-10-19): a
 * posting can list a pay range per zone or place. Each is kept with the
 * places it covers, beside the job's one `salary` string, which stays as it
 * is for builds already on phones.
 */
export interface PayRange {
  /** The zone or place as the posting names it ("Zone 1", "France"). */
  label: string | null;
  /** The places it covers, when the posting names them. */
  places: string[];
  min: number;
  max: number;
  currency: string;
  period: "year" | "hour";
}

const FILLER = /\b(?:annual(?:ized)?|base|salary|pay|range|compensation|ote|hourly|wage|rate|target)\b|:/gi;
// A bracketed note about the pay itself, not where it applies: "(excluding
// equity and bonus)", "(USD)", "(base)". Coinbase's titles carry the first.
const NOT_PLACES = /\((?:[^)]*\b(?:excluding|including|plus|equity|bonus|benefits|commission|ote|base|usd|eur|gbp|cad)\b[^)]*)\)/gi;
const ZONE_ONLY =/^(?:[A-Z]{2,3}\s+)?(?:zone|tier|level|band|region|geo|location)\s*[\w-]*$/i;

/** What a range's title says it covers: "Zone 1 (Menlo Park, CA; New York,
 * NY)" names its places; "France Annual Pay Range" is a place; "Zone 2 Pay
 * Range" and "US Zone 3" are zones with no places; "Annual Salary:" is
 * nothing. */
export function readRangeTitle(title: string | null | undefined): { label: string | null; places: string[] } {
  const text = (title ?? "").replace(/\s+/g, " ").replace(NOT_PLACES, "").replace(/\s+/g, " ").trim();
  const listed = /^(.*?)\s*\(([^)]*)\)/.exec(text);
  if (listed) {
    const places = listed[2]!.split(/\s*[;|]\s*/).map((place) => place.trim()).filter(Boolean);
    const label = listed[1]!.replace(FILLER, "").replace(/\s+/g, " ").trim();
    return { label: label || null, places };
  }
  const name = text.replace(FILLER, "").replace(/\s+/g, " ").replace(/[-–—,]+$/, "").trim();
  if (!name) return { label: null, places: [] };
  if (ZONE_ONLY.test(name)) return { label: name, places: [] };
  return { label: name, places: [name] };
}

/** A top more than ten times the bottom is a typo in the posting, not a
 * range (Coinbase, Dec 2026: $152,405 to $179,300,152). A missing bottom
 * is not that typo. */
export function plausiblePay(min: number, max: number): boolean {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= 0) return false;
  return min <= 0 || max <= min * 10;
}

/** Under this a range is a form's placeholder ($0 to $0, $1 to $2), not pay. */
const PLACEHOLDER_UNDER = 10;
/** Under this, pay that names no period is by the hour: the hourly ranges
 * postings give without the word run from $20 to $85. */
const HOURLY_UNDER = 100;
/** The least a year pays. From `HOURLY_UNDER` to here is a week's or a
 * month's pay, or thousands written short, which a range can't tell apart. */
const YEARLY_LEAST = 10_000;

export type PayReading = "placeholder" | "hour" | "year" | "neither";

/** What an amount is, given what the posting called it. Postings give hourly
 * pay without the word (Robinhood's interns, $45 to $45), and a "yearly" $45
 * printed as "$0k" (owner, 2026-12-10). */
export function readPayAmount(max: number, period: PayRange["period"]): PayReading {
  if (!(max >= PLACEHOLDER_UNDER)) return "placeholder";
  if (period === "hour" || max < HOURLY_UNDER) return "hour";
  return max < YEARLY_LEAST ? "neither" : "year";
}

/** A range as `readPayAmount` reads it; null when it is neither by the hour
 * nor by the year. */
export function soundPay<T extends Pick<PayRange, "min" | "max" | "period">>(range: T): T | null {
  const reading = readPayAmount(range.max, range.period);
  return reading === "hour" || reading === "year" ? { ...range, period: reading } : null;
}

/** A job's stored ranges, each as `soundPay` reads it. */
export function soundPayRanges(ranges: readonly PayRange[] | null | undefined): PayRange[] {
  return (ranges ?? []).flatMap((range) => soundPay(range) ?? []);
}

const SYMBOLS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JPY: "¥" };

/** "$166k–$195k" (owner, 2026-12-04); by the hour "$45–$60/hr"; other
 * currencies by code, "CAD 120k–150k". */
export function formatPayRange(range: Pick<PayRange, "min" | "max" | "currency" | "period">): string {
  const symbol = SYMBOLS[range.currency];
  const amount = (value: number) => (range.period === "hour"
    ? String(Math.round(value))
    : `${Math.round(value / 1000)}k`);
  const [low, high] = [amount(range.min), amount(range.max)];
  const both = low === high ? low : null;
  if (symbol) return both ? `${symbol}${both}${range.period === "hour" ? "/hr" : ""}`
    : `${symbol}${low}–${symbol}${high}${range.period === "hour" ? "/hr" : ""}`;
  return `${range.currency} ${both ?? `${low}–${high}`}${range.period === "hour" ? "/hr" : ""}`;
}

function cityKey(place: string): string {
  return place.split(",")[0]!.toLowerCase().replace(/\bcity\b/g, "").replace(/\s+/g, " ").trim();
}

/** The range a place falls under, by city or by a country it's in. */
export function rangeForPlace(place: string, ranges: readonly PayRange[]): PayRange | null {
  const key = cityKey(place);
  const lower = place.toLowerCase();
  return ranges.find((range) => range.places.some((covered) =>
    cityKey(covered) === key || (!covered.includes(",") && lower.includes(covered.toLowerCase())))) ?? null;
}

export const rangesNamePlaces = (ranges: readonly PayRange[]) => ranges.some((range) => range.places.length > 0);

/** The whole spread, "$108k–$176k", when the ranges share a currency and period. */
export function paySpread(ranges: readonly PayRange[]): string | null {
  const [first] = ranges;
  if (!first || ranges.some((range) => range.currency !== first.currency || range.period !== first.period)) return null;
  return formatPayRange({ ...first, min: Math.min(...ranges.map((range) => range.min)), max: Math.max(...ranges.map((range) => range.max)) });
}
