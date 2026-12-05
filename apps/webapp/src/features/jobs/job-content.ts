import { normalizeText } from "@pinkslip/core/job-format";

function normalizeHeading(value: string): string {
  return normalizeText(value)
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const REPEATED_DESCRIPTION_SECTION_LABELS = new Set([
  "about the role",
  "about the job",
  "job description",
]);

function isRepeatedDescriptionSectionLabel(value: string): boolean {
  return REPEATED_DESCRIPTION_SECTION_LABELS.has(normalizeHeading(value));
}

export function isDuplicateLeadingJobHeading(
  heading: string,
  context: { title?: string | null; companyName?: string | null } = {}
): boolean {
  const normalized = normalizeHeading(heading);
  if (!normalized) return false;

  if (isRepeatedDescriptionSectionLabel(heading)) return true;

  const title = normalizeHeading(context.title ?? "");
  const company = normalizeHeading(context.companyName ?? "");
  return normalized === title
    || normalized === company
    || Boolean(title && company && normalized === `${title} at ${company}`);
}

// Some sources (notably Greenhouse) return descriptions as entity-encoded HTML
// (e.g. "&lt;p&gt;…&lt;/p&gt;"), which otherwise renders as literal "<p>" text.
// Decode once when we see encoded tags but no real tags. The guard prevents
// double-decoding content that is already real HTML.
function decodeEntitiesIfEncoded(html: string): string {
  if (!/&lt;\/?[a-z]/i.test(html)) return html;
  if (/<[a-z][\s\S]*>/i.test(html)) return html;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = html;
  return textarea.value;
}

const SALARY_PATTERNS = [
  /(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\s*)?(?:\$|£|€|¥)\s*[\d,]+(?:\.\d{2})?(?:\s*[kK])?\s*(?:-|–|—|to)\s*(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\s*)?(?:\$|£|€|¥)\s*[\d,]+(?:\.\d{2})?(?:\s*[kK])?/gi,
  /\$[\d,]+(?:\.\d{2})?(?:\s*[kK])?\s*(?:\/\s*(?:yr|year|annually|annual|hr|hour|hourly))/gi,
];

// Names a browser still decodes when the semicolon is missing. The rest of the
// named references below count only with one. Anything not listed is left as
// written, which is what the salary patterns need: tags, dashes, spaces, and
// the currency symbols those patterns look for.
const LOOSE_ENTITIES: Record<string, string> = {
  AMP: "&",
  GT: ">",
  LT: "<",
  QUOT: "\"",
  amp: "&",
  gt: ">",
  lt: "<",
  nbsp: "\u00a0",
  pound: "\u00a3",
  quot: "\"",
  yen: "\u00a5",
};

const STRICT_ENTITIES: Record<string, string> = {
  MediumSpace: "\u205f",
  NewLine: "\n",
  NonBreakingSpace: "\u00a0",
  Tab: "\t",
  ThickSpace: "\u205f\u200a",
  ThinSpace: "\u2009",
  VeryThinSpace: "\u200a",
  dollar: "$",
  emsp: "\u2003",
  emsp13: "\u2004",
  emsp14: "\u2005",
  ensp: "\u2002",
  euro: "\u20ac",
  hairsp: "\u200a",
  mdash: "\u2014",
  ndash: "\u2013",
  numsp: "\u2007",
  puncsp: "\u2008",
  thinsp: "\u2009",
};

// Numeric references 0x80–0x9F are Windows-1252 characters, not Latin-1 controls.
// &#151; is an em dash, which is why an old posting's range still matches.
const WINDOWS_1252: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
};

const RAW_TEXT_TAGS = new Set(["iframe", "noembed", "noframes", "noscript", "script", "style", "xmp"]);
const RCDATA_TAGS = new Set(["textarea", "title"]);

function decodeNamedEntity(text: string, i: number): { char: string; end: number } | null {
  let acc = "";
  let best: { char: string; end: number } | null = null;
  for (let j = i + 1; j < text.length; j++) {
    const c = text[j];
    if (c === ";") {
      const value = LOOSE_ENTITIES[acc] ?? STRICT_ENTITIES[acc];
      return value !== undefined ? { char: value, end: j + 1 } : best;
    }
    if (!/[0-9A-Za-z]/.test(c)) return best;
    acc += c;
    const loose = LOOSE_ENTITIES[acc];
    if (loose !== undefined) best = { char: loose, end: j + 1 };
  }
  return best;
}

