/**
 * Governance for the React webapp. Six rules from the port plan's styling
 * contract are mechanical enough to enforce:
 *   1. `@base-ui/react` is imported only under `src/ui/`.
 *   2. `className` is never a string literal.
 *   3. Inline `style` carries dynamic custom properties only.
 *   4. No Tailwind/NativeWind dependency or import.
 *   5. Form controls (`<button>`, `<input>`, `<select>`, `<textarea>`) are
 *      written only under `src/ui/`; screens use the kit's (owner,
 *      2026-11-11: guards that keep the website on the kit).
 *   6. A stylesheet that moves or resizes something has a
 *      `prefers-reduced-motion` rule that keeps the fade and drops the
 *      movement, or says why the movement stays (owner, 2026-12-08).
 *
 * `src/ui/` is the app's kit for the web (owner, 2026-11-13). The port's
 * `src/kit/` was merged into it and may not come back.
 * `apps/webapp/.stylelintrc.json` holds the styling half: parts under
 * `src/ui/` read only `--ui-*` tokens.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const repoRoot = resolve(import.meta.dir, "..");
const sourceRoot = resolve(repoRoot, "apps/webapp/src");
const kitRoot = resolve(sourceRoot, "ui");
const inKit = (path: string) => path.startsWith(`${kitRoot}/`);

/** Screens that wrote their own controls before rule 5 (2026-11-13). The
 * list only shrinks: move a control into the kit and take its file out. */
const RAW_CONTROLS_BEFORE_THE_RULE = new Set([
  "features/admin/Inbox.tsx",
  "features/answers/Answers.tsx",
  "features/apply/OutreachDialog.tsx",
  "features/companies/Companies.tsx",
  "features/job-detail/JobDetail.tsx",
  "features/onboarding/Onboarding.tsx",
  "features/resume/Resume.tsx",
  // The kit catalog shows raw controls beside the kit's on purpose.
  "routes/[_]kit.tsx",
]);
const RAW_CONTROL = /<(button|input|select|textarea)(?=[\s>/])/g;

