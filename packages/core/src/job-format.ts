/* Display formatting for job fields, shared by the web and iOS apps. Pure
   string work only: no DOM, so it runs in a Worker or under React Native. */

import { plausiblePay, readPayAmount } from "@pinkslip/domain/pay-ranges";
import { US_STATES } from "./resume-fields";

export function normalizeText(value: string): string {
  return value.replace(/ /g, " ").replace(/\s+/g, " ").trim();
}

const STATE_CODES = new Set(US_STATES.map((state) => state.value));

const LOCATION_ABBREVIATIONS: Record<string, string> = {
  California: "CA",
  Colorado: "CO",
  "District of Columbia": "DC",
  Georgia: "GA",
  Illinois: "IL",
  Massachusetts: "MA",
  "New York": "NY",
  Texas: "TX",
  Washington: "WA",
};

// "BELLEVUE" or "SAN FRANCISCO" from feeds that shout; short codes such as
// "NYC" or "WA" stay as they are.
function titleCaseShouting(value: string): string {
  if (!/^[A-Z][A-Z .'-]{3,}$/.test(value)) return value;
  return value.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (_match, gap: string, letter: string) => gap + letter.toUpperCase());
}

/** What a board writes when it has no place to give. ("NA" alone can mean
 * North America, so it stays.) */
const NO_PLACE = /^(?:n\/a|none|unknown|tb[da]|not (?:specified|applicable|available)|-+)$/i;

function normalizeLocationPart(value: string): string {
  let part = normalizeText(value);
  if (NO_PLACE.test(part)) return "";
  // Country first ("US, WA, Seattle"), as Amazon writes it.
  const countryFirst = part.match(/^(?:US|USA),\s*([A-Za-z]{2}),\s*(.+)$/);
  if (countryFirst) part = `${countryFirst[2]}, ${countryFirst[1].toUpperCase()}`;
  part = part.split(/\s*,\s*/).map(titleCaseShouting).join(", ")
    .replace(/\s*\((?:US|USA|United States)\)\s*$/i, "")
    .replace(/\s+-\s+(?:US|USA|United States)\s*$/i, "")
    .replace(/,?\s+(?:US|USA|United States(?: of America)?)\s*$/i, "")
    .trim();

  if (/^(?:remote|remote anywhere|anywhere remote)$/i.test(part)) return "Remote";
  if (/^remote[- ]friendly\s*\(travel[- ]required\)$/i.test(part)) {
    return "Remote-friendly (travel)";
  }
  if (/^remote[- ]friendly$/i.test(part)) return "Remote-friendly";
  part = part.replace(/^New York City(?=,|$)/i, "New York");

  for (const [state, abbreviation] of Object.entries(LOCATION_ABBREVIATIONS)) {
    part = part.replace(new RegExp(`,\\s*${state}$`, "i"), `, ${abbreviation}`);
  }
  // A state code some feeds write in title case: "San Francisco, Ca".
  part = part.replace(/,\s*([A-Z][a-z])$/, (match, code: string) =>
    STATE_CODES.has(code.toUpperCase()) ? `, ${code.toUpperCase()}` : match);

  return part;
}

/** Every place a posting lists, cleaned and without repeats, in the
 * posting's order. Rows summarize these; the job page lists them all. */
export function jobLocationParts(location: string | null | undefined): string[] {
  if (!location) return [];
  const parts = location
    .split(/\s*(?:;|\||\s\/\s)\s*/)
    .map(normalizeLocationPart)
    .filter(Boolean);
  return [...new Set(parts.map((part) => part.toLowerCase()))]
    .map((key) => parts.find((part) => part.toLowerCase() === key) as string);
}

const OTHER_COUNTRIES = /\b(canada|mexico|brazil|argentina|chile|colombia|peru|united kingdom|uk|england|scotland|wales|ireland|germany|france|spain|portugal|netherlands|belgium|switzerland|austria|poland|sweden|denmark|norway|finland|italy|czech( republic)?|czechia|romania|hungary|greece|turkey|israel|india|pakistan|singapore|japan|korea|china|hong kong|taiwan|australia|new zealand|philippines|vietnam|indonesia|malaysia|thailand|uae|united arab emirates|dubai|saudi arabia|egypt|nigeria|kenya|south africa|emea|apac|latam|europe)\b/i;

/** A place in another country: "Canada - Remote", "London, UK", or one that
 * ends in a country code other than US ("Toronto, ON, CA", "Bengaluru, KA,
 * IN"). A place that names no country ("Remote", "Sunnyvale") isn't. */
export function isPlaceAbroad(place: string): boolean {
  const coded = /,\s*[^,]+,\s*([A-Za-z]{2})$/.exec(place);
  if (coded) return coded[1]!.toUpperCase() !== "US";
  // "Remote - US or Canada" is in the US too.
  return OTHER_COUNTRIES.test(place) && !/\b(united states|usa)\b/i.test(place) && !/\bUS\b/.test(place);
}

/** The same places with ones abroad last, otherwise in the posting's order. */
export function placesAbroadLast<T>(places: readonly T[], place: (entry: T) => string = String): T[] {
  return [...places.filter((entry) => !isPlaceAbroad(place(entry))), ...places.filter((entry) => isPlaceAbroad(place(entry)))];
}

// ATS feeds often send a long list (sometimes with country names repeated).
// Keep the first meaningful place visible and summarize the rest for feed rows;
// the full source location remains available on the job detail screen.
// Pinkslip is for the US, so places abroad go last (owner, 2026-11-04: a row
// read "Canada - Remote +3" for a job that's also remote in the US).
export function formatJobLocation(location: string | null | undefined): string | null {
  const unique = placesAbroadLast(jobLocationParts(location));
  if (unique.length === 0) return null;
  if (unique.length === 1) return unique[0];

  const remoteIndex = unique.findIndex((part) => part === "Remote");
  if (remoteIndex >= 0) {
    return `Remote +${unique.length - 1}`;
  }
  if (unique.length === 2 && `${unique[0]} + ${unique[1]}`.length <= 34) {
    return `${unique[0]} + ${unique[1]}`;
  }
  return `${unique[0]} +${unique.length - 1}`;
}

const CURRENCY_SYMBOLS: Record<string, string> = { USD: "$", GBP: "£", EUR: "€", JPY: "¥" };

/* Some feeds put the currency after the range ("144,000 - 194,000 USD");
   move it in front of each amount so every row reads "$144K–194K". */
function currencyFirst(salary: string): string {
  return salary.replace(
    /([$£€¥]\s*)?(\d(?:[\d,]*\d)?(?:\.\d+)?\s*[kK]?)\s*(-|–|—|to)\s*([$£€¥]\s*)?(\d(?:[\d,]*\d)?(?:\.\d+)?\s*[kK]?)\s*\b(USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\b/gi,
    (match: string, before: string | undefined, low: string, dash: string, after: string | undefined, high: string, code: string) => {
      if (before || after) return match;
      const unit = CURRENCY_SYMBOLS[code.toUpperCase()] ?? `${code.toUpperCase()} `;
      return `${unit}${low} ${dash} ${unit}${high}`;
    },
  );
}

/* ATS feeds disagree on range punctuation ("$114,000 - $184,000",
   "$114,000—$184,000", "120K to 150K"); normalize every range to a bare
   en dash so adjacent feed rows always match. */
export function normalizeSalaryText(salary: string | null | undefined): string | null {
  if (!salary) return null;
  const cleaned = currencyFirst(salary
    .replace(/\s+/g, " ")
    .trim());
  if (!cleaned) return null;

  // Compensation feeds also emit non-salary benefits such as "Offers Equity"
  // and "Offers Commission" in the salary slot. Display only an actual
  // numeric amount/range; descriptive compensation belongs in the listing.
  const currency = "(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\\s*)?(?:[$£€¥]\\s*)?";
  // Digits may carry thousands commas but never end on one ("$278,000,").
  const amount = "\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?\\s*[kK]?";
  const period = "(?:\\s*(?:/|per\\s+)(?:yr|year|annually|annual|hr|hour|hourly))?";
  const range = new RegExp(`${currency}${amount}\\s*(?:-|–|—|to)\\s*${currency}${amount}${period}`, "i");
  const single = new RegExp(`(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\\s*)?(?:[$£€¥]\\s*)${amount}${period}`, "i");
  const numeric = cleaned.match(range)?.[0] ?? cleaned.match(single)?.[0] ?? null;
  if (!numeric) return null;

  const values = numeric.match(/\d(?:[\d,]*\d)?(?:\.\d+)?\s*[kK]?/g) ?? [];
  const plausible = values.some((token) => {
    const inThousands = /[kK]\b/.test(token);
    const value = Number.parseFloat(token.replace(/,/g, "").replace(/[kK]\b/, ""));
    return Number.isFinite(value) && (inThousands || value >= 1_000);
  });
  if (!plausible && !/[$£€¥]|\b(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\b/i.test(numeric)) return null;

  return numeric
    .replace(/(\d[\d,.]*(?:\s?[kK])?)(?:\s+to\s+|\s*[-–—]\s*)([$£€¥]?\s?\d)/g, "$1–$2")
    .replace(/([$£€¥])\s+(\d)/g, "$1$2")
    .trim();
}

export function formatCompactSalaryText(salary: string | null | undefined): string | null {
  const normalized = normalizeSalaryText(salary);
  if (!normalized) return null;

  // When an ATS supplies multiple geographic bands, keep the primary band in
  // the row; the full source value remains visible on the detail page.
  const primaryBand = normalized.split(/\s+[·•|]\s+/)[0] ?? normalized;
  // Feeds write thousands with commas ("$147,000") or without ("$147000").
  const compact = primaryBand.replace(/([$£€¥])?(\d{1,3}(?:,\d{3})+|\d{5,7})(?:\.\d+)?/g, (_match: string, currency: string | undefined, amount: string) => {
    const thousands = Math.round(Number(amount.replace(/,/g, "")) / 1000);
    return `${currency ?? ""}${thousands}k`;
  });
  const displayed = payDisplay(compact);
  return implausibleDisplay(displayed) ? null : soundDisplay(displayed, salary ?? "");
}

const SAYS_HOUR = /\b(?:hour|hourly|hr)\b|\/\s?hr?\b/i;
const SAYS_YEAR = /\b(?:year|yearly|yr|annual|annually|annum)\b/i;
const SAYS_OTHER_PERIOD = /(?:\bper|\ba|\/)\s?(?:day|week|month)\b|\b(?:daily|weekly|biweekly|monthly)\b/i;
const MILLIONS = /\d\s?(?:MM?\b|million\b)/;

/** Pay text as `readPayAmount` reads it: nothing for a placeholder ("$0k",
 * "$1–$2"); "/hr" on hourly pay that doesn't say so; nothing for a week's or
 * a month's pay the row would print as a year's. "$120–$180" with no period
 * stays: it's thousands written short as often as anything. */
function soundDisplay(pay: string, source: string): string | null {
  const amounts = displayAmounts(pay);
  if (amounts.length === 0) return pay;
  const top = Math.max(...amounts);
  const reading = readPayAmount(top, SAYS_HOUR.test(source) ? "hour" : "year");
  if (reading === "placeholder" || MILLIONS.test(source)) return null;
  if (SAYS_OTHER_PERIOD.test(source)) return SAYS_OTHER_PERIOD.test(pay) ? pay : null;
  if (reading === "hour") return SAYS_HOUR.test(pay) ? pay : `${pay}/hr`;
  if (reading === "neither") return top < 1_000 || SAYS_YEAR.test(source) ? pay : null;
  return pay;
}

/** The amounts in a display string, with a trailing k meaning thousands. */
function displayAmounts(pay: string): number[] {
  return [...pay.matchAll(/(\d+(?:\.\d+)?)(k)?/gi)].flatMap((match) => {
    const value = Number(match[1]);
    if (!Number.isFinite(value)) return [];
    return [match[2] ? value * 1000 : value];
  });
}

function implausibleDisplay(pay: string): boolean {
  const amounts = displayAmounts(pay);
  if (amounts.length < 2) return false;
  return !plausiblePay(Math.min(...amounts), Math.max(...amounts));
}

/** Pay as every screen writes it (owner, 2026-12-04): both ends whole, a
 * lowercase k, a tight en dash: "$250k–$300k", "$45–$60/hr". A range
 * with the symbol or the k only once ("$295–445K") read as $295. */
function payDisplay(pay: string): string {
  return pay
    .replace(/(\d)\s?K\b/g, "$1k")
    // "$120–150k" → "$120k–150k": the k a feed wrote once goes on both ends.
    .replace(/^([$£€¥]?)(\d+(?:\.\d+)?)–([$£€¥]?)(\d+(?:\.\d+)?)k\b/, "$1$2k–$3$4k")
    // "$120k–150k" → "$120k–$150k".
    .replace(/^([$£€¥])(\d+(?:\.\d+)?k?)–(\d)/, "$1$2–$1$3")
    // "$85–$85" → "$85": one amount is not a range.
    .replace(/^([$£€¥]?\d+(?:\.\d+)?k?)–\1(?![\d.k])/, "$1");
}

/* Cities a reader knows without a state. Rows drop the state for these to
   save width; everything else keeps "City, ST". */
const WELL_KNOWN_CITIES = new Set([
  "New York",
  "Brooklyn",
  "San Francisco",
  "Palo Alto",
  "Mountain View",
  "Menlo Park",
  "Sunnyvale",
  "San Jose",
  "Los Angeles",
  "Seattle",
  "Chicago",
  "Boston",
  "Austin",
  "Denver",
  "Atlanta",
]);

/** A feed row's location: formatJobLocation, then "New York" rather than
 * "New York, NY" for cities everyone knows. */
export function formatRowLocation(location: string | null | undefined): string | null {
  const formatted = formatJobLocation(location);
  if (!formatted) return null;
  return formatted.replace(/([A-Z][A-Za-z .'-]*?), ([A-Z]{2})\b/g, (match, city: string) =>
    WELL_KNOWN_CITIES.has(city) ? city : match,
  );
}

/** A row's pay: the compact range, both ends written out, "$160k–$190k"
 * (owner, 2026-12-04: "$160–190K" read as $160). */
export function formatRowSalary(salary: string | null | undefined): string | null {
  return formatCompactSalaryText(salary);
}

export interface PayBand {
  /** Where the band applies, when the posting says ("New York", "Remote"). */
  region: string | null;
  /** The band in row form: "$160k–$190k", "$55/hr". */
  amount: string;
}

/** The pay bands a posting lists, such as "New York: $160,000 - $190,000 |
 * Remote: $140,000 - $170,000", each with its region when one is named.
 * One band, or none, is the common case. */
export function jobPayBands(salary: string | null | undefined): PayBand[] {
  if (!salary) return [];
  const bands: PayBand[] = [];
  for (const part of salary.split(/\s*(?:\||;|·|•|\n)\s*/)) {
    const amount = formatRowSalary(part);
    if (!amount || bands.some((band) => band.amount === amount && !band.region)) continue;
    const label = part.slice(0, part.search(/(?:USD|CAD|GBP|EUR)?\s*[$£€¥]|\d/)).replace(/[\s:–—-]+$/, "").trim();
    bands.push({ region: /[a-z]/i.test(label) ? normalizeText(label) : null, amount });
  }
  return bands;
}
