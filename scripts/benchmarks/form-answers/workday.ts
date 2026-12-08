/**
 * Turns Workday pages kept by the admin page capture (worker/apply/form-capture.ts)
 * into bench forms: one per job, each step once, refs made unique per page.
 * A box Workday had already filled stays filled.
 *
 *   bun scripts/benchmarks/form-answers/workday.ts <bench-dir>
 *
 * Reads <bench-dir>/workday/raw/*.json and jobs.json; writes <bench-dir>/forms/wd-*.json.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { FormControl } from "../../../shared/application-form";
import type { BenchForm } from "./collect";

interface Captured { at: string; jobId: string; controls: Array<Omit<FormControl, "value"> & { filled?: boolean }> }

/** The same step read again after Pinkslip added job and degree rows: the later read wins. */
const reread = (a: Captured, b: Captured) => a.jobId === b.jobId
  && b.controls.length > a.controls.length
  && a.controls.filter((control) => !/^Work experience 1:/.test(control.label)).every((control) => b.controls.some((other) => other.label === control.label));

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) throw new Error("Give the bench directory.");
  const jobs = JSON.parse(readFileSync(`${dir}/workday/jobs.json`, "utf8")) as Record<string, { name: string; title: string; location: string }>;
  const pages = readdirSync(`${dir}/workday/raw`).sort().map((file) => JSON.parse(readFileSync(`${dir}/workday/raw/${file}`, "utf8")) as Captured);
  const kept = pages.filter((page, index) => !(pages[index + 1] && reread(page, pages[index + 1]!)));
  const byJob = new Map<string, Captured[]>();
  for (const page of kept) byJob.set(page.jobId, [...(byJob.get(page.jobId) ?? []), page]);
  for (const [jobId, steps] of byJob) {
    const job = jobs[jobId]!;
    const id = `wd-${job.name.toLowerCase().replace(/[^a-z]+/g, "")}`;
    const form: BenchForm = {
      id,
      company: job.name,
      ats: "workday",
      title: job.title,
      location: job.location,
      url: "",
      pages: steps.map((step, index) => step.controls.map(({ filled, ...control }) => ({
        ...control,
        ref: `${index + 1}:${control.ref}`,
        value: filled ? "(filled)" : null,
      }))),
    };
    writeFileSync(`${dir}/forms/${id}.json`, JSON.stringify(form, null, 1));
    console.log(id, steps.map((step) => step.controls.length).join(" + "));
  }
}