const TAILWIND_IMPORT = /(?:from\s+["']|import\(\s*["']|import\s+["'])((?:tailwindcss|@tailwindcss\/|nativewind)[^"']*)["']/;

function attributeExpressions(source: string, attribute: string): string[] {
  const expressions: string[] = [];
  const pattern = new RegExp(`\\b${attribute}\\s*=\\s*`, "g");
  for (const match of source.matchAll(pattern)) {
    let cursor = match.index + match[0].length;
    while (cursor < source.length && /\s/.test(source[cursor])) cursor++;
    if (source[cursor] !== "{") {
      expressions.push(source.slice(cursor, cursor + 40).split("\n")[0]);
      continue;
    }
    let depth = 0;
    const start = cursor;
    while (cursor < source.length) {
      if (source[cursor] === "{") depth++;
      else if (source[cursor] === "}") {
        depth--;
        if (depth === 0) {
          cursor++;
          break;
        }
      }
      cursor++;
    }
    expressions.push(source.slice(start, cursor));
  }
  return expressions;
}

function isStringLiteral(expression: string): boolean {
  const trimmed = expression.trim();
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) return true;
  if (!trimmed.startsWith("{")) return false;
  const inner = trimmed.slice(1, -1).trim();
  if (inner.startsWith('"') || inner.startsWith("'")) return true;
  if (inner.startsWith("`") && !inner.includes("${")) return true;
  return false;
}

/** Advances past one value expression, stopping at a top-level comma or the object's close. */
function skipValue(objectText: string, index: number): number {
  let depth = 0;
  while (index < objectText.length) {
    const char = objectText[index];
    if (char === '"' || char === "'" || char === "`") {
      const quote = char;
      index++;
      while (index < objectText.length && objectText[index] !== quote) {
        if (objectText[index] === "\\") index++;
        index++;
      }
      index++;
      continue;
    }
    if ("{([".includes(char)) depth++;
    else if ("})]".includes(char)) {
      if (depth === 0) return index;
      depth--;
    } else if (char === "," && depth === 0) return index;
    index++;
  }
  return index;
}

/** Property names at the top level of a JSX style object literal. */
export function topLevelKeys(objectText: string): string[] {
  const keys: string[] = [];
  const open = objectText.indexOf("{");
  if (open < 0) return keys;
  let index = open + 1;
  while (index < objectText.length) {
    const char = objectText[index];
    if (/\s|,/.test(char)) {
      index++;
      continue;
    }
    if (char === "}") break;
    if (objectText.startsWith("...", index)) {
      index = skipValue(objectText, index + 3);
      continue;
    }
    let key: string | null = null;
    if (char === '"' || char === "'") {
      let cursor = index + 1;
      key = "";
      while (cursor < objectText.length && objectText[cursor] !== char) key += objectText[cursor++];
      index = cursor + 1;
    } else {
      const match = /^[A-Za-z_$][\w$]*/.exec(objectText.slice(index));
      if (match) {
        key = match[0];
        index += key.length;
      }
    }
    if (key === null) {
      index++;
      continue;
    }
    while (/\s/.test(objectText[index] ?? "")) index++;
    if (objectText[index] === ":") {
      keys.push(key);
      index = skipValue(objectText, index + 1);
      continue;
    }
    if (objectText[index] === "," || objectText[index] === "}" || objectText[index] === undefined) {
      keys.push(key);
      continue;
    }
    index = skipValue(objectText, index);
  }
  return keys;
}

function isStyleObject(expression: string): boolean {
  const trimmed = expression.trim();
  if (!trimmed.startsWith("{")) return false;
  return trimmed.slice(1).trim().startsWith("{");
}

export function checkWebappSource(path: string, source: string): string[] {
  const label = relative(repoRoot, path);
  const violations: string[] = [];

  if (!inKit(path)) {
    for (const match of source.matchAll(/from\s+["'](@base-ui\/react[^"']*)["']|import\(\s*["'](@base-ui\/react[^"']*)["']|import\s+["'](@base-ui\/react[^"']*)["']/g)) {
      violations.push(`${label}: imports ${match[1] ?? match[2] ?? match[3]} outside src/ui/`);
    }
  }

  for (const expression of attributeExpressions(source, "className")) {
    if (isStringLiteral(expression)) violations.push(`${label}: className must be a CSS module reference, not a string literal`);
  }

  for (const expression of attributeExpressions(source, "style")) {
    if (isStringLiteral(expression)) {
      violations.push(`${label}: inline style must be an object of dynamic custom properties`);
      continue;
    }
    if (!isStyleObject(expression)) continue;
    const inner = expression.trim().slice(1, -1);
    for (const key of topLevelKeys(inner)) {
      if (!key.startsWith("--")) violations.push(`${label}: inline style property ${JSON.stringify(key)} is not a custom property`);
    }
  }

  if (path.endsWith(".tsx") && !inKit(path)) {
    const file = relative(sourceRoot, path);
    if (!RAW_CONTROLS_BEFORE_THE_RULE.has(file)) {
      for (const match of source.matchAll(RAW_CONTROL)) {
        violations.push(`${label}: writes a raw <${match[1]}>; use the kit's control, or add the one it lacks to src/ui`);
      }
    }
  }

  const tailwind = TAILWIND_IMPORT.exec(source);
  if (tailwind) violations.push(`${label}: imports ${tailwind[1]}; the webapp is CSS Modules plus tokens`);

  return violations;
}

export function checkWebappDependencies(path: string, contents: string): string[] {
  const manifest = JSON.parse(contents) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const dependencies = { ...manifest.dependencies, ...manifest.devDependencies };
  return Object.keys(dependencies)
    .filter((name) => /tailwind|nativewind/.test(name))
    .map((name) => `${relative(repoRoot, path)}: depends on ${name}; the webapp is CSS Modules plus tokens`);
}

/** Properties whose change reads as something moving or changing size. A
 * transition that names no property changes them all. */
const MOVES = /^(?:all|transform|translate|scale|rotate|width|height|block-size|inline-size|min-height|max-height|grid-template-[a-z]+|margin[a-z-]*|padding[a-z-]*|inset[a-z-]*|top|left|right|bottom)$/;
const MOVES_IN_KEYFRAMES = /(?<![\w-])(?:transform|translate|scale|rotate|width|height|block-size|inline-size|min-height|max-height|grid-template-[a-z]+|margin[a-z-]*|padding[a-z-]*|inset[a-z-]*|top|left|right|bottom)\s*:/;
const splitList = (value: string) => value.split(/,(?![^(]*\))/).map((part) => part.trim()).filter(Boolean);

/** What a stylesheet moves: the properties its transitions name and the
 * keyframes its animations run. */
export function stylesheetMovement(source: string): string[] {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const found = new Set<string>();
  for (const match of css.matchAll(/(?<![\w-])transition\s*:\s*([^;}]+)/g)) {
    for (const part of splitList(match[1])) {
      const first = part.split(/\s+/)[0];
      if (first === "none") continue;
      if (MOVES.test(first)) found.add(`transition of ${first}`);
      else if (/^(?:var\(|[\d.])/.test(first)) found.add("transition of every property");
    }
  }
  for (const match of css.matchAll(/transition-property\s*:\s*([^;}]+)/g)) {
    for (const property of splitList(match[1])) if (MOVES.test(property)) found.add(`transition of ${property}`);
  }
  const keyframes = new Map<string, string>();
  for (const match of css.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
    let depth = 1;
    let end = match.index + match[0].length;
    while (depth > 0 && end < css.length) {
      if (css[end] === "{") depth += 1;
      else if (css[end] === "}") depth -= 1;
      end += 1;
    }
    keyframes.set(match[1], css.slice(match.index + match[0].length, end));
  }
  for (const match of css.matchAll(/(?<![\w-])animation(?:-name)?\s*:\s*([^;}]+)/g)) {
    for (const [name, frames] of keyframes) {
      if (new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(match[1]) && MOVES_IN_KEYFRAMES.test(frames)) found.add(`animation ${name}`);
    }
  }
  return [...found].sort();
}

