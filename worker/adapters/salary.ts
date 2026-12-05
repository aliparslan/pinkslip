import { formatPayRange, plausiblePay, readRangeTitle, type PayRange } from "../../shared/pay-ranges";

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

/** The posting's structured range, written the same way as every other pay
 * string (`formatPayRange`). Null when the range is missing or a typo. */
export function formatGreenhouseSalary(range: GreenhousePayRange | undefined): string | null {
  if (!range || !plausiblePay(range.min_cents, range.max_cents)) return null;
  return formatPayRange({
    min: Math.round(range.min_cents / 100),
    max: Math.round(range.max_cents / 100),
    currency: range.currency_type || "USD",
    period: payPeriod(range.title ?? ""),
  });
}

/** Every range Greenhouse lists, each with the zone or places its title
 * names (pay by place, owner 2026-10-19). Null when it lists none. */
export function greenhousePayRanges(ranges: GreenhousePayRange[] | undefined): PayRange[] | null {
  if (!ranges?.length) return null;
  return ranges
    .filter((range) => plausiblePay(range.min_cents, range.max_cents))
    .map((range) => ({
      ...readRangeTitle(range.title),
      min: Math.round(range.min_cents / 100),
      max: Math.round(range.max_cents / 100),
      currency: range.currency_type || "USD",
      period: payPeriod(range.title ?? ""),
    }));
}

export function formatLeverSalary(range: LeverSalaryRange | undefined): string | null {
  if (!range || !plausiblePay(range.min, range.max)) return null;
  return formatPayRange({
    min: range.min,
    max: range.max,
    currency: range.currency || "USD",
    period: payPeriod(range.interval),
  });
}