function decodeNumericEntity(text: string, i: number): { char: string; end: number } | null {
  if (text[i + 1] !== "#") return null;
  let j = i + 2;
  const hex = text[j] === "x" || text[j] === "X";
  if (hex) j += 1;
  const start = j;
  const digit = hex ? /[0-9a-f]/i : /[0-9]/;
  while (j < text.length && digit.test(text[j])) j += 1;
  if (j === start) return null;
  const digits = text.slice(start, j);
  const significant = digits.replace(/^0+/, "");
  let code = significant.length > 7 ? 0x110000 : Number.parseInt(digits, hex ? 16 : 10);
  if (text[j] === ";") j += 1;
  code = WINDOWS_1252[code] ?? code;
  const char = code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
    ? "\uFFFD"
    : String.fromCodePoint(code);
  return { char, end: j };
}

function decodeHtmlEntities(text: string): string {
  if (!text.includes("&")) return text;
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "&") continue;
    const decoded = decodeNumericEntity(text, i) ?? decodeNamedEntity(text, i);
    if (!decoded) continue;
    parts.push(text.slice(start, i), decoded.char);
    i = decoded.end - 1;
    start = decoded.end;
  }
  parts.push(text.slice(start));
  return parts.join("");
}

function endComment(input: string, i: number): number {
  let j = i + 4;
  if (input[j] === ">") return j + 1;
  if (input[j] === "-" && input[j + 1] === ">") return j + 2;
  while (j < input.length) {
    if (input.startsWith("-->", j)) return j + 3;
    if (input.startsWith("--!>", j)) return j + 4;
    j += 1;
  }
  return input.length;
}

function readTagName(input: string, i: number): string | null {
  if (!/[A-Za-z]/.test(input[i] ?? "")) return null;
  let j = i + 1;
  while (j < input.length && /[A-Za-z0-9]/.test(input[j])) j += 1;
  return input.slice(i, j).toLowerCase();
}

function endOfTag(input: string, i: number): number {
  let quote = "";
  for (let j = i; j < input.length; j++) {
    const c = input[j];
    if (quote) {
      if (c === quote) quote = "";
      continue;
    }
    if (c === "\"" || c === "'") {
      quote = c;
      continue;
    }
    if (c === ">") return j + 1;
  }
  return input.length;
}

function readUntilEndTag(input: string, i: number, tag: string): { index: number; text: string } {
  const closer = `</${tag}`;
  const lower = input.toLowerCase();
  let from = i;
  while (from < input.length) {
    const found = lower.indexOf(closer, from);
    if (found === -1) return { index: input.length, text: input.slice(i) };
    const boundary = input[found + closer.length];
    if (boundary !== undefined && !/[\s>/]/.test(boundary)) {
      from = found + closer.length;
      continue;
    }
    return { index: endOfTag(input, found + closer.length), text: input.slice(i, found) };
  }
  return { index: input.length, text: input.slice(i) };
}

// The text `textContent` would expose. Encoded documents ("&lt;p&gt;…") are
// decoded once first, the same guard as `decodeEntitiesIfEncoded`, and then
// tags are read rather than searched, so a literal "< $150,000 - $180,000 >"
// stays text and a salary inside a comment, attribute, or <template> does not.
function textFromJobHtml(html: string): string {
  const encoded = /&lt;\/?[a-z]/i.test(html) && !/<[a-z][\s\S]*>/i.test(html);
  const input = encoded ? decodeHtmlEntities(html) : html;
  const parts: string[] = [];
  let templateDepth = 0;
  let i = 0;

  while (i < input.length) {
    const lt = input.indexOf("<", i);
    if (lt === -1) {
      if (templateDepth === 0) parts.push(decodeHtmlEntities(input.slice(i)));
      break;
    }
    if (templateDepth === 0 && lt > i) parts.push(decodeHtmlEntities(input.slice(i, lt)));

    if (input.startsWith("<!--", lt)) {
      i = endComment(input, lt);
      continue;
    }
    if (input.startsWith("<!", lt) || input.startsWith("<?", lt)) {
      const end = input.indexOf(">", lt + 2);
      i = end === -1 ? input.length : end + 1;
      continue;
    }

    const closing = input.startsWith("</", lt);
    const nameStart = lt + (closing ? 2 : 1);
    const name = readTagName(input, nameStart);
    if (!name) {
      if (templateDepth === 0) parts.push("<");
      i = lt + 1;
      continue;
    }

    const after = endOfTag(input, nameStart + name.length);
    if (closing) {
      if (name === "template" && templateDepth > 0) templateDepth -= 1;
      i = after;
      continue;
    }
    if (name === "template") {
      templateDepth += 1;
      i = after;
      continue;
    }
    if (name === "plaintext") {
      if (templateDepth === 0) parts.push(input.slice(after));
      break;
    }
    if (RAW_TEXT_TAGS.has(name) || RCDATA_TAGS.has(name)) {
      const raw = readUntilEndTag(input, after, name);
      if (templateDepth === 0) {
        parts.push(RCDATA_TAGS.has(name) ? decodeHtmlEntities(raw.text) : raw.text);
      }
      i = raw.index;
      continue;
    }
    i = after;
  }

  return parts.join("");
}

