import { plausiblePay } from "./pay-ranges";

const SALARY_PATTERNS = [
  /(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\s*)?(?:\$|£|€|¥)\s*[\d,]+(?:\.\d{2})?(?:\s*[kK])?\s*(?:-|–|—|to)\s*(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\s*)?(?:\$|£|€|¥)\s*[\d,]+(?:\.\d{2})?(?:\s*[kK])?/gi,
  /\$[\d,]+(?:\.\d{2})?(?:\s*[kK])?\s*(?:\/\s*(?:yr|year|annually|annual|hr|hour|hourly))/gi,
  /\b[\d,]+(?:\.\d{2})?\s*(?:-|–|—|to)\s*[\d,]+(?:\.\d{2})?\s*(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)(?:\s+(?:annually|annual|yearly|hourly))?/gi,
];

function parseSalaryMagnitude(token: string): number {
  const normalized = token.trim();
  const hasThousandsSuffix = /[kK]\b/.test(normalized);
  const numeric = Number.parseFloat(normalized.replace(/,/g, "").replace(/[kK]\b/, ""));
  if (!Number.isFinite(numeric)) return Number.NaN;
  return hasThousandsSuffix ? numeric * 1000 : numeric;
}

function normalizeHtmlText(html: string): string {
  return html
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&ndash;|&mdash;|&#821[12];/gi, " – ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, "\"")
    .replace(/\s+/g, " ")
    .trim();
}

/** The pay string inside a posting's HTML. String work only, so the worker
 * and the website read the same ranges. A spread `plausiblePay` rejects is
 * left out. */
export function extractSalaryFromHtml(html: string | null | undefined): string | null {
  if (!html) return null;

  const text = normalizeHtmlText(html);
  if (!text) return null;

  const matches: string[] = [];
  for (const pattern of SALARY_PATTERNS) {
    pattern.lastIndex = 0;
    const found = text.match(pattern);
    if (!found) continue;

    for (const match of found) {
      const cleaned = match.replace(/\s+/g, " ").trim();
      const numbers = cleaned.match(/[\d,]+(?:\.\d{2})?(?:\s*[kK])?/g) ?? [];
      const magnitudes = numbers.map(parseSalaryMagnitude).filter((value) => Number.isFinite(value));
      const maxValue = Math.max(...magnitudes);
      if (!Number.isFinite(maxValue) || maxValue < 1000) continue;
      if (magnitudes.length >= 2 && !plausiblePay(Math.min(...magnitudes), Math.max(...magnitudes))) continue;
      matches.push(cleaned);
    }
  }

  const unique = [...new Set(matches)];
  if (unique.length === 0) return null;
  return unique.slice(0, 2).join(" · ");
}
