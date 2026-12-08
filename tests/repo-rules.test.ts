import { describe, expect, it } from "bun:test";
import { checkApprovedDependencies, checkAxeExclude, checkCommit, checkDatedNote, commitWarnings, checkKitFile, checkManifest, checkSalaryWriter, checkServerFunctions } from "../scripts/check-repo-rules";

const commit = (subject: string, extra: Partial<{ body: string; author: string; parents: number }> = {}) =>
  checkCommit({ sha: "abcdef1234", subject, body: "", author: "owner <owner@example.com>", parents: 1, ...extra });

describe("commit rules", () => {
  it("passes the house format, any number of scopes, and docs without one", () => {
    expect(commit("fix(worker): a role keeps its job when its company moves boards")).toEqual([]);
    expect(commit("feat(worker,webapp,native): turn on real greenhouse dates")).toEqual([]);
    expect(commit("docs: what reproducing the tab bar faults found, and the fixes")).toEqual([]);
  });

  it("only warns about a long subject, past 80 characters", () => {
    const long = "feat(webapp): search as its own page, a sort icon, jobs at /jobs, the landing page at /";
    expect(commit(long)).toEqual([]);
    expect(commitWarnings({ sha: "abcdef1234", subject: long })[0]).toContain("80 characters (it has 87)");
    expect(commitWarnings({ sha: "abcdef1234", subject: "fix(webapp): e2e skips the pink button's contrast again, waits for preferences" })).toEqual([]);
  });

  it("catches the past breaks: no type, an unknown type, a capital", () => {
    expect(commit("native: the job page's logo tops with the company name")[0]).toContain("type(scope): subject");
    expect(commit("config(worker): tips on for everyone")[0]).toContain("type(scope): subject");
    expect(commit("fix(native): Open application opens the browser again")[0]).toContain("lowercase");
    expect(commit("feat(apply): Claude can answer each page behind a Kit switch")).toEqual([]);
    expect(commit("fix(polling): Workday's second address answers Workers")).toEqual([]);
    expect(commit("feat: a scope is missing")[0]).toContain("name the part touched");
  });

  it("refuses merges, AI trailers and AI identities", () => {
    expect(commit("fix(worker): merged", { parents: 2 })[0]).toContain("linear");
    expect(commit("fix(worker): x", { body: "Co-Authored-By: Claude Opus <noreply@anthropic.com>" })[0]).toContain("trailer");
    expect(commit("fix(worker): x", { author: "Claude <noreply@anthropic.com>" })[0]).toContain("owner's identity");
  });
});

describe("dependency rules", () => {
  it("refuses Next.js, Tailwind and NativeWind", () => {
    const manifest = JSON.stringify({ dependencies: { next: "15", react: "19" }, devDependencies: { "@tailwindcss/vite": "4" } });
    expect(checkManifest("apps/x/package.json", manifest)).toHaveLength(2);
    expect(checkManifest("apps/x/package.json", JSON.stringify({ dependencies: { "next-themes": "1" } }))).toEqual([]);
  });
});

describe("kit and API boundaries", () => {
  it("keeps app layers out of the kit", () => {
    expect(checkKitFile("apps/webapp/src/ui/Row.tsx", 'import { useJobs } from "@pinkslip/data";')).toHaveLength(1);
    expect(checkKitFile("apps/webapp/src/ui/Row.tsx", 'import { save } from "../../features/jobs/save";')).toHaveLength(1);
    expect(checkKitFile("apps/webapp/src/ui/Row.tsx", 'import { Icon } from "./Icon";\nimport type { IconName } from "../../../../shared/icons";')).toEqual([]);
  });

  it("keeps the website's server on Hono", () => {
    expect(checkServerFunctions("apps/webapp/src/x.ts", "export const load = createServerFn().handler(() => 1);")).toHaveLength(1);
  });
});

describe("approved dependencies", () => {
  // Every salary-parser run in the Dec 5 eval added parse5 to the website
  // instead of reusing the Worker's string-only extractor.
  it("refuses a dependency nobody approved, and names where to approve it", () => {
    const manifest = JSON.stringify({ dependencies: { react: "19", parse5: "7.3.0" } });
    const errors = checkApprovedDependencies("apps/webapp/package.json", manifest, { "apps/webapp/package.json": { react: "" } });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("parse5 is a new dependency");
    expect(errors[0]).toContain("scripts/approved-dependencies.json");
  });
});

describe("one pay writer", () => {
  it("rejects the second extractor and the comma dialect that used to ship", () => {
    const oldWeb = `export function extractSalaryFromHtml(html) {\n  div.innerHTML = html;\n}`;
    const oldGreenhouse = `const min = Math.round(range.min_cents / 100).toLocaleString();\n  return \`\${prefix}\${min} – \${prefix}\${max}\`;`;
    expect(checkSalaryWriter("apps/webapp/src/features/jobs/job-content.ts", oldWeb)[0]).toContain("salary-text");
    expect(checkSalaryWriter("worker/adapters/salary.ts", oldGreenhouse)[0]).toContain("formatPayRange");
    expect(checkSalaryWriter("shared/salary-text.ts", "export function extractSalaryFromHtml(html: string) { return html; }")).toEqual([]);
  });
});

describe("axe on the primary button", () => {
  it("rejects the copied exclude that dropped every rule", () => {
    const old = `.exclude('button[data-variant="primary"]').exclude('a[data-variant="primary"]')`;
    expect(checkAxeExclude("apps/webapp/e2e/kit.pw.ts", old)[0]).toContain("axe-scan.ts");
    expect(checkAxeExclude("apps/webapp/e2e/axe-scan.ts", old)).toEqual([]);
  });
});

describe("dated notes", () => {
  // Built in two halves so this file doesn't cite one itself.
  const note = "docs/" + "poll-failures-2026-11-14.md";
  it("rejects a comment that points at one, outside docs and migrations", () => {
    expect(checkDatedNote("worker/poll-schedule.ts", `// read from it instead (${note}).`)[0]).toContain("say the reason in the comment");
    expect(checkDatedNote("wrangler.toml", `# on since Dec 6 (${note})`)).toHaveLength(1);
    expect(checkDatedNote("migrations/0130_enable.sql", `-- (${note})`)).toEqual([]);
    expect(checkDatedNote("docs/todo.md", `See ${note}.`)).toEqual([]);
    expect(checkDatedNote("worker/email/rules.ts", "// See docs/email-tracking.md.")).toEqual([]);
  });
});
