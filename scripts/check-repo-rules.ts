/**
 * Repository rules that used to live only in AGENTS.md and CLAUDE.md, checked
 * instead (part of `bun run check`). Each failure says how to fix it.
 *
 *   commit    unpushed commits: `type(scope): subject`, lowercase, no merges,
 *             no AI co-author trailer or AI identity; a subject over 80
 *             characters is only a warning
 *   deps      no Next.js, Tailwind or NativeWind in any workspace
 *   kit       the kits (webapp and native src/ui)
 *             import no features, routes, data layer or Worker code
 *   api       Hono is the only API: no TanStack Start server functions
 *   deps      every workspace dependency is in scripts/approved-dependencies.json,
 *             so a new one is a choice with a reason, not a reflex
 *   pay       one salary extractor, and pay files use formatPayRange
 *   axe       e2e does not exclude the whole primary button from axe
 *   notes     no comment cites a dated note (docs/<name>-<date>.md)
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dir, "..");
const rel = (path: string) => relative(root, path);

const TYPES = ["feat", "fix", "docs", "refactor", "chore", "test"];
const SUBJECT = new RegExp(`^(${TYPES.join("|")})(\\(([a-z0-9-]+)(?:,[a-z0-9-]+)*\\))?: (\\S.*)$`);
/** Names that keep their capital at the start of a subject. A screen label
 * ("Open application opens…") is not one: reword the subject instead. You is
 * here as the tab's name, for one subject already on main (2026-12-08). */
const NAMES = /^(?:Apple|Ashby|Claude|Cloudflare|Follow|Google|Greenhouse|Haiku|Jev|Lever|Oracle|Pinkslip|Safari|Satoshi|Sonnet|TestFlight|Workday|Xcode|YC|You)\b/;
const AI_TRAILER = /^co-authored-by:.*(claude|anthropic|openai|codex|copilot|cursor|gemini)/im;
const AI_IDENTITY = /claude|anthropic|openai|codex|copilot|cursor|gemini/i;

export function checkCommit(commit: { sha: string; subject: string; body: string; author: string; parents: number }): string[] {
  const where = `commit ${commit.sha.slice(0, 7)} "${commit.subject}"`;
  const errors: string[] = [];
  const match = SUBJECT.exec(commit.subject);
  if (!match) {
    errors.push(`${where}: write the subject as type(scope): subject, type one of ${TYPES.join(", ")}`);
  } else {
    if (match[1] !== "docs" && !match[2]) errors.push(`${where}: name the part touched, e.g. fix(worker): …; only docs: goes without a scope`);
    if (/[A-Z]/.test(match[4]![0]!) && !NAMES.test(match[4]!)) {
      errors.push(`${where}: start the subject in lowercase (only a name such as Claude or Workday keeps its capital)`);
    }
  }
  if (commit.parents > 1) errors.push(`${where}: keep history linear; rebase onto origin/main instead of merging`);
  if (AI_TRAILER.test(commit.body)) errors.push(`${where}: drop the AI Co-Authored-By trailer (git commit --amend is fine before pushing)`);
  if (AI_IDENTITY.test(commit.author)) errors.push(`${where}: committed as ${commit.author}; set user.name and user.email to the owner's identity and recommit`);
  return errors;
}

const SUBJECT_LIMIT = 80;

/** What's worth tidying but never stops a change: a long subject. */
export function commitWarnings(commit: { sha: string; subject: string }): string[] {
  if (commit.subject.length <= SUBJECT_LIMIT) return [];
  return [`commit ${commit.sha.slice(0, 7)} "${commit.subject}": a subject reads best within ${SUBJECT_LIMIT} characters (it has ${commit.subject.length}); details go in the body`];
}

function unpushedCommits() {
  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", "origin/main"], { cwd: root, stdio: "ignore" });
  } catch {
    return [];
  }
  const raw = execFileSync("git", ["log", "origin/main..HEAD", "--format=%H%x1f%s%x1f%an <%ae>%x1f%P%x1f%b%x1e"], { cwd: root, encoding: "utf8" });
  return raw.split("\x1e").map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    const [sha, subject, author, parents, body] = entry.split("\x1f");
    return { sha: sha!, subject: subject!, author: author!, parents: parents!.split(" ").filter(Boolean).length, body: body ?? "" };
  });
}

