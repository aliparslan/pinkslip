import { describe, expect, it } from "bun:test";
import { checkCommit, checkKitFile, checkManifest, checkSalaryWriter, checkServerFunctions, checkWranglerName } from "../scripts/check-repo-rules";

const commit = (subject: string, extra: Partial<{ body: string; author: string; parents: number }> = {}) =>
  checkCommit({ sha: "abcdef1234", subject, body: "", author: "owner <owner@example.com>", parents: 1, ...extra });

describe("commit rules", () => {
  it("passes the house format, any number of scopes, and docs without one", () => {
    expect(commit("fix(worker): a role keeps its job when its company moves boards")).toEqual([]);
    expect(commit("feat(worker,webapp,native): turn on real greenhouse dates")).toEqual([]);
    expect(commit("docs: what reproducing the tab bar faults found, and the fixes")).toEqual([]);
  });

  // Each of these is a real subject from main's history.
  it("catches the past breaks: no type, an unknown type, a capital, length", () => {
    expect(commit("native: the job page's logo tops with the company name")[0]).toContain("type(scope): subject");
    expect(commit("config(worker): tips on for everyone")[0]).toContain("type(scope): subject");
    expect(commit("fix(native): Open application opens the browser again")[0]).toContain("lowercase");
    expect(commit("feat(webapp): search as its own page, a sort icon, jobs at /jobs, the landing page at /")[0]).toContain("72 characters (it has 87)");
    expect(commit("feat: a scope is missing")[0]).toContain("name the part touched");
  });

  it("refuses merges, AI trailers and AI identities", () => {
    expect(commit("fix(worker): merged", { parents: 2 })[0]).toContain("linear");
    expect(commit("fix(worker): x", { body: "Co-Authored-By: Claude Opus <noreply@anthropic.com>" })[0]).toContain("trailer");
    expect(commit("fix(worker): x", { author: "Claude <noreply@anthropic.com>" })[0]).toContain("owner's identity");
  });
});

describe("dependency and naming rules", () => {
  it("refuses Next.js, Tailwind and NativeWind, and scripts named next", () => {
    const manifest = JSON.stringify({ dependencies: { next: "15", react: "19" }, devDependencies: { "@tailwindcss/vite": "4" }, scripts: { "deploy:next": "x", "build": "y" } });
    expect(checkManifest("apps/x/package.json", manifest)).toHaveLength(3);
    expect(checkManifest("apps/x/package.json", JSON.stringify({ dependencies: { "next-themes": "1" }, scripts: { nextjs_free: "x" } }))).toEqual([]);
    expect(checkWranglerName("wrangler.toml", 'name = "pinkslip-next"\n')).toHaveLength(1);
    expect(checkWranglerName("wrangler.toml", 'name = "pinkslip-web"\n')).toEqual([]);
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

describe("one pay writer", () => {
  it("rejects the second extractor and the comma dialect that used to ship", () => {
    const oldWeb = `export function extractSalaryFromHtml(html) {\n  div.innerHTML = html;\n}`;
    const oldGreenhouse = `const min = Math.round(range.min_cents / 100).toLocaleString();\n  return \`\${prefix}\${min} – \${prefix}\${max}\`;`;
    expect(checkSalaryWriter("apps/webapp/src/features/jobs/job-content.ts", oldWeb)[0]).toContain("salary-text");
    expect(checkSalaryWriter("worker/adapters/salary.ts", oldGreenhouse)[0]).toContain("formatPayRange");
    expect(checkSalaryWriter("shared/salary-text.ts", "export function extractSalaryFromHtml(html: string) { return html; }")).toEqual([]);
  });
});
