/**
 * Reads public application forms the way the phone does (the app's own page
 * reader, in WebKit at iPhone size) and saves each page's questions, for the
 * answer-model test. Nothing is filled or sent.
 *
 *   bun scripts/benchmarks/form-answers/collect.ts <out-dir>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { READ_FORM_BODY } from "../../../apps/native/src/platform/autofill/scripts.generated";
import { applicationUrl } from "../../../worker/apply/forms";
import type { FormControl } from "../../../shared/application-form";

export interface BenchForm {
  id: string;
  company: string;
  ats: string;
  title: string;
  location: string;
  url: string;
  pages: FormControl[][];
}

/** Picked for spread: early-career and senior, quant, defence and export
 * control, robotics, consumer. Jobs open on Dec 7, 2026. */
const JOBS = [
  ["greenhouse", "Affirm", "affirm", "8222697003", "Software Engineer I, Backend", "Remote US"],
  ["greenhouse", "Twitch", "twitch", "8971865002", "Software Engineer I, Ads", "San Francisco, CA"],
  ["greenhouse", "Anduril", "andurilindustries", "5314636007", "Senior Software Engineer - Fleet Management", "Costa Mesa, California, United States"],
  ["greenhouse", "SpaceX", "spacex", "8974674002", "Sr. Full Stack Software Engineer", "Hawthorne, CA"],
  ["greenhouse", "IMC Trading", "imc", "5040483101", "2027 Launchpad Quant Trading Program", "Chicago, United States"],
  ["greenhouse", "Coinbase", "coinbase", "8443733", "Software Engineer", "Remote - USA"],
  ["greenhouse", "Relativity", "relativity", "8969954002", "Software Engineer I", "Long Beach, California, United States"],
  ["ashby", "Handshake", "handshake", "c2cea12b-4dba-4782-ac2d-279c6865a4b7", "Software Engineer I, Promotions", "San Francisco, CA"],
  ["ashby", "Notion", "notion", "6cc63b00-3a79-4f34-ae85-7b7283ecbf1d", "Software Engineer, Infrastructure Security", "San Francisco, California"],
  ["ashby", "Runpod", "runpod", "d7c53f7a-ce66-4ecb-91f6-75b1565d4d62", "Software Engineer (Full-Stack)", "Remote - USA"],
  ["ashby", "Skydio", "skydio", "ec82eb16-a5b4-46e7-827a-326b33d7d2cb", "Autonomy Engineer Intern", "San Mateo, California, United States"],
  ["ashby", "Substack", "substack", "c03094d4-9164-4cec-98d2-04d3e22da07d", "Full Stack Software Engineer - Enterprise", "New York"],
  ["lever", "Zoox", "zoox", "c8bf3861-22f7-4c78-a055-f173dbdaf452", "Software Engineer - Perception Metrics Platform", "Foster City, CA"],
  ["lever", "Spotify", "spotify", "b6214bce-71f6-4368-b4eb-055ff3742e86", "Security Engineer - Incident Management", "New York, NY"],
  ["lever", "Match Group", "matchgroup", "f0e29495-4dd2-4bc5-9ceb-31d36f0b5a9d", "Android Engineer Intern", "Los Angeles, California"],
  ["lever", "Simbe Robotics", "SimbeRobotics", "d91f42b9-50b8-4b5f-8daf-00281d7dd61c", "Robot Software Engineer Intern", "San Francisco Bay Area"],
] as const;

interface Page {
  goto(url: string, options: { waitUntil: "networkidle"; timeout: number }): Promise<unknown>;
  evaluate(script: string): Promise<unknown>;
  close(): Promise<void>;
}
interface Browser { newPage(options: { userAgent: string; viewport: { width: number; height: number } }): Promise<Page>; close(): Promise<void> }

if (import.meta.main) {
  // Playwright is installed with the iOS app's autofill tests.
  const { webkit } = await import("../../../apps/native/node_modules/@playwright/test") as unknown as { webkit: { launch(): Promise<Browser> } };
  const outDir = process.argv[2];
  if (!outDir) throw new Error("Give an output directory outside Git.");
  mkdirSync(`${outDir}/forms`, { recursive: true });
  const browser = await webkit.launch();
  for (const [ats, company, slug, externalId, title, location] of JOBS) {
    const url = applicationUrl({ ats, slug, externalId })!;
    const page = await browser.newPage({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
      viewport: { width: 402, height: 874 },
    });
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 45_000 });
      const read = JSON.parse(await page.evaluate(`(async () => { ${READ_FORM_BODY} })()`) as string) as { controls: FormControl[] };
      const id = company.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const form: BenchForm = { id, company, ats, title, location, url, pages: [read.controls] };
      writeFileSync(`${outDir}/forms/${id}.json`, `${JSON.stringify(form, null, 2)}\n`);
      console.log(`${company}: ${read.controls.length} questions`);
    } catch (error) {
      console.log(`${company}: failed, ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
    } finally {
      await page.close();
    }
  }
  await browser.close();
}
