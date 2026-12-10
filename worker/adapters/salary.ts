import { formatPayRange, plausiblePay, readRangeTitle, soundPay, type PayRange } from "../../shared/pay-ranges";

export { extractSalaryFromHtml } from "../../shared/salary-text";

interface GreenhousePayRange {
  min_cents: number;
  max_cents: number;
  currency_type: string;
  title: string;
}

interface LeverSalaryRange {
  min: number;
  max: number;
  currency: string;
  interval: string;
}

function payPeriod(text: string): "hour" | "year" {
  return /\b(?:hour|hourly|hr)\b/i.test(text) ? "hour" : "year";
}

/** A structured range as the posting means it: null for a typo, a
 * placeholder, or pay that is neither by the hour nor by the year. */
function readRange(min: number, max: number, currency: string, says: string) {
  if (!plausiblePay(min, max)) return null;
  return soundPay({ min: Math.round(min), max: Math.round(max), currency: currency || "USD", period: payPeriod(says) });
}

const readGreenhouse = (range: GreenhousePayRange) =>
  readRange(range.min_cents / 100, range.max_cents / 100, range.currency_type, range.title ?? "");

/** The posting's structured range, written the same way as every other pay
 * string (`formatPayRange`). Null when the range is missing or unsound. */
export function formatGreenhouseSalary(range: GreenhousePayRange | undefined): string | null {
  const read = range ? readGreenhouse(range) : null;
  return read ? formatPayRange(read) : null;
}

/** Every range Greenhouse lists, each with the zone or places its title
 * names (pay by place, owner 2026-10-19). Null when it lists none. */
export function greenhousePayRanges(ranges: GreenhousePayRange[] | undefined): PayRange[] | null {
  if (!ranges?.length) return null;
  return ranges.flatMap((range) => {
    const read = readGreenhouse(range);
    return read ? [{ ...readRangeTitle(range.title), ...read }] : [];
  });
}

export function formatLeverSalary(range: LeverSalaryRange | undefined): string | null {
  const read = range ? readRange(range.min, range.max, range.currency, range.interval) : null;
  return read ? formatPayRange(read) : null;
}
