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
function isEntityEncodedMarkup(html: string): boolean {
  return /&lt;\/?[a-z]/i.test(html) && !/<[a-z][\s\S]*>/i.test(html);
}

function decodeEntitiesIfEncoded(html: string): string {
  if (!isEntityEncodedMarkup(html)) return html;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = html;
  return textarea.value;
}

// HTML named characters. The semicolon-optional set is the legacy names that
// still decode when the ";" is missing ("&nbsp" or "&pound100"). Later names
// such as euro only match with the semicolon.
const HTML_CHARACTERS: Record<string, string> = {
  AElig: "Æ",
  AMP: "&",
  Aacute: "Á",
  Acirc: "Â",
  Agrave: "À",
  Aring: "Å",
  Atilde: "Ã",
  Auml: "Ä",
  COPY: "©",
  Ccedil: "Ç",
  ETH: "Ð",
  Eacute: "É",
  Ecirc: "Ê",
  Egrave: "È",
  Euml: "Ë",
  GT: ">",
  Iacute: "Í",
  Icirc: "Î",
  Igrave: "Ì",
  Iuml: "Ï",
  LT: "<",
  Ntilde: "Ñ",
  Oacute: "Ó",
  Ocirc: "Ô",
  Ograve: "Ò",
  Oslash: "Ø",
  Otilde: "Õ",
  Ouml: "Ö",
  QUOT: "\"",
  REG: "®",
  THORN: "Þ",
  Uacute: "Ú",
  Ucirc: "Û",
  Ugrave: "Ù",
  Uuml: "Ü",
  Yacute: "Ý",
  aacute: "á",
  acirc: "â",
  acute: "´",
  aelig: "æ",
  agrave: "à",
  amp: "&",
  apos: "'",
  aring: "å",
  atilde: "ã",
  auml: "ä",
  brvbar: "¦",
  bull: "•",
  ccedil: "ç",
  cedil: "¸",
  cent: "¢",
  colon: ":",
  copy: "©",
  curren: "¤",
  deg: "°",
  divide: "÷",
  dollar: "$",
  eacute: "é",
  ecirc: "ê",
  egrave: "è",
  emsp: "\u2003",
  ensp: "\u2002",
  eth: "ð",
  euml: "ë",
  euro: "€",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  gt: ">",
  hellip: "…",
  iacute: "í",
  icirc: "î",
  iexcl: "¡",
  igrave: "ì",
  iquest: "¿",
  iuml: "ï",
  laquo: "«",
  ldquo: "“",
  lsquo: "‘",
  lt: "<",
  macr: "¯",
  mdash: "—",
  micro: "µ",
  middot: "·",
  minus: "−",
  nbsp: "\u00a0",
  ndash: "–",
  not: "¬",
  notin: "∉",
  ntilde: "ñ",
  oacute: "ó",
  ocirc: "ô",
  ograve: "ò",
  ordf: "ª",
  ordm: "º",
  oslash: "ø",
  otilde: "õ",
  ouml: "ö",
  para: "¶",
  plusmn: "±",
  pound: "£",
  quot: "\"",
  raquo: "»",
  rdquo: "”",
  reg: "®",
  rsquo: "’",
  sbquo: "‚",
  sect: "§",
  shy: "\u00ad",
  sup1: "¹",
  sup2: "²",
  sup3: "³",
  szlig: "ß",
  thinsp: "\u2009",
  thorn: "þ",
  times: "×",
  trade: "™",
  uacute: "ú",
  ucirc: "û",
  ugrave: "ù",
  uml: "¨",
  uuml: "ü",
  yacute: "ý",
  yen: "¥",
  yuml: "ÿ",
};

const HTML_CHARACTER_NAMES = Object.keys(HTML_CHARACTERS).sort((a, b) => b.length - a.length);

const SEMICOLON_OPTIONAL = new Set("AElig AMP Aacute Acirc Agrave Aring Atilde Auml COPY Ccedil ETH Eacute Ecirc Egrave Euml GT Iacute Icirc Igrave Iuml LT Ntilde Oacute Ocirc Ograve Oslash Otilde Ouml QUOT REG THORN Uacute Ucirc Ugrave Uuml Yacute aacute acirc acute aelig agrave amp aring atilde auml brvbar ccedil cedil cent copy curren deg divide eacute ecirc egrave eth euml frac12 frac14 frac34 gt iacute icirc iexcl igrave iquest iuml laquo lt macr micro middot nbsp not ntilde oacute ocirc ograve ordf ordm oslash otilde ouml para plusmn pound quot raquo reg sect shy sup1 sup2 sup3 szlig thorn times uacute ucirc ugrave uml uuml yacute yen yuml".split(" "));

