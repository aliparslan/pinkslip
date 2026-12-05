/**
 * Repository rules that used to live only in AGENTS.md and CLAUDE.md, checked
 * instead (part of `bun run check`). Each failure says how to fix it.
 *
 *   commit    unpushed commits: `type(scope): subject`, lowercase, at most 72
 *             characters, no merges, no AI co-author trailer or AI identity
 *   deps      no Next.js, Tailwind or NativeWind in any workspace
 *   next      nothing named "next" (scripts, Workers): it reads as Next.js
 *   kit       the kits (webapp src/kit and src/ui, native src/ui and src/kit)
 *             import no features, routes, data layer or Worker code
 *   api       Hono is the only API: no TanStack Start server functions
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dir, "..");
const rel = (path: string) => relative(root, path);

const TYPES = ["feat", "fix", "docs", "refactor", "chore", "test"];
const SUBJECT = new RegExp(`^(${TYPES.join("|")})(\\(([a-z0-9-]+)(?:,[a-z0-9-]+)*\\))?: (\\S.*)$`);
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
    if (/[A-Z]/.test(match[4]![0]!)) errors.push(`${where}: start the subject in lowercase`);
  }
  if (commit.subject.length > 72) errors.push(`${where}: shorten the subject to 72 characters (it has ${commit.subject.length}); details go in the body`);
  if (commit.parents > 1) errors.push(`${where}: keep history linear; rebase onto origin/main instead of merging`);
  if (AI_TRAILER.test(commit.body)) errors.push(`${where}: drop the AI Co-Authored-By trailer (git commit --amend is fine before pushing)`);
  if (AI_IDENTITY.test(commit.author)) errors.push(`${where}: committed as ${commit.author}; set user.name and user.email to the owner's identity and recommit`);
  return errors;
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
const NEXT_NAME = /(^|[^a-z])next($|[^a-z])/i;

export function checkManifest(path: string, contents: string): string[] {
  const manifest = JSON.parse(contents) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; scripts?: Record<string, string> };
  const errors = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })
    .filter((name) => BANNED_DEPENDENCY.test(name))
    .map((name) => `${path}: remove ${name}; Pinkslip uses CSS Modules plus tokens, and TanStack Start rather than Next.js`);
  for (const script of Object.keys(manifest.scripts ?? {})) {
    if (NEXT_NAME.test(script)) errors.push(`${path}: rename the script "${script}"; nothing is named "next" (it reads as Next.js)`);
  }
  return errors;
}

export function checkWranglerName(path: string, contents: string): string[] {
  const name = /^name\s*=\s*"([^"]+)"/m.exec(contents)?.[1];
  return name && NEXT_NAME.test(name) ? [`${path}: rename the Worker "${name}"; nothing is named "next"`] : [];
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

const HOOK_DISABLE = /eslint-disable(?:-next-line|-line)\s+react-hooks\/exhaustive-deps(?:\s*--\s*([^\n]*))?/;

function hookStatement(lines: string[], index: number): string {
  let start = index;
  for (let cursor = index; cursor >= Math.max(0, index - 80); cursor--) {
    if (/\b(?:useEffect|useLayoutEffect|useMemo|useCallback)\s*\(/.test(lines[cursor]!)) {
      start = cursor;
      break;
    }
  }
  let end = index;
  for (let cursor = start; cursor < Math.min(lines.length, start + 80); cursor++) {
    end = cursor;
    if (cursor >= index && /\]\s*\)/.test(lines[cursor]!)) break;
  }
  return lines.slice(start, end + 1).join("\n").replace(/eslint-disable(?:-next-line|-line)\s+react-hooks\/exhaustive-deps[^\n]*/g, "");
}

/** A dependency disable has to name each binding it leaves out, in backticks.
 * "once" and "see above" hide the next omitted name. */
export function checkHookDeps(path: string, source: string): string[] {
  const lines = source.split("\n");
  const errors: string[] = [];
  for (let index = 0; index < lines.length; index++) {
    const match = HOOK_DISABLE.exec(lines[index]!);
    if (!match) continue;
    const names = [...(match[1] ?? "").matchAll(/`([A-Za-z_][\w.]*)`/g)].map((hit) => hit[1]!);
    const statement = hookStatement(lines, index);
    const list = [...statement.matchAll(/\[([^\[\]]*)\]/g)].at(-1);
    const deps = list?.[1] ?? "";
    const callback = list ? statement.replace(list[0], "") : statement;
    const where = `${path}:${index + 1}`;
    if (names.length === 0) {
      errors.push(`${where}: name each binding this hook leaves out, in backticks (\`markSeen\`); a reason with no name hides the next one`);
      continue;
    }
    for (const name of names) {
      const ident = name.split(".")[0]!;
      const word = new RegExp(`\\b${ident}\\b`);
      if (!word.test(callback) || word.test(deps)) {
        errors.push(`${where}: \`${name}\` is not a binding this hook uses and leaves out of its dependency list`);
      }
    }
  }
  return errors;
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
  for (const commit of unpushedCommits()) errors.push(...checkCommit(commit));
  const manifests = execFileSync("git", ["ls-files", "*package.json"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  for (const manifest of manifests) errors.push(...checkManifest(manifest, readFileSync(join(root, manifest), "utf8")));
  for (const toml of execFileSync("git", ["ls-files", "*wrangler*.toml"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean)) {
    errors.push(...checkWranglerName(toml, readFileSync(join(root, toml), "utf8")));
  }
  const source = /\.(ts|tsx)$/;
  const kits = ["apps/webapp/src/kit", "apps/webapp/src/ui", "apps/native/src/ui", "apps/native/src/kit"];
  for (const file of kits.flatMap((dir) => files(join(root, dir), source))) {
    if (/\.test\.|\/demo/.test(file)) continue;
    errors.push(...checkKitFile(rel(file), readFileSync(file, "utf8")));
  }
  for (const file of files(join(root, "apps/webapp/src"), source)) errors.push(...checkServerFunctions(rel(file), readFileSync(file, "utf8")));
  for (const dir of ["apps/webapp/src", "apps/native/src"]) {
    for (const file of files(join(root, dir), source)) errors.push(...checkHookDeps(rel(file), readFileSync(file, "utf8")));
  }
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log("Repository rules hold.");
}

if (import.meta.main) main();