export function extractSalaryFromHtml(html: string | null | undefined): string | null {
  if (!html) return null;
  const text = normalizeText(textFromJobHtml(html));
  if (!text) return null;

  const matches: string[] = [];
  for (const pattern of SALARY_PATTERNS) {
    const found = text.match(pattern);
    if (!found) continue;
    for (const match of found) {
      const cleaned = normalizeText(match);
      const numbers = cleaned.match(/[\d,]+/g) ?? [];
      const maxValue = Math.max(...numbers.map((value) => parseInt(value.replace(/,/g, ""), 10)));
      if (Number.isFinite(maxValue) && maxValue >= 1000) {
        matches.push(cleaned);
      }
    }
  }

  const unique = [...new Set(matches)];
  if (unique.length === 0) return null;
  return unique.slice(0, 2).join(" · ");
}

export function extractPlainTextFromHtml(html: string | null | undefined): string {
  if (!html) return "";
  const div = document.createElement("div");
  div.innerHTML = decodeEntitiesIfEncoded(html);
  return normalizeText(div.textContent ?? "");
}

const ALLOWED_TAGS = new Set([
  "A",
  "B",
  "BR",
  "DIV",
  "EM",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "I",
  "LI",
  "OL",
  "P",
  "SECTION",
  "SPAN",
  "STRONG",
  "U",
  "UL",
]);

const BLOCK_TAGS = new Set(["DIV", "P", "SECTION", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "H5", "H6"]);

function unwrapElement(el: Element) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

function isBoilerplateBlock(text: string): boolean {
  return /equal opportunity|reasonable accommodation|pay transparency|privacy notice|applicant privacy|do not discriminate|diversity and inclusion|diversity, equity/i.test(text);
}

// Only treat a block as removable boilerplate when it is *mostly* boilerplate.
// Otherwise an outer container that merely contains an EEO paragraph (common with
// Greenhouse, which wraps the whole posting in one <div>) would delete the entire
// description. Containers that wrap substantial non-boilerplate content are kept;
// the boilerplate paragraphs inside them get removed individually.
function blockIsMostlyBoilerplate(el: Element): boolean {
  const text = normalizeText(el.textContent ?? "");
  if (!isBoilerplateBlock(text)) return false;
  for (const child of Array.from(
    el.querySelectorAll("p, li, ul, ol, div, section, h1, h2, h3, h4, h5, h6")
  )) {
    const childText = normalizeText(child.textContent ?? "");
    if (childText.length > 40 && !isBoilerplateBlock(childText)) {
      return false;
    }
  }
  return true;
}

function sanitizeUrl(value: string): string | null {
  try {
    const url = new URL(value, window.location.origin);
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") {
      return url.href;
    }
  } catch {
    return null;
  }
  return null;
}

const HEADING_ACRONYMS: Record<string, string> = {
  ai: "AI",
  api: "API",
  apis: "APIs",
  eeo: "EEO",
  ios: "iOS",
  ml: "ML",
  qa: "QA",
  sql: "SQL",
  sre: "SRE",
  ui: "UI",
  us: "US",
  usa: "USA",
  ux: "UX",
};

function humanizeAllCapsHeading(value: string): string {
  const text = normalizeText(value);
  const letters = [...text].filter((character) => /\p{L}/u.test(character)).join("");
  if (!letters || letters !== letters.toLocaleUpperCase() || letters === letters.toLocaleLowerCase()) {
    return text;
  }

  let firstWord = true;
  return text.toLocaleLowerCase().replace(/[\p{L}\p{N}]+/gu, (word) => {
    const replacement = HEADING_ACRONYMS[word]
      ?? (firstWord ? `${word.charAt(0).toLocaleUpperCase()}${word.slice(1)}` : word);
    firstWord = false;
    return replacement;
  }).replace(/\bR&d\b/g, "R&D");
}

