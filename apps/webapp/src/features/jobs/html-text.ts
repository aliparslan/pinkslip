/* Text a browser's textContent would expose for job markup, read from the
   string. Pay is taken from that text, so the strings stay the same as the
   innerHTML path without needing a document. Escaped Greenhouse markup
   ("&lt;p&gt;…") is decoded once before the tags are read, and only when the
   field has no real tags yet. */

interface Reference {
  end: number;
  chars: string;
}

interface ParseContext {
  out: string[];
  emit: boolean;
  stop: string;
  scope: "html" | "svg" | "math" | "integration";
}

const NAMED: Record<string, string> = {
  "amp": "&",
  "AMP": "&",
  "amp;": "&",
  "AMP;": "&",
  "apos;": "'",
  "colon;": ":",
  "comma;": ",",
  "dash;": "‐",
  "dollar;": "$",
  "emsp;": " ",
  "emsp13;": " ",
  "emsp14;": " ",
  "ensp;": " ",
  "euro;": "€",
  "fjlig;": "fj",
  "gt": ">",
  "GT": ">",
  "gt;": ">",
  "Gt;": "≫",
  "GT;": ">",
  "hairsp;": " ",
  "horbar;": "―",
  "hyphen;": "‐",
  "lt": "<",
  "LT": "<",
  "lt;": "<",
  "Lt;": "≪",
  "LT;": "<",
  "mdash;": "—",
  "MediumSpace;": " ",
  "minus;": "−",
  "nbsp": " ",
  "nbsp;": " ",
  "ndash;": "–",
  "NewLine;": "\n",
  "NonBreakingSpace;": " ",
  "numsp;": " ",
  "nvgt;": ">⃒",
  "nvlt;": "<⃒",
  "period;": ".",
  "pound": "£",
  "pound;": "£",
  "puncsp;": " ",
  "quot": "\"",
  "QUOT": "\"",
  "quot;": "\"",
  "QUOT;": "\"",
  "semi;": ";",
  "sol;": "/",
  "Tab;": "\t",
  "ThickSpace;": "  ",
  "thinsp;": " ",
  "ThinSpace;": " ",
  "VeryThinSpace;": " ",
  "yen": "¥",
  "yen;": "¥",
};

const FFFD = "\uFFFD";
const RAW = new Set(["style", "xmp", "iframe", "noembed", "noframes", "noscript"]);
// Tags that leave SVG/MathML and become HTML. CDATA under them is a comment.
const HTML_BREAKOUT = new Set(["b", "big", "blockquote", "body", "br", "center", "code", "dd", "div", "dl", "dt", "em", "embed", "h1", "h2", "h3", "h4", "h5", "h6", "head", "hr", "i", "img", "li", "listing", "menu", "meta", "nobr", "ol", "p", "pre", "ruby", "s", "small", "span", "strong", "strike", "sub", "sup", "table", "tt", "u", "ul", "var", "font"]);
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const WINDOWS = new Map([
  [0x80, 0x20ac], [0x82, 0x201a], [0x83, 0x0192], [0x84, 0x201e], [0x85, 0x2026],
  [0x86, 0x2020], [0x87, 0x2021], [0x88, 0x02c6], [0x89, 0x2030], [0x8a, 0x0160],
  [0x8b, 0x2039], [0x8c, 0x0152], [0x8e, 0x017d], [0x91, 0x2018], [0x92, 0x2019],
  [0x93, 0x201c], [0x94, 0x201d], [0x95, 0x2022], [0x96, 0x2013], [0x97, 0x2014],
  [0x98, 0x02dc], [0x99, 0x2122], [0x9a, 0x0161], [0x9b, 0x203a], [0x9c, 0x0153],
  [0x9e, 0x017e], [0x9f, 0x0178],
]);

const isWs = (c: string | undefined): boolean => c === "\t" || c === "\n" || c === "\f" || c === "\r" || c === " ";
const isAlpha = (c: string | undefined): boolean => c !== undefined && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z"));
const lower = (c: string): string => (c >= "A" && c <= "Z" ? String.fromCharCode(c.charCodeAt(0) + 32) : c);

function matchNamed(html: string, i: number): Reference | null {
  let best: Reference | null = null;
  let name = "";
  for (let p = i + 1; p < html.length; p++) {
    const c = html[p] ?? "";
    if (!/[A-Za-z0-9;]/.test(c)) break;
    name += c;
    const chars = NAMED[name];
    if (chars !== undefined) best = { end: p + 1, chars };
    if (c === ";") break;
  }
  return best;
}

function numericChar(value: number): string {
  const mapped = WINDOWS.get(value);
  if (mapped !== undefined) return String.fromCodePoint(mapped);
  if (value === 0 || value > 0x10ffff || (value >= 0xd800 && value <= 0xdfff)) return FFFD;
  return String.fromCodePoint(value);
}