const BANNED_DEPENDENCY = /^(next|tailwindcss|@tailwindcss\/.*|nativewind)$/;

export function checkManifest(path: string, contents: string): string[] {
  const manifest = JSON.parse(contents) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  return Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })
    .filter((name) => BANNED_DEPENDENCY.test(name))
    .map((name) => `${path}: remove ${name}; Pinkslip uses CSS Modules plus tokens, and TanStack Start rather than Next.js`);
}

export function checkApprovedDependencies(path: string, contents: string, approved: Record<string, Record<string, string>>): string[] {
  const manifest = JSON.parse(contents) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const allowed = approved[path] ?? {};
  return Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })
    .filter((name) => !(name in allowed))
    .map((name) => `${path}: ${name} is a new dependency; use what the repo already has (shared/, packages/, the Worker), or add "${name}": "<why>" under "${path}" in scripts/approved-dependencies.json`);
}

/** App layers a kit file may not reach into. */
const APP_LAYER = /(?:from\s+|import\(\s*)["']((?:\.\.?\/)*(?:\.\.\/)(?:features|routes|server|app)\/[^"']*|@pinkslip\/data[^"']*|@tanstack\/react-query[^"']*|(?:\.\.\/)+worker\/[^"']*)["']/;

export function checkKitFile(path: string, source: string): string[] {
  const hit = APP_LAYER.exec(source);
  return hit ? [`${path}: imports ${hit[1]}; kit parts take data and callbacks as props, so move that logic to the screen in features/`] : [];
}

export function checkServerFunctions(path: string, source: string): string[] {
  return /\bcreateServerFn\b/.test(source) ? [`${path}: uses createServerFn; add the endpoint to the Hono Worker (worker/routes) instead`] : [];
}

/** A code with no send id went to whichever send updated last (a3d0cefa). */
export function checkCodeDelivery(path: string, source: string): string[] {
  const errors: string[] = [];
  const signature = /function deliverSendCode\(([^)]*)\)/.exec(source);
  if (signature && /sendId\?:/.test(signature[1]!)) {
    errors.push(`${path}: deliverSendCode's send id is optional, so a code with no id goes to the newest waiting send; require the id`);
  }
  for (const match of source.matchAll(/deliverSendCode\(([^()]*)\)/g)) {
    if (source.slice(Math.max(0, (match.index ?? 0) - 9), match.index).includes("function")) continue;
    const args = match[1]!.split(",").map((part) => part.trim()).filter(Boolean);
    if (args.length < 4) errors.push(`${path}: deliverSendCode has no send id; pass the id sendForCodeEmail returned`);
  }
  return errors;
}

const TAG_STRIP = /<\[\^>\][+*]?/;

/** A function that removes tags before `&lt;` becomes `<` keeps the escaped
 * tags as text. `flattenHtml` decodes first. */
