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
function isEncodedMarkup(html: string): boolean {
  return /&lt;\/?[a-z]/i.test(html) && !/<[a-z][\s\S]*>/i.test(html);
}

function decodeEntitiesIfEncoded(html: string): string {
  if (!isEncodedMarkup(html)) return html;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = html;
  return textarea.value;
}

// Names a posting actually uses. The HTML4 ones (and their uppercase aliases)
// are accepted without a semicolon; later names are not. Lookup is
// case-sensitive, as in the HTML table.
const CHARACTER_REFERENCES: Record<string, string> = {
  amp: "&", AMP: "&",
  lt: "<", LT: "<",
  gt: ">", GT: ">",
  quot: "\"", QUOT: "\"",
  apos: "'",
  nbsp: "\u00a0",
  ndash: "\u2013",
  mdash: "\u2014",
  minus: "\u2212",
  pound: "\u00a3",
  euro: "\u20ac",
  yen: "\u00a5",
  dollar: "$",
  thinsp: "\u2009",
  ensp: "\u2002",
  emsp: "\u2003",
  Tab: "\t",
  NewLine: "\n",
};

const OPTIONAL_REFERENCE = new Set([
  "amp", "AMP", "lt", "LT", "gt", "GT", "quot", "QUOT", "nbsp", "pound", "yen",
]);

// Numeric references in 0x80–0x9F are Windows-1252, so &#151; is an em dash.
const WINDOWS_1252: Record<number, number> = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026,
  0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160,
  0x8b: 0x2039, 0x8c: 0x0152, 0x8e: 0x017d, 0x91: 0x2018, 0x92: 0x2019,
  0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
  0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a, 0x9c: 0x0153,
  0x9e: 0x017e, 0x9f: 0x0178,
};

function decodeReferenceCodePoint(code: number): string {
  if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "\ufffd";
  if (code >= 0x80 && code <= 0x9f) {
    const mapped = WINDOWS_1252[code];
    return mapped == null ? "\ufffd" : String.fromCodePoint(mapped);
  }
  return String.fromCodePoint(code);
}

function readNumericReference(value: string, start: number): { text: string; next: number } | null {
  let index = start + 2;
  const hex = value[index] === "x" || value[index] === "X";
  if (hex) index += 1;
  const digitsStart = index;
  const digit = hex ? /[0-9a-f]/i : /[0-9]/;
  while (index < value.length && digit.test(value[index] ?? "")) index += 1;
  if (index === digitsStart) return null;
  const code = Number.parseInt(value.slice(digitsStart, index), hex ? 16 : 10);
  if (value[index] === ";") index += 1;
  return { text: decodeReferenceCodePoint(code), next: index };
}

function readCharacterReference(value: string, start: number): { text: string; next: number } | null {
  if (value[start + 1] === "#") return readNumericReference(value, start);
  let end = start + 1;
  while (end < value.length && /[A-Za-z0-9]/.test(value[end] ?? "")) end += 1;
  const name = value.slice(start + 1, end);
  if (!name) return null;
  let matched = "";
  for (let length = name.length; length > 0; length -= 1) {
    const candidate = name.slice(0, length);
    if (Object.hasOwn(CHARACTER_REFERENCES, candidate)) {
      matched = candidate;
      break;
    }
  }
  if (!matched) return null;
  const after = start + 1 + matched.length;
  const semicolon = value[after] === ";";
  if (!semicolon && !OPTIONAL_REFERENCE.has(matched)) return null;
  return { text: CHARACTER_REFERENCES[matched] ?? "", next: after + (semicolon ? 1 : 0) };
}

function decodeCharacterReferences(value: string): string {
  let out = "";
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) !== 38) {
      out += value[index];
      continue;
    }
    const decoded = readCharacterReference(value, index);
    if (!decoded) {
      out += "&";
      continue;
    }
    out += decoded.text;
    index = decoded.next - 1;
  }
  return out;
}

// textContent keeps the source of these elements and does not decode
// references inside them. textarea and title are the exception: they do.
const RAW_TEXT_TAGS = new Set(["script", "style", "xmp", "iframe", "noembed", "noframes", "noscript", "plaintext"]);
const RCDATA_TAGS = new Set(["textarea", "title"]);

function isMarkupStart(html: string, index: number): boolean {
  const next = html[index + 1];
  if (!next) return false;
  return next === "!" || next === "?" || next === "/" || /[A-Za-z]/.test(next);
}

function skipToGt(html: string, index: number): number {
  const gt = html.indexOf(">", index);
  return gt === -1 ? html.length : gt + 1;
}

function skipCommentLike(html: string, index: number): number {
  if (html.startsWith("<!--", index)) {
    if (html[index + 4] === ">") return Math.min(html.length, index + 5);
    if (html.startsWith("<!--->", index)) return index + 6;
    const end = html.indexOf("-->", index + 4);
    return end === -1 ? html.length : end + 3;
  }
  return skipToGt(html, index);
}

function readTagName(html: string, index: number): number {
  let end = index;
  while (end < html.length && /[A-Za-z0-9:-]/.test(html[end] ?? "")) end += 1;
  return end;
}