export function normalizedDescriptionHeadingLevel(level: number, minimumLevel: number): number {
  const boundedLevel = Math.min(6, Math.max(1, Math.round(level)));
  const boundedMinimum = Math.min(6, Math.max(1, Math.round(minimumLevel)));
  return Math.min(6, boundedLevel + Math.max(0, 3 - boundedMinimum));
}

function normalizeDescriptionHeadingLevels(root: DocumentFragment): void {
  const headings = Array.from(root.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6"));
  if (headings.length === 0) return;
  const minimumLevel = Math.min(...headings.map((heading) => Number(heading.tagName.slice(1))));

  for (const heading of headings) {
    const level = Number(heading.tagName.slice(1));
    const normalizedLevel = normalizedDescriptionHeadingLevel(level, minimumLevel);
    if (normalizedLevel === level) continue;
    const replacement = heading.ownerDocument.createElement(`h${normalizedLevel}`);
    while (heading.firstChild) replacement.appendChild(heading.firstChild);
    heading.replaceWith(replacement);
  }
}

export function sanitizeJobDescriptionHtml(
  html: string | null | undefined,
  context: { title?: string | null; companyName?: string | null } = {}
): string {
  if (!html) return "";

  const template = document.createElement("template");
  template.innerHTML = decodeEntitiesIfEncoded(html);

  template.content.querySelectorAll("script, style, iframe, object, embed, img, video, audio, form, input, button").forEach((el) => {
    el.remove();
  });

  for (const el of Array.from(template.content.querySelectorAll("*"))) {
    // Skip elements already removed via an ancestor in a previous iteration.
    if (!template.content.contains(el)) continue;

    if (BLOCK_TAGS.has(el.tagName) && blockIsMostlyBoilerplate(el)) {
      el.remove();
      continue;
    }

    if (!ALLOWED_TAGS.has(el.tagName)) {
      unwrapElement(el);
      continue;
    }

    // Capture the link target BEFORE stripping attributes — otherwise the href is
    // already gone and the link resolves to the app's own origin.
    const originalHref = el.tagName === "A" ? el.getAttribute("href") : null;

    for (const attr of Array.from(el.attributes)) {
      el.removeAttribute(attr.name);
    }

    if (el.tagName === "A") {
      const href = originalHref ? sanitizeUrl(originalHref) : null;
      if (href) {
        el.setAttribute("href", href);
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      } else {
        unwrapElement(el);
      }
    }
  }

  template.content.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6").forEach((el) => {
    if (!normalizeText(el.textContent ?? "")) el.remove();
  });

  // This section label is already supplied by the app. Some ATS descriptions
  // repeat it after a short company introduction instead of at the first node.
  template.content.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((heading) => {
    if (isRepeatedDescriptionSectionLabel(heading.textContent ?? "")) {
      heading.remove();
      return;
    }
    const humanized = humanizeAllCapsHeading(heading.textContent ?? "");
    if (humanized !== normalizeText(heading.textContent ?? "")) heading.textContent = humanized;
  });

  // The page already establishes the role and its "About the role" section.
  // Remove only matching headings at the very start of the ATS content, while
  // preserving meaningful headings such as Responsibilities or Qualifications.
  while (true) {
    const firstTextNode = findFirstMeaningfulTextNode(template.content);
    const leadingHeading = firstTextNode?.parentElement?.closest("h1, h2, h3, h4, h5, h6");
    if (!leadingHeading || !isDuplicateLeadingJobHeading(leadingHeading.textContent ?? "", context)) break;
    leadingHeading.remove();
  }

  // "About the role" is the page's h2. Preserve the ATS's relative outline,
  // but shift its highest remaining heading below that app-owned section.
  normalizeDescriptionHeadingLevels(template.content);

  return template.innerHTML.trim();
}

function findFirstMeaningfulTextNode(root: Node): Text | null {
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === 3 && normalizeText(child.textContent ?? "")) {
      return child as Text;
    }
    const nested = findFirstMeaningfulTextNode(child);
    if (nested) return nested;
  }
  return null;
}