function consumeNumeric(html: string, i: number): Reference | null {
  let p = i + 2;
  let hex = false;
  if (html[p] === "x" || html[p] === "X") {
    hex = true;
    p++;
  }
  const digit = (c: string | undefined) => {
    if (c === undefined) return -1;
    if (c >= "0" && c <= "9") return c.charCodeAt(0) - 48;
    if (hex && c >= "A" && c <= "F") return c.charCodeAt(0) - 55;
    if (hex && c >= "a" && c <= "f") return c.charCodeAt(0) - 87;
    return -1;
  };
  if (digit(html[p]) < 0) return null;
  let value = 0;
  while (p < html.length) {
    const d = digit(html[p]);
    if (d < 0) break;
    value = value * (hex ? 16 : 10) + d;
    if (value > 0x10ffff) value = 0x110000;
    p++;
  }
  if (html[p] === ";") p++;
  return { end: p, chars: numericChar(value) };
}

function consumeReference(html: string, i: number): Reference | null {
  if (html[i + 1] === "#") return consumeNumeric(html, i);
  return matchNamed(html, i);
}

function skipUntilGt(html: string, i: number): number {
  while (i < html.length && html[i] !== ">") i++;
  return i < html.length ? i + 1 : i;
}

function skipTag(html: string, i: number): number {
  while (i < html.length) {
    const c = html[i];
    if (c === ">") return i + 1;
    if (c === "/" && html[i + 1] === ">") return i + 2;
    if (c === "/") {
      i++;
      continue;
    }
    if (isWs(c)) {
      i++;
      continue;
    }
    while (i < html.length && html[i] !== "=" && html[i] !== ">" && html[i] !== "/" && !isWs(html[i])) i++;
    while (i < html.length && isWs(html[i])) i++;
    if (html[i] !== "=") continue;
    i++;
    while (i < html.length && isWs(html[i])) i++;
    const quote = html[i];
    if (quote === "\"" || quote === "'") {
      i++;
      while (i < html.length && html[i] !== quote) i++;
      if (i < html.length) i++;
      else return i;
    } else {
      while (i < html.length && html[i] !== ">" && !isWs(html[i])) i++;
    }
  }
  return i;
}

function readName(html: string, i: number): { name: string; i: number } {
  let name = "";
  while (i < html.length) {
    const c = html[i];
    if (c === ">" || c === "/" || isWs(c)) break;
    name += c === "\0" ? FFFD : lower(c);
    i++;
  }
  return { name, i };
}

function skipComment(html: string, i: number): number {
  let p = i + 4;
  let state = "start";
  while (p < html.length) {
    const c = html[p];
    if (state === "start") {
      if (c === "-") state = "startDash";
      else if (c === ">") return p + 1;
      else state = "comment";
      if (state !== "comment") p++;
      continue;
    }
    if (state === "startDash") {
      if (c === "-") {
        state = "end";
        p++;
        continue;
      }
      if (c === ">") return p + 1;
      state = "comment";
      continue;
    }
    if (state === "comment") {
      if (c === "-") state = "endDash";
      p++;
      continue;
    }
    if (state === "endDash") {
      if (c === "-") {
        state = "end";
        p++;
        continue;
      }
      state = "comment";
      continue;
    }
    if (state === "end") {
      if (c === ">") return p + 1;
      if (c === "!") {
        state = "bang";
        p++;
        continue;
      }
      if (c === "-") {
        p++;
        continue;
      }
      state = "comment";
      continue;
    }
    if (c === ">") return p + 1;
    if (c === "-") {
      state = "endDash";
      p++;
      continue;
    }
    state = "comment";
  }
  return p;
}

function skipDeclaration(html: string, i: number, cdataAsText: boolean, emit: boolean, out: string[]): number {
  if (html.startsWith("--", i + 2)) return skipComment(html, i);
  if (html.slice(i + 2, i + 9).toLowerCase() === "doctype") return skipUntilGt(html, i + 9);
  if (html.startsWith("[CDATA[", i + 2)) {
    const content = i + 9;
    const end = html.indexOf("]]>", content);
    if (cdataAsText) {
      const contentEnd = end === -1 ? html.length : end;
      if (emit) out.push(html.slice(content, contentEnd).replaceAll("\0", FFFD));
      return end === -1 ? html.length : end + 3;
    }
    return skipUntilGt(html, content);
  }
  return skipUntilGt(html, i + 2);
}