function skipAttributeValue(html: string, index: number): number {
  let cursor = index;
  while (cursor < html.length && /\s/.test(html[cursor] ?? "")) cursor += 1;
  const quote = html[cursor];
  if (quote === "\"" || quote === "'") {
    const end = html.indexOf(quote, cursor + 1);
    return end === -1 ? html.length : end + 1;
  }
  if (quote === ">") return cursor;
  while (cursor < html.length && !/\s/.test(html[cursor] ?? "") && html[cursor] !== ">") cursor += 1;
  return cursor;
}

function skipStartTag(html: string, index: number): number {
  let cursor = index;
  while (cursor < html.length) {
    const character = html[cursor];
    if (character === ">") return cursor + 1;
    if (character === "/" && html[cursor + 1] === ">") return cursor + 2;
    if (character === "=") {
      cursor = skipAttributeValue(html, cursor + 1);
      continue;
    }
    cursor += 1;
  }
  return cursor;
}

function readUntilEndTag(html: string, index: number, name: string): { content: string; next: number } {
  const rest = html.slice(index);
  const match = new RegExp(`</${name}(?=$|[\\s>/])`, "i").exec(rest);
  if (!match) return { content: rest, next: html.length };
  return { content: rest.slice(0, match.index), next: skipToGt(html, index + match.index) };
}

function skipNested(html: string, index: number, name: string): number {
  let cursor = index;
  let depth = 1;
  while (cursor < html.length && depth > 0) {
    const lt = html.indexOf("<", cursor);
    if (lt === -1) return html.length;
    if (!isMarkupStart(html, lt)) {
      cursor = lt + 1;
      continue;
    }
    const next = html[lt + 1];
    if (next === "!" || next === "?") {
      cursor = skipCommentLike(html, lt);
      continue;
    }
    if (next === "/") {
      const nameEnd = readTagName(html, lt + 2);
      const endName = html.slice(lt + 2, nameEnd).toLowerCase();
      cursor = skipToGt(html, nameEnd);
      if (endName === name) depth -= 1;
      continue;
    }
    const nameEnd = readTagName(html, lt + 1);
    const startName = html.slice(lt + 1, nameEnd).toLowerCase();
    cursor = skipStartTag(html, nameEnd);
    if (startName === "plaintext") return html.length;
    if (RAW_TEXT_TAGS.has(startName) || RCDATA_TAGS.has(startName)) {
      cursor = readUntilEndTag(html, cursor, startName).next;
      continue;
    }
    if (startName === name) depth += 1;
  }
  return cursor;
}

function consumeMarkup(html: string, index: number): { text: string; next: number } {
  const next = html[index + 1];
  if (next === "!" || next === "?") return { text: "", next: skipCommentLike(html, index) };
  if (next === "/") return { text: "", next: skipToGt(html, index) };
  const nameEnd = readTagName(html, index + 1);
  const name = html.slice(index + 1, nameEnd).toLowerCase();
  const afterTag = skipStartTag(html, nameEnd);
  if (name === "plaintext") return { text: html.slice(afterTag), next: html.length };
  if (RAW_TEXT_TAGS.has(name)) {
    const raw = readUntilEndTag(html, afterTag, name);
    return { text: raw.content, next: raw.next };
  }
  if (RCDATA_TAGS.has(name)) {
    const raw = readUntilEndTag(html, afterTag, name);
    return { text: decodeCharacterReferences(raw.content), next: raw.next };
  }
  if (name === "template") return { text: "", next: skipNested(html, afterTag, name) };
  return { text: "", next: afterTag };
}

// The text a browser exposes for a description: tags and comments drop out,
// references decode, and a fully encoded Greenhouse body is decoded once first.
function textFromSalaryHtml(html: string): string {
  const source = isEncodedMarkup(html) ? decodeCharacterReferences(html) : html;
  let out = "";
  let index = 0;
  while (index < source.length) {
    const lt = source.indexOf("<", index);
    if (lt === -1) {
      out += decodeCharacterReferences(source.slice(index));
      break;
    }
    out += decodeCharacterReferences(source.slice(index, lt));
    if (!isMarkupStart(source, lt)) {
      out += "<";
      index = lt + 1;
      continue;
    }
    const consumed = consumeMarkup(source, lt);
    out += consumed.text;
    index = consumed.next;
  }
  return out;
}

const SALARY_PATTERNS = [
  /(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\s*)?(?:\$|£|€|¥)\s*[\d,]+(?:\.\d{2})?(?:\s*[kK])?\s*(?:-|–|—|to)\s*(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\s*)?(?:\$|£|€|¥)\s*[\d,]+(?:\.\d{2})?(?:\s*[kK])?/gi,
  /\$[\d,]+(?:\.\d{2})?(?:\s*[kK])?\s*(?:\/\s*(?:yr|year|annually|annual|hr|hour|hourly))/gi,
];

export function extractSalaryFromHtml(html: string | null | undefined): string | null {
  if (!html) return null;
  const text = normalizeText(textFromSalaryHtml(html));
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
