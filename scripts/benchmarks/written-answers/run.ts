/**
 * Haiku and Sonnet draft the same written questions as the made-up
 * applicant, against real public job descriptions, for the owner to read
 * side by side. Nothing is filled or sent anywhere.
 *
 *   bun scripts/benchmarks/written-answers/run.ts <out.md>
 *
 * OPENROUTER_API_KEY comes from .env.bench.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { FormControl } from "../../../shared/application-form";
import type { ResumeProfile } from "../../../shared/resume-profile";
import { draftAnswers } from "../../../worker/apply/drafter";
import { openRouterWriter } from "../../../worker/apply/writer";
import { PROFILE } from "../form-answers/applicant";

const KEYS = Object.fromEntries(readFileSync(new URL("../../../.env.bench", import.meta.url).pathname, "utf8")
  .split("\n").filter((line) => /^[A-Z_]+=./.test(line)).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).trim()]));

/** The form test's Jordan Lee, with the projects and bullets a real resume has. */
const APPLICANT: ResumeProfile = {
  ...PROFILE,
  experience: [
    { id: "root", company: "Root Insurance", title: "Software Engineer", location: "Columbus, OH", startDate: "Jul 2026", endDate: "Present", bullets: [
      "Builds claims APIs in Go and TypeScript serving the mobile app's claim flow.",
      "Cut the claims status endpoint's p95 latency from 900 ms to 180 ms by batching policy lookups.",
    ] },
    { id: "coinbase", company: "Coinbase", title: "Software Engineer Intern", location: "Remote", startDate: "May 2025", endDate: "Aug 2025", bullets: [
      "Built a ledger reconciliation service in Go that flags mismatched balances between two internal systems.",
      "Wrote the alerting runbook the on-call team adopted for reconciliation failures.",
    ] },
    { id: "ta", company: "The Ohio State University", title: "Undergraduate Teaching Assistant", location: "Columbus, OH", startDate: "Jan 2024", endDate: "May 2026", bullets: [
      "Led weekly labs for 40 students in Systems II (C, memory, concurrency).",
    ] },
  ],
  projects: [
    { id: "bus", name: "COTA Live", role: "Solo", url: "github.com/jordanlee-dev/cota-live", date: "2025", bullets: [
      "A web app showing Columbus bus arrivals from the transit agency's GTFS-realtime feed; about 300 weekly users.",
      "Rust backend, React front end, deployed on Fly.io.",
    ] },
    { id: "hack", name: "HackOHI/O 2024: Sift", role: "Team of 3", url: "", date: "Oct 2024", bullets: [
      "Won best use of data: a tool that groups duplicate bug reports using embeddings.",
    ] },
  ],
  skills: [{ category: "Languages", items: "Go, TypeScript, Rust, Python, C, SQL" }, { category: "Tools", items: "PostgreSQL, Kafka, React, Docker, AWS" }],
};

const BOARDS = ["figma", "discord", "robinhood", "airtable", "duolingo", "databricks", "stripe", "cloudflare", "asana", "reddit"];

interface Job { company: string; title: string; location: string; description: string }

async function earlyCareerJob(board: string): Promise<Job | null> {
  const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`).catch(() => null);
  if (!response?.ok) return null;
  const body = await response.json() as { jobs?: Array<{ title: string; location?: { name?: string }; content?: string; company_name?: string }> };
  const job = (body.jobs ?? []).find((item) => /software engineer|developer/i.test(item.title) && !/senior|staff|principal|lead|manager|director|\bsr\b|ii|iii/i.test(item.title))
    ?? (body.jobs ?? []).find((item) => /engineer/i.test(item.title) && /new grad|early career|university|intern/i.test(item.title));
  if (!job?.content) return null;
  return { company: job.company_name ?? board, title: job.title, location: job.location?.name ?? "", description: job.content };
}

const QUESTIONS: Array<{ label: string; required: boolean; kind?: FormControl["kind"] }> = [
  { label: "Why {company}?", required: true, kind: "text" },
  { label: "What excites you about this role?", required: true },
  { label: "Tell us about a project you're proud of.", required: true },
  { label: "Describe a technical challenge you faced and how you solved it.", required: true },
  { label: "Please share an example of a technical demo, talk, article, video, or other resource you personally created for a developer audience. What did you create, who was it for, and what impact did it have?", required: false },
  { label: "What are you hoping to learn in your first year?", required: false },
  { label: "Why are you interested in this team? (500 characters max)", required: true },
  { label: "Is there anything else you'd like us to know?", required: false },
  { label: "Cover letter", required: false },
  { label: "Tell us about a time you disagreed with a teammate and what happened.", required: true },
];

const MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5"] as const;

const out = process.argv[2];
if (!out) throw new Error("usage: run.ts <out.md>");
const client = openRouterWriter(KEYS.OPENROUTER_API_KEY!);

const jobs: Job[] = [];
for (const board of BOARDS) {
  if (jobs.length === 5) break;
  const job = await earlyCareerJob(board);
  if (job) jobs.push(job);
}
if (jobs.length === 0) throw new Error("No job descriptions found");

const lines = [
  "# Written answers: Haiku and Sonnet side by side (Dec 8, 2026)",
  "",
  "The made-up applicant Jordan Lee (Ohio State CS, a year at Root Insurance, a Coinbase internship, a bus-arrivals side project, a hackathon win) answers ten written questions, two per job, against real public job descriptions. Same prompt and rules for both. Nothing here is a real person's. \"Left blank\" means the model judged the facts too thin to answer honestly, which is what it should do for a question it can't back up.",
  "",
];
const totals: Record<string, { usd: number; ms: number }> = {};
for (const [index, question] of QUESTIONS.entries()) {
  const job = jobs[Math.floor(index / 2) % jobs.length]!;
  const control: FormControl = { ref: `q${index}`, kind: question.kind ?? "textarea", label: question.label.replace("{company}", job.company), required: question.required, options: [], searchable: false, value: null };
  lines.push(`## ${index + 1}. ${control.label}`, "", `${job.title} at ${job.company}${control.required ? "" : " · optional"}`, "");
  for (const model of MODELS) {
    const started = Date.now();
    let text: string;
    try {
      const { answers, costUsd } = await draftAnswers(client, { profile: APPLICANT, job, description: job.description, examples: [], questions: [control] }, model);
      const total = (totals[model] ??= { usd: 0, ms: 0 });
      total.usd += costUsd;
      total.ms += Date.now() - started;
      text = answers.get(control.ref) ?? "_Left blank._";
    } catch (error) {
      text = `_Failed: ${error instanceof Error ? error.message : String(error)}_`;
    }
    lines.push(`**${model.includes("haiku") ? "Haiku" : "Sonnet"}**`, "", text, "");
    console.log(`${index + 1} ${model} done`);
  }
}
lines.push("## Cost and time", "");
for (const model of MODELS) {
  const total = totals[model];
  if (total) lines.push(`- ${model.includes("haiku") ? "Haiku" : "Sonnet"}: $${total.usd.toFixed(4)} for ten answers, ${(total.ms / 1000 / QUESTIONS.length).toFixed(1)} s each on average.`);
}
writeFileSync(out, `${lines.join("\n")}\n`);
console.log(`Wrote ${out}`);