function readBounded(html: string, i: number, name: string, kind: "raw" | "rcdata", emit: boolean, out: string[]): number {
  while (i < html.length) {
    if (html[i] === "<" && html[i + 1] === "/") {
      const closing = readEndTagAt(html, i);
      if (closing && closing.name === name) return closing.end;
    }
    if (kind === "rcdata" && html[i] === "&") {
      const ref = consumeReference(html, i);
      if (ref) {
        if (emit) out.push(ref.chars);
        i = ref.end;
        continue;
      }
    }
    if (emit) out.push(html[i] === "\0" ? FFFD : html[i]);
    i++;
  }
  return i;
}

function readEndTagAt(html: string, i: number): { name: string; end: number } | null {
  if (html[i + 1] !== "/") return null;
  const p = i + 2;
  if (p >= html.length) return null;
  if (html[p] === ">") return { name: "", end: p + 1 };
  if (!isAlpha(html[p])) return { name: "", end: skipUntilGt(html, p) };
  const namedTag = readName(html, p);
  return { name: namedTag.name, end: skipTag(html, namedTag.i) };
}

function readPlain(html: string, i: number, emit: boolean, out: string[]): number {
  if (emit) out.push(html.slice(i).replaceAll("\0", FFFD));
  return html.length;
}

function readScript(html: string, i: number, emit: boolean, out: string[]): number {
  let state = "data";
  let buf = "";
  const push = (ch: string) => {
    if (emit) out.push(ch);
  };
  const finishEndTag = (from: number) => skipTag(html, from);
  while (i < html.length) {
    const c = html[i];
    if (state === "data") {
      if (c === "<") state = "lt";
      else push(c === "\0" ? FFFD : c);
      i++;
      continue;
    }
    if (state === "lt") {
      if (c === "/") {
        buf = "";
        state = "endName";
        i++;
        continue;
      }
      if (c === "!") {
        push("<!");
        state = "escStart";
        i++;
        continue;
      }
      push("<");
      state = "data";
      continue;
    }
    if (state === "endName") {
      if (isAlpha(c)) {
        buf += c;
        i++;
        continue;
      }
      if (buf.toLowerCase() === "script" && (isWs(c) || c === "/" || c === ">")) return finishEndTag(i);
      push("</" + buf);
      state = "data";
      continue;
    }
    if (state === "escStart") {
      if (c === "-") {
        push("-");
        state = "escStartDash";
        i++;
        continue;
      }
      state = "data";
      continue;
    }
    if (state === "escStartDash") {
      if (c === "-") {
        push("-");
        state = "escDashDash";
        i++;
        continue;
      }
      state = "data";
      continue;
    }
    if (state === "escaped") {
      if (c === "-") {
        push("-");
        state = "escDash";
        i++;
        continue;
      }
      if (c === "<") {
        state = "escLt";
        i++;
        continue;
      }
      push(c === "\0" ? FFFD : c);
      i++;
      continue;
    }
    if (state === "escDash") {
      if (c === "-") {
        push("-");
        state = "escDashDash";
        i++;
        continue;
      }
      if (c === "<") {
        state = "escLt";
        i++;
        continue;
      }
      push(c === "\0" ? FFFD : c);
      state = "escaped";
      i++;
      continue;
    }
    if (state === "escDashDash") {
      if (c === "-") {
        push("-");
        i++;
        continue;
      }
      if (c === "<") {
        state = "escLt";
        i++;
        continue;
      }
      if (c === ">") {
        push(">");
        state = "data";
        i++;
        continue;
      }
      push(c === "\0" ? FFFD : c);
      state = "escaped";
      i++;
      continue;
    }
    if (state === "escLt") {
      if (c === "/") {
        buf = "";
        state = "escEndName";
        i++;
        continue;
      }
      if (isAlpha(c)) {
        push("<");
        buf = "";
        state = "dblStart";
        continue;
      }
      push("<");
      state = "escaped";
      continue;
    }
    if (state === "escEndName") {
      if (isAlpha(c)) {
        buf += c;
        i++;
        continue;
      }
      if (buf.toLowerCase() === "script" && (isWs(c) || c === "/" || c === ">")) return finishEndTag(i);
      push("</" + buf);
      state = "escaped";
      continue;
    }
    if (state === "dblStart" || state === "dblEnd") {
      if (isAlpha(c)) {
        buf += lower(c);
        push(c);
        i++;
        continue;
      }
      if (isWs(c) || c === "/" || c === ">") {
        state = buf === "script" ? (state === "dblStart" ? "dbl" : "escaped") : (state === "dblStart" ? "escaped" : "dbl");
        push(c);
        i++;
        continue;
      }
      state = state === "dblStart" ? "escaped" : "dbl";
      continue;
    }
    if (state === "dbl") {
      if (c === "-") {
        push("-");
        state = "dblDash";
        i++;
        continue;
      }
      if (c === "<") {
        push("<");
        state = "dblLt";
        i++;
        continue;
      }
      push(c === "\0" ? FFFD : c);
      i++;
      continue;
    }
    if (state === "dblDash") {
      if (c === "-") {
        push("-");
        state = "dblDashDash";
        i++;
        continue;
      }
      if (c === "<") {
        push("<");
        state = "dblLt";
        i++;
        continue;
      }
      push(c === "\0" ? FFFD : c);
      state = "dbl";
      i++;
      continue;
    }
    if (state === "dblDashDash") {
      if (c === "-") {
        push("-");
        i++;
        continue;
      }
      if (c === "<") {
        push("<");
        state = "dblLt";
        i++;
        continue;
      }
      if (c === ">") {
        push(">");
        state = "data";
        i++;
        continue;
      }
      push(c === "\0" ? FFFD : c);
      state = "dbl";
      i++;
      continue;
    }
    if (state === "dblLt") {
      if (c === "/") {
        push("/");
        buf = "";
        state = "dblEnd";
        i++;
        continue;
      }
      state = "dbl";
      continue;
    }
    push(c);
    i++;
  }
  return i;
}