export function checkWebappStylesheet(path: string, source: string): string[] {
  const movement = stylesheetMovement(source);
  if (movement.length === 0) return [];
  if (/@media[^{]*prefers-reduced-motion/.test(source) || /\/\*[\s\S]*?reduced-motion: kept[\s\S]*?\*\//.test(source)) return [];
  return [`${relative(repoRoot, path)}: moves something (${movement.join(", ")}) with no reduced-motion rule; add \`@media (prefers-reduced-motion: reduce)\` that keeps the fade and drops the movement, or say why it stays in a comment starting "reduced-motion: kept"`];
}

function findSources(dir: string, kind = /\.(ts|tsx)$/): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return findSources(path, kind);
    return kind.test(entry.name) ? [path] : [];
  });
}

if (import.meta.main) {
  const failures: string[] = [];
  if (existsSync(resolve(sourceRoot, "kit"))) failures.push("apps/webapp/src/kit is retired: put the part in src/ui and import it from there");
  for (const path of findSources(sourceRoot)) failures.push(...checkWebappSource(path, readFileSync(path, "utf8")));
  for (const path of findSources(sourceRoot, /\.css$/)) failures.push(...checkWebappStylesheet(path, readFileSync(path, "utf8")));
  for (const manifest of [join(repoRoot, "package.json"), join(repoRoot, "apps/webapp/package.json")]) {
    failures.push(...checkWebappDependencies(manifest, readFileSync(manifest, "utf8")));
  }
  if (failures.length > 0) {
    console.error(`Webapp governance failed:\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log("Webapp governance passed: kit-only Base UI imports and form controls, module class names, custom-property styles, no Tailwind, reduced-motion rules where things move.");
}