const WINDOWS_1252: Record<number, string> = {
  0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡",
  0x88: "ˆ", 0x89: "‰", 0x8a: "Š", 0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž", 0x91: "‘",
  0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x98: "˜",
  0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ",
};

function htmlCodePoint(code: number): string {
  return WINDOWS_1252[code]
    ?? (Number.isFinite(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
      ? String.fromCodePoint(code)
      : "\ufffd");
}

function decodeNumericReference(text: string, index: number): { value: string; next: number } | null {
  if (text[index + 1] !== "#") return null;
  let cursor = index + 2;
  const hex = text[cursor] === "x" || text[cursor] === "X";
  if (hex) cursor += 1;
  const start = cursor;
  while (cursor < text.length) {
    const char = text[cursor] ?? "";
    const digit = hex ? /[0-9a-f]/i.test(char) : char >= "0" && char <= "9";
    if (!digit) break;
    cursor += 1;
  }
  if (cursor === start) return null;
  const digits = text.slice(start, cursor);
  if (text[cursor] === ";") cursor += 1;
  return { value: htmlCodePoint(Number.parseInt(digits, hex ? 16 : 10)), next: cursor };
}

function decodeNamedReference(text: string, index: number): { value: string; next: number } | null {
  const slice = text.slice(index + 1);
  for (const name of HTML_CHARACTER_NAMES) {
    if (!slice.startsWith(name)) continue;
    const semicolon = text[index + 1 + name.length] === ";";
    if (!semicolon && !SEMICOLON_OPTIONAL.has(name)) continue;
    const value = HTML_CHARACTERS[name];
    if (value === undefined) continue;
    return { value, next: index + 1 + name.length + (semicolon ? 1 : 0) };
  }
  return null;
}

function decodeHtmlCharacters(text: string): string {
  let out = "";
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== "&") {
      out += text[index];
      continue;
    }
    const numeric = decodeNumericReference(text, index);
    if (numeric) {
      out += numeric.value;
      index = numeric.next - 1;
      continue;
    }
    const named = decodeNamedReference(text, index);
    if (named) {
      out += named.value;
      index = named.next - 1;
      continue;
    }
    out += "&";
  }
  return out;
}

const RAW_TEXT_TAGS = new Set(["iframe", "noembed", "noframes", "noscript", "script", "style", "xmp"]);
const RC_DATA_TAGS = new Set(["textarea", "title"]);