export function checkFlattenOrder(path: string, source: string): string[] {
  const errors: string[] = [];
  const starts = [...source.matchAll(/(?:^|\n)(?:export )?(?:async )?function |\n(?:export )?const \w+ = /g)].map((match) => match.index ?? 0);
  const chunks = starts.length > 0 ? starts.map((start, index) => source.slice(start, starts[index + 1] ?? source.length)) : [source];
  for (const chunk of chunks) {
    const tag = TAG_STRIP.exec(chunk);
    if (!tag || tag.index === undefined) continue;
    const lt = chunk.indexOf("&lt;");
    const decodes = /&(?:amp|nbsp|quot|apos|#39);/.test(chunk) || /decodeEntities\(/.test(chunk);
    if (lt === -1 ? decodes : lt > tag.index) {
      errors.push(`${path}: decode &lt; before stripping tags; use flattenHtml from shared/html-text`);
    }
  }
  return errors;
}

const SALARY_EXTRACTOR = "shared/salary-text.ts";
const PAY_DIALECT = /toLocaleString\s*\(/;

/** Pay is written in one place. A second extractor, or `toLocaleString` in a
 * pay file, is how "$150,000 – $210,000" and the Coinbase typo came back. */
export function checkSalaryWriter(path: string, source: string): string[] {
  const errors: string[] = [];
  if (path !== SALARY_EXTRACTOR && /function extractSalaryFromHtml\b/.test(source)) {
    errors.push(`${path}: defines extractSalaryFromHtml; import it from @pinkslip/domain/salary-text`);
  }
  if (PAY_DIALECT.test(source) && /(^|\/)(salary(?:-text)?|job-format|pay-ranges)\.ts$/.test(path)) {
    errors.push(`${path}: toLocaleString writes a second pay dialect; use formatPayRange from shared/pay-ranges.ts`);
  }
  return errors;
}

/** Excluding the primary button drops every axe rule on it, which is how the
 * contrast exception was copied into kit, a11y, and landing. */
export function checkAxeExclude(path: string, source: string): string[] {
  if (!path.startsWith("apps/webapp/e2e/") || path.endsWith("axe-filter.ts") || path.endsWith("axe-scan.ts")) return [];
  if (/\.exclude\([\s\S]{0,80}primary/.test(source)) {
    return [`${path}: .exclude() on the primary button drops every axe rule; use axeViolations from apps/webapp/e2e/axe-scan.ts, which ignores only color-contrast`];
  }
  return [];
}

const DATED_NOTE = /docs\/[A-Za-z0-9._-]+-20\d\d-\d\d-\d\d\.md/;

/** A dated note records one investigation and gets deleted when it's done; a
 * comment that points at one is left pointing at nothing. Docs may cite each
 * other, and an applied migration keeps the comment it shipped with. */
export function checkDatedNote(path: string, source: string): string[] {
  if (path.startsWith("docs/") || path.startsWith("migrations/") || path.endsWith(".md")) return [];
  const hit = DATED_NOTE.exec(source);
  return hit ? [`${path}: cites ${hit[0]}; say the reason in the comment itself, since dated notes get deleted (a doc that stays has no date in its name)`] : [];
}

function files(dir: string, pattern: RegExp): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name.startsWith(".") ? [] : files(path, pattern);
    return pattern.test(entry.name) ? [path] : [];
  });
}

function main() {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const commit of unpushedCommits()) {
    errors.push(...checkCommit(commit));
    warnings.push(...commitWarnings(commit));
  }
  if (warnings.length > 0) console.warn(warnings.map((warning) => `warning: ${warning}`).join("\n"));
  const manifests = execFileSync("git", ["ls-files", "*package.json"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  const approved = JSON.parse(readFileSync(join(root, "scripts/approved-dependencies.json"), "utf8")) as Record<string, Record<string, string>>;
  for (const manifest of manifests) {
    const contents = readFileSync(join(root, manifest), "utf8");
    errors.push(...checkManifest(manifest, contents), ...checkApprovedDependencies(manifest, contents, approved));
  }
  const source = /\.(ts|tsx)$/;
  const kits = ["apps/webapp/src/ui", "apps/native/src/ui"];
  for (const file of kits.flatMap((dir) => files(join(root, dir), source))) {
    if (/\.test\.|\/demo/.test(file)) continue;
    errors.push(...checkKitFile(rel(file), readFileSync(file, "utf8")));
  }
  for (const file of files(join(root, "apps/webapp/src"), source)) errors.push(...checkServerFunctions(rel(file), readFileSync(file, "utf8")));
  for (const file of files(join(root, "worker"), source)) errors.push(...checkCodeDelivery(rel(file), readFileSync(file, "utf8")));
  for (const dir of ["worker", "apps", "packages", "shared"]) {
    for (const file of files(join(root, dir), source)) errors.push(...checkFlattenOrder(rel(file), readFileSync(file, "utf8")));
  }
  for (const dir of ["worker", "apps/webapp/src", "packages/core/src", "shared", "apps/native/src"]) {
    for (const file of files(join(root, dir), source)) errors.push(...checkSalaryWriter(rel(file), readFileSync(file, "utf8")));
  }
  for (const file of files(join(root, "apps/webapp/e2e"), /\.(ts|tsx)$/)) errors.push(...checkAxeExclude(rel(file), readFileSync(file, "utf8")));
  const citing = (() => {
    try {
      return execFileSync("git", ["grep", "-lIE", "docs/[A-Za-z0-9._-]+-20[0-9]{2}-[0-9]{2}-[0-9]{2}\\.md", "--", ".", ":!docs", ":!migrations", ":!*.md"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
    } catch {
      return []; // git grep exits 1 when nothing matches
    }
  })();
  for (const file of citing) errors.push(...checkDatedNote(file, readFileSync(join(root, file), "utf8")));
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log("Repository rules hold.");
}

if (import.meta.main) main();
