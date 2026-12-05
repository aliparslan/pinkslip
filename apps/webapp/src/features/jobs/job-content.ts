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

// Named references whose characters change a pay match or the markup around it
// (currency, dashes, spaces, and the escapes that hide real tags). The names
// are the HTML table, including the legacy forms that omit the semicolon.
const HTML_NAMED_ENTITIES: Record<string, string> = {
  AMP: "&",
  "AMP;": "&",
  amp: "&",
  "amp;": "&",
  "apos;": "'",
  "comma;": ",",
  "dollar;": "$",
  "emsp;": "\u2003",
  "emsp13;": "\u2004",
  "emsp14;": "\u2005",
  "ensp;": "\u2002",
  "euro;": "€",
  GT: ">",
  "GT;": ">",
  gt: ">",
  "gt;": ">",
  "hairsp;": "\u200a",
  LT: "<",
  "LT;": "<",
  lt: "<",
  "lt;": "<",
  "mdash;": "—",
  "MediumSpace;": "\u205f",
  nbsp: "\u00a0",
  "nbsp;": "\u00a0",
  "ndash;": "–",
  "NewLine;": "\n",
  "NonBreakingSpace;": "\u00a0",
  "numsp;": "\u2007",
  "nvgt;": ">\u20d2",
  "nvlt;": "<\u20d2",
  "period;": ".",
  pound: "£",
  "pound;": "£",
  "puncsp;": "\u2008",
  QUOT: "\"",
  "QUOT;": "\"",
  quot: "\"",
  "quot;": "\"",
  "sol;": "/",
  "Tab;": "\t",
  "ThickSpace;": "\u205f\u200a",
  "thinsp;": "\u2009",
  "ThinSpace;": "\u2009",
  "VeryThinSpace;": "\u200a",
  yen: "¥",
  "yen;": "¥",
};

// Numeric references in the 0x80–0x9F range use the Windows-1252 characters,
// so &#151; is an em dash rather than a control character.
const HTML_NUMERIC_OVERRIDES: Record<number, string> = {
  0x80: "€",
  0x82: "‚",
  0x83: "ƒ",
  0x84: "„",
  0x85: "…",
  0x86: "†",
  0x87: "‡",
  0x88: "ˆ",
  0x89: "‰",
  0x8a: "Š",
  0x8b: "‹",
  0x8c: "Œ",
  0x8e: "Ž",
  0x91: "‘",
  0x92: "’",
  0x93: "“",
  0x94: "”",
  0x95: "•",
  0x96: "–",
  0x97: "—",
  0x98: "˜",
  0x99: "™",
  0x9a: "š",
  0x9b: "›",
  0x9c: "œ",
  0x9e: "ž",
  0x9f: "Ÿ",
};

const VOID_HTML_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "isindex", "keygen", "link", "meta", "param", "source", "track", "wbr",
]);
const RAWTEXT_HTML_TAGS = new Set(["iframe", "noembed", "noframes", "noscript", "script", "style", "xmp"]);
const RCDATA_HTML_TAGS = new Set(["textarea", "title"]);

function isAsciiAlpha(character: string): boolean {
  return (character >= "a" && character <= "z") || (character >= "A" && character <= "Z");
}

function isAsciiAlnum(character: string): boolean {
  return isAsciiAlpha(character) || (character >= "0" && character <= "9");
}

function isHtmlSpace(character: string): boolean {
  return character === " " || character === "\n" || character === "\t" || character === "\r" || character === "\f";
}

function characterFromReference(codePoint: number): string {
  if (codePoint <= 0 || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) return "\ufffd";
  return HTML_NUMERIC_OVERRIDES[codePoint] ?? String.fromCodePoint(codePoint);
}

