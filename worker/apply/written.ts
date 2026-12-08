/**
 * Written answers on a page (owner, 2026-12-08): which questions get a
 * draft, whether the draft goes in or waits for the person, and whether
 * this application used one. The drafting itself is drafter.ts.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { WrittenMode } from "../../shared/apply-asks";
import type { ApplicationAnswerValue, FormControl } from "../../shared/application-form";
import type { ResumeProfile } from "../../shared/resume-profile";
import { aiBudgetStatus } from "../ai-budget";
import { flagOpenFor } from "../feature-flags";
import { jobDescription } from "../job-description";
import type { Env } from "../types";
import { draftAnswers, forbidsAi, isWrittenQuestion } from "./drafter";
import { openRouterWriter, type WriterClient } from "./writer";

/** A saved answer this long is the person's writing, unless Pinkslip drafted it. */
const SAMPLE_LENGTH = 120;

/** Claude through Anthropic when there's a key, otherwise OpenRouter. */
export function writerClient(env: Env): WriterClient | undefined {
  if (env.ANTHROPIC_API_KEY) return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 0 });
  if (env.OPENROUTER_API_KEY) return openRouterWriter(env.OPENROUTER_API_KEY);
  return undefined;
}

/** The person's setting, "off" while the flag is closed to them. */
export async function writtenMode(env: Env, userId: string): Promise<WrittenMode> {
  if (!(await flagOpenFor(env, userId, "WRITTEN_ANSWERS"))) return "off";
  const row = await env.DB.prepare("SELECT written FROM auto_apply_settings WHERE user_id = ?").bind(userId).first<{ written: WrittenMode }>();
  return row?.written ?? "off";
}

async function digest(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text.toLowerCase().replace(/\s+/g, " ").trim());
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Up to three of the person's own long answers, newest first. */
async function writingSamples(db: D1Database, userId: string, answered: ReadonlyArray<{ value: ApplicationAnswerValue }>): Promise<string[]> {
  const long = answered.flatMap(({ value }) => (typeof value === "string" && value.length > SAMPLE_LENGTH ? [value] : []));
  if (long.length === 0) return [];
  const digests = await Promise.all(long.map(digest));
  const drafted = await db.prepare(
    `SELECT digest FROM written_drafts WHERE user_id = ? AND digest IN (${digests.map(() => "?").join(", ")})`
  ).bind(userId, ...digests).all<{ digest: string }>();
  const ours = new Set((drafted.results ?? []).map((row) => row.digest));
  return long.filter((_, index) => !ours.has(digests[index]!)).slice(0, 3);
}

export interface PageDrafts {
  /** Written answers are on for this person. */
  on: boolean;
  /** Drafts that go in the form. */
  fill: Map<string, string>;
  /** Drafts the person reads first: a send's questions come back with them. */
  propose: Map<string, string>;
  /** This application has a draft in it, on this page or an earlier one. */
  aiUsed: boolean;
  costUsd: number;
}

const NONE: PageDrafts = { on: false, fill: new Map(), propose: new Map(), aiUsed: false, costUsd: 0 };

/**
 * Drafts the page's written questions that nothing else answered. With the
 * person watching, or with "send", drafts go in; a send without anyone
 * watching on "draft" stops and brings them to the person. Nothing is
 * drafted when the employer asks applicants not to use AI.
 */
export async function draftPage(env: Env, input: {
  userId: string;
  jobId: string | null;
  job: { title: string; company: string; location: string } | null;
  profile: ResumeProfile;
  controls: readonly FormControl[];
  /** Empty questions no saved answer or rule filled. */
  open: readonly FormControl[];
  answered: ReadonlyArray<{ value: ApplicationAnswerValue }>;
  watching: boolean;
  now: Date;
  client?: WriterClient;
}): Promise<PageDrafts> {
  const mode = await writtenMode(env, input.userId);
  if (mode === "off" || !input.jobId || !input.job) return NONE;
  const recorded = await env.DB.prepare("SELECT 1 FROM written_drafts WHERE user_id = ? AND job_id = ? LIMIT 1")
    .bind(input.userId, input.jobId).first();
  const questions = input.open.filter(isWrittenQuestion);
  const client = input.client ?? writerClient(env);
  const quiet = { ...NONE, on: true, aiUsed: Boolean(recorded) };
  if (questions.length === 0 || !client) return quiet;

  const description = await jobDescription(env.DB, input.jobId).catch(() => null);
  const page = input.controls.map((control) => `${control.label} ${control.options.join(" ")}`);
  if (forbidsAi([description ?? "", ...page]) || (await aiBudgetStatus(env, input.now)).exhausted) return quiet;

  let drafted: Awaited<ReturnType<typeof draftAnswers>>;
  try {
    drafted = await draftAnswers(client, {
      profile: input.profile,
      job: input.job,
      description,
      examples: await writingSamples(env.DB, input.userId, input.answered),
      questions,
    });
  } catch (error) {
    console.error("Drafting written answers failed", { error: error instanceof Error ? error.message : String(error) });
    return quiet;
  }
  const goesIn = input.watching || mode === "send";
  const fill = new Map<string, string>();
  const propose = new Map<string, string>();
  for (const [ref, text] of drafted.answers) if (text) (goesIn ? fill : propose).set(ref, text);

  // A draft that went in marks the application; one waiting for the person
  // only keeps it out of their writing samples.
  const at = input.now.toISOString();
  const rows = await Promise.all([...fill.values(), ...propose.values()].map(async (text) => ({ text, digest: await digest(text) })));
  if (rows.length > 0) {
    await env.DB.batch(rows.map(({ text, digest: hash }) => env.DB.prepare(
      `INSERT INTO written_drafts (user_id, digest, job_id, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, digest) DO UPDATE SET job_id = COALESCE(excluded.job_id, written_drafts.job_id)`
    ).bind(input.userId, hash, fill.size > 0 && [...fill.values()].includes(text) ? input.jobId : null, at))).catch(() => undefined);
  }
  return { on: true, fill, propose, aiUsed: fill.size > 0 || Boolean(recorded), costUsd: drafted.costUsd };
}
