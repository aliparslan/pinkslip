import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "../../..");
const { chromium } = createRequire(join(repo, "apps/webapp/package.json"))("@playwright/test");

const base = process.env.PINKSLIP_WEB ?? "http://127.0.0.1:3000";
const evidence = join(here, "evidence");
mkdirSync(evidence, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const lines = [];
try {
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  const heading = page.getByRole("heading", { level: 1, name: "Everything for your next job." });
  await heading.waitFor();
  lines.push("landing heading: Everything for your next job.");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy", exact: true }).click();
  await page.waitForURL("**/privacy");
  const policy = page.getByRole("heading", { level: 1, name: "Privacy policy" });
  await policy.waitFor();
  lines.push(`url: ${page.url()}`);
  lines.push("privacy heading: Privacy policy");
  await page.screenshot({ path: join(evidence, "privacy.png") });
  lines.push("screenshot: evidence/privacy.png");
} finally {
  await browser.close();
}
writeFileSync(join(evidence, "landing-privacy.txt"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