// Longest match in the HTML named-character table. `&ampassador` is `&` plus
// `assador`, and a missing semicolon still counts when the name is in the table.
function readNamedReference(value: string, start: number): { chars: string; length: number } | null {
  let end = start + 1;
  while (end < value.length && isAsciiAlnum(value[end] ?? "")) end += 1;
  if (value[end] === ";") end += 1;
  for (let stop = end; stop > start + 1; stop -= 1) {
    const chars = HTML_NAMED_ENTITIES[value.slice(start + 1, stop)];
    if (chars) return { chars, length: stop - start };
  }
  return null;
}

function readNumericReference(value: string, start: number): { chars: string; length: number } | null {
  let cursor = start + 2;
  const hex = value[cursor] === "x" || value[cursor] === "X";
  if (hex) cursor += 1;
  const digits = cursor;
  const digit = hex
    ? (character: string) => /[0-9a-f]/i.test(character)
    : (character: string) => character >= "0" && character <= "9";
  while (cursor < value.length && digit(value[cursor] ?? "")) cursor += 1;
  if (cursor === digits) return null;
  let codePoint = 0;
  const radix = hex ? 16 : 10;
  for (let index = digits; index < cursor; index += 1) {
    codePoint = codePoint * radix + Number.parseInt(value[index] ?? "", radix);
    if (codePoint > 0x10ffff) break;
  }
  if (value[cursor] === ";") cursor += 1;
  return { chars: characterFromReference(codePoint), length: cursor - start };
}

function decodeHtmlEntities(value: string): string {
  let decoded = "";
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] !== "&") {
      decoded += value[index];
      continue;
    }
    const reference = value[index + 1] === "#"
      ? readNumericReference(value, index)
      : readNamedReference(value, index);
    if (!reference) {
      decoded += "&";
      continue;
    }
    decoded += reference.chars;
    index += reference.length - 1;
  }
  return decoded;
}

interface HtmlTag {
  next: number;
  name: string;
  closing: boolean;
  closed: boolean;
}

// Read one start or end tag, including a quoted `>` inside an attribute.
// `closed` is false when the tag runs off the end of the string; browsers then
// keep the unfinished tag out of the text.
function consumeTag(html: string, start: number): HtmlTag | null {
  if (html[start] !== "<") return null;
  const closing = html[start + 1] === "/";
  let cursor = start + (closing ? 2 : 1);
  if (!isAsciiAlpha(html[cursor] ?? "")) return null;
  const nameStart = cursor;
  cursor += 1;
  while (cursor < html.length) {
    const character = html[cursor] ?? "";
    if (isHtmlSpace(character) || character === ">" || character === "/") break;
    cursor += 1;
  }
  const name = html.slice(nameStart, cursor);
  while (cursor < html.length) {
    const character = html[cursor] ?? "";
    if (isHtmlSpace(character)) {
      cursor += 1;
      continue;
    }
    if (character === ">") return { next: cursor + 1, name, closing, closed: true };
    if (character === "/") {
      if (html[cursor + 1] === ">") return { next: cursor + 2, name, closing, closed: true };
      cursor += 1;
      continue;
    }
    while (cursor < html.length) {
      const attribute = html[cursor] ?? "";
      if (isHtmlSpace(attribute) || attribute === "=" || attribute === ">" || attribute === "/") break;
      cursor += 1;
    }
    while (cursor < html.length && isHtmlSpace(html[cursor] ?? "")) cursor += 1;
    if (html[cursor] !== "=") continue;
    cursor += 1;
    while (cursor < html.length && isHtmlSpace(html[cursor] ?? "")) cursor += 1;
    const quote = html[cursor];
    if (quote === "\"" || quote === "'") {
      const end = html.indexOf(quote, cursor + 1);
      if (end === -1) return { next: html.length, name, closing, closed: false };
      cursor = end + 1;
    } else if (quote !== undefined && quote !== ">") {
      while (cursor < html.length && !isHtmlSpace(html[cursor] ?? "") && html[cursor] !== ">") cursor += 1;
    }
  }
  return { next: cursor, name, closing, closed: false };
}