function parseElements(html: string, i: number, ctx: ParseContext): number {
  const { out, emit, stop, scope } = ctx;
  const cdataAsText = scope === "svg" || scope === "math" || scope === "integration";
  while (i < html.length) {
    const c = html[i];
    if (c === "\0") {
      i++;
      continue;
    }
    if (c === "&") {
      const ref = consumeReference(html, i);
      if (ref) {
        if (emit) out.push(ref.chars);
        i = ref.end;
      } else {
        if (emit) out.push("&");
        i++;
      }
      continue;
    }
    if (c !== "<") {
      if (emit) out.push(c);
      i++;
      continue;
    }
    const next = html[i + 1];
    if (next === "!") {
      i = skipDeclaration(html, i, cdataAsText, emit, out);
      continue;
    }
    if (next === "?") {
      i = skipUntilGt(html, i + 2);
      continue;
    }
    if (next === "/") {
      const end = readEndTagAt(html, i);
      if (!end) {
        if (emit) out.push("<");
        i++;
        continue;
      }
      if (stop && end.name === stop) return end.end;
      i = end.end;
      continue;
    }
    if (isAlpha(next)) {
      const started = readName(html, i + 1);
      const name = started.name;
      i = skipTag(html, started.i);
      if (name === "plaintext") return readPlain(html, i, emit, out);
      if (name === "script") {
        i = readScript(html, i, emit, out);
        continue;
      }
      if (RAW.has(name)) {
        i = readBounded(html, i, name, "raw", emit, out);
        continue;
      }
      if (name === "svg") {
        i = parseElements(html, i, { out, emit, stop: "svg", scope: "svg" });
        continue;
      }
      if (name === "math") {
        i = parseElements(html, i, { out, emit, stop: "math", scope: "math" });
        continue;
      }
      if (scope === "svg" && (name === "foreignobject" || name === "desc" || name === "title")) {
        i = parseElements(html, i, { out, emit, stop: name, scope: "integration" });
        continue;
      }
      if (scope === "math" && name === "annotation-xml") {
        i = parseElements(html, i, { out, emit, stop: name, scope: "integration" });
        continue;
      }
      if ((scope === "html" || scope === "integration") && (name === "textarea" || name === "title")) {
        i = readBounded(html, i, name, "rcdata", emit, out);
        continue;
      }
      if (name === "template") {
        i = parseElements(html, i, { out, emit: false, stop: "template", scope: "html" });
        continue;
      }
      if (VOID.has(name)) continue;
      if ((scope === "svg" || scope === "math") && HTML_BREAKOUT.has(name)) {
        i = parseElements(html, i, { out, emit, stop: name, scope: "html" });
        continue;
      }
      if (scope === "integration") {
        i = parseElements(html, i, { out, emit, stop: name, scope: "html" });
        continue;
      }
      continue;
    }
    if (emit) out.push("<");
    i++;
  }
  return i;
}

function decodeMarkupText(html: string): string {
  const out: string[] = [];
  for (let i = 0; i < html.length; i++) {
    const c = html[i];
    if (c === "\0") continue;
    if (c === "&") {
      const ref = consumeReference(html, i);
      if (ref) {
        out.push(ref.chars);
        i = ref.end - 1;
        continue;
      }
    }
    out.push(c);
  }
  return out.join("");
}

export function htmlText(html: string): string {
  const source = html.replace(/\r\n?/g, "\n");
  const decoded = /&lt;\/?[a-z]/i.test(source) && !/<[a-z][\s\S]*>/i.test(source) ? decodeMarkupText(source) : source;
  const out: string[] = [];
  parseElements(decoded, 0, { out, emit: true, stop: "", scope: "html" });
  return out.join("");
}