function isAsciiLetter(char: string | undefined): boolean {
  if (!char) return false;
  const code = char.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isHtmlSpace(char: string | undefined): boolean {
  return char === " " || char === "\t" || char === "\n" || char === "\f" || char === "\r";
}

function skipTagEnd(html: string, index: number): number {
  while (index < html.length) {
    const char = html[index];
    index += 1;
    if (char === ">") return index;
    if (char !== '"' && char !== "'") continue;
    while (index < html.length && html[index] !== char) index += 1;
    if (index < html.length) index += 1;
  }
  return html.length;
}

function readTag(html: string, start: number): { name: string; end: boolean; next: number } | null {
  let index = start + 1;
  let end = false;
  if (html[index] === "/") {
    end = true;
    index += 1;
  }
  if (!isAsciiLetter(html[index])) return null;
  const nameStart = index;
  while (index < html.length) {
    const char = html[index];
    if (char === ">" || char === "/" || isHtmlSpace(char)) break;
    index += 1;
  }
  return { name: html.slice(nameStart, index).toLowerCase(), end, next: skipTagEnd(html, index) };
}

function skipDeclaration(html: string, start: number): number {
  if (html.startsWith("<!--", start)) {
    if (html.startsWith("<!-->", start)) return start + 5;
    if (html.startsWith("<!--->", start)) return start + 6;
    const end = html.indexOf("-->", start + 4);
    return end === -1 ? html.length : end + 3;
  }
  const end = html.indexOf(">", start + 2);
  return end === -1 ? html.length : end + 1;
}

// A literal NUL is dropped in normal text and becomes U+FFFD in raw text.
function dataText(chunk: string): string {
  return decodeHtmlCharacters(chunk.replaceAll("\0", ""));
}

function rawText(chunk: string): string {
  return chunk.replaceAll("\0", "\ufffd");
}

function readRaw(html: string, index: number, name: string, rcdata: boolean): { text: string; next: number } {
  const closer = `</${name}`;
  const lower = html.toLowerCase();
  const emit = (chunk: string) => rcdata ? decodeHtmlCharacters(rawText(chunk)) : rawText(chunk);
  let text = "";
  while (index < html.length) {
    const found = lower.indexOf(closer, index);
    if (found === -1) return { text: text + emit(html.slice(index)), next: html.length };
    const after = found + closer.length;
    const boundary = html[after];
    if (boundary === undefined || boundary === ">" || boundary === "/" || isHtmlSpace(boundary)) {
      text += emit(html.slice(index, found));
      return { text, next: skipTagEnd(html, after) };
    }
    text += emit(html.slice(index, found + 1));
    index = found + 1;
  }
  return { text, next: html.length };
}

// The text `element.textContent` would return after assigning the markup to
// innerHTML. Raw-text elements (script, style, …) keep their contents.
// A <template>'s contents are not part of its parent's text.
function readHtmlText(html: string, start: number, stop: string | null): { text: string; next: number } {
  let index = start;
  let text = "";
  while (index < html.length) {
    const lt = html.indexOf("<", index);
    if (lt === -1) return { text: text + dataText(html.slice(index)), next: html.length };
    text += dataText(html.slice(index, lt));
    const next = html[lt + 1];
    if (next === undefined) return { text: text + "<", next: html.length };
    if (next === "!" || next === "?") {
      index = skipDeclaration(html, lt);
      continue;
    }
    // "</>" and "</" followed by anything but a tag name are ignored through ">".
    if (next === "/" && !isAsciiLetter(html[lt + 2])) {
      const end = html.indexOf(">", lt + 2);
      index = end === -1 ? html.length : end + 1;
      continue;
    }
    if (next !== "/" && !isAsciiLetter(next)) {
      text += "<";
      index = lt + 1;
      continue;
    }
    const tag = readTag(html, lt);
    if (!tag) {
      text += "<";
      index = lt + 1;
      continue;
    }
    if (tag.end) {
      if (stop && tag.name === stop) return { text, next: tag.next };
      index = tag.next;
      continue;
    }
    if (tag.name === "plaintext") return { text: text + rawText(html.slice(tag.next)), next: html.length };
    if (tag.name === "template") {
      index = readHtmlText(html, tag.next, "template").next;
      continue;
    }
    if (RAW_TEXT_TAGS.has(tag.name) || RC_DATA_TAGS.has(tag.name)) {
      const raw = readRaw(html, tag.next, tag.name, RC_DATA_TAGS.has(tag.name));
      text += raw.text;
      index = raw.next;
      continue;
    }
    index = tag.next;
  }
  return { text, next: index };
}

function textFromJobHtml(html: string): string {
  // textarea.innerHTML decodes entities and turns a NUL into U+FFFD, without
  // parsing tags. That is the first pass for fully encoded markup.
  const source = isEntityEncodedMarkup(html)
    ? decodeHtmlCharacters(html.replaceAll("\0", "\ufffd"))
    : html;
  return readHtmlText(source, 0, null).text;
}

const SALARY_PATTERNS = [
  /(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\s*)?(?:\$|£|€|¥)\s*[\d,]+(?:\.\d{2})?(?:\s*[kK])?\s*(?:-|–|—|to)\s*(?:(?:USD|CAD|GBP|EUR|AUD|SGD|CHF|JPY|NZD)\s*)?(?:\$|£|€|¥)\s*[\d,]+(?:\.\d{2})?(?:\s*[kK])?/gi,
  /\$[\d,]+(?:\.\d{2})?(?:\s*[kK])?\s*(?:\/\s*(?:yr|year|annually|annual|hr|hour|hourly))/gi,
];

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