function rawTextUntil(html: string, start: number, name: string): { content: string; next: number } {
  const pattern = new RegExp(`</${name.toLowerCase()}`, "ig");
  pattern.lastIndex = start;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    const next = html[match.index + match[0].length];
    if (next === undefined || next === ">" || next === "/" || isHtmlSpace(next)) {
      const tag = consumeTag(html, match.index);
      return { content: html.slice(start, match.index), next: tag?.closed ? tag.next : html.length };
    }
  }
  return { content: html.slice(start), next: html.length };
}

// The text a browser exposes for `element.textContent` after assigning the
// string to `innerHTML`. Tags, comments, and template contents drop out; script
// and style stay as literal text, and character references are decoded.
function textFromHtml(html: string): string {
  const parts: string[] = [];
  let templateDepth = 0;
  let foreignDepth = 0;
  const append = (value: string) => {
    if (templateDepth === 0 && value) parts.push(value);
  };

  let index = 0;
  while (index < html.length) {
    const mark = html.indexOf("<", index);
    if (mark === -1) {
      append(decodeHtmlEntities(html.slice(index)));
      break;
    }
    if (mark > index) append(decodeHtmlEntities(html.slice(index, mark)));

    if (html.startsWith("<!--", mark)) {
      if (html[mark + 4] === ">") {
        index = mark + 5;
        continue;
      }
      if (html[mark + 4] === "-" && html[mark + 5] === ">") {
        index = mark + 6;
        continue;
      }
      const end = html.indexOf("-->", mark + 4);
      index = end === -1 ? html.length : end + 3;
      continue;
    }
    if (foreignDepth > 0 && html.startsWith("<![CDATA[", mark)) {
      const end = html.indexOf("]]>", mark + 9);
      if (end === -1) {
        append(html.slice(mark + 9));
        break;
      }
      append(html.slice(mark + 9, end));
      index = end + 3;
      continue;
    }
    // `<!`, `<?`, and a `</` that isn't a tag name are markup the browser drops.
    const dropped = html.startsWith("<!", mark)
      || html.startsWith("<?", mark)
      || (html[mark + 1] === "/" && !isAsciiAlpha(html[mark + 2] ?? ""));
    if (dropped) {
      const end = html.indexOf(">", mark + 2);
      index = end === -1 ? html.length : end + 1;
      continue;
    }

    const tag = consumeTag(html, mark);
    if (!tag) {
      append("<");
      index = mark + 1;
      continue;
    }
    if (!tag.closed) break;
    index = tag.next;
    const name = tag.name.toLowerCase();
    if (tag.closing) {
      if (name === "template" && templateDepth > 0) templateDepth -= 1;
      else if ((name === "svg" || name === "math") && foreignDepth > 0) foreignDepth -= 1;
      continue;
    }
    if (VOID_HTML_TAGS.has(name)) continue;
    if (RAWTEXT_HTML_TAGS.has(name)) {
      const raw = rawTextUntil(html, index, name);
      append(raw.content);
      index = raw.next;
      continue;
    }
    if (RCDATA_HTML_TAGS.has(name)) {
      const raw = rawTextUntil(html, index, name);
      append(decodeHtmlEntities(raw.content));
      index = raw.next;
      continue;
    }
    if (name === "plaintext") {
      append(html.slice(index));
      break;
    }
    if (name === "template") templateDepth += 1;
    else if (name === "svg" || name === "math") foreignDepth += 1;
  }
  return parts.join("");
}

function salarySourceText(html: string): string {
  // Same choice as decodeEntitiesIfEncoded: a Greenhouse body that arrives
  // fully escaped (`&lt;p&gt;…`) is markup, once the entities are undone.
  const source = /&lt;\/?[a-z]/i.test(html) && !/<[a-z][\s\S]*>/i.test(html)
    ? decodeHtmlEntities(html)
    : html;
  return textFromHtml(source);
}

export function extractSalaryFromHtml(html: string | null | undefined): string | null {
  if (!html) return null;
  const text = normalizeText(salarySourceText(html));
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
