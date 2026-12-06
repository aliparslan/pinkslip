/**
 * Replays required questions that stopped real and dry sends through Jev, with
 * the facts a send would have given it at the time, and compares with what the
 * person later answered to that question. Read-only: nothing is filled or sent.
 *
 *   bun scripts/benchmarks/jev_required_replay.ts <out-dir> [--legal]
 *
 * --legal replays only legal and status questions (sponsorship, work
 * authorization, citizenship, export control, clearance, government work),
 * which sends never give Jev, to see what it would do with them.
 *
 * The output holds people's answers, so keep <out-dir> outside Git.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import type { ApplicationAnswerValue } from "../../shared/application-form";
import { normalizeResumeProfile } from "../../shared/resume-profile";
import { DEFAULT_SEARCH_PROFILE, normalizeSearchProfile } from "../../shared/search-profile";
import { commonAnswerFacts } from "../../worker/apply/answer-bank";
import { normalizeQuestion } from "../../worker/apply/answers";
import { acceptedJevAnswer, answerWithJev, jevBarForRequired, type JevQuestion } from "../../worker/apply/jev-answers";
import { applicantFacts } from "../../worker/apply/plan";
import { bestOption } from "../../worker/apply/read-back";
import { COMMON_QUESTIONS } from "../../shared/application-answers";
import type { JevRunner } from "../../worker/jev";

const CHOICE = new Set(["select", "combobox", "radio", "buttons", "checkboxes"]);
/** Voluntary disclosures never go to Jev; the rest is the rule sends use with no facts stated (jevBarForRequired). */
const VOLUNTARY = /gender|\brace\b|ethnic|hispanic|veteran|disab|pronoun|sexual orientation|transgender/i;
const LEGAL = /sponsor|authori[sz]|citizen|export control|\bvisa\b|immigration|clearance|permanent resident|national of|government|public official/i;
const legalOnly = process.argv.includes("--legal");
const keptBack = (label: string) => VOLUNTARY.test(label) || (legalOnly ? !LEGAL.test(label) : jevBarForRequired(label, () => false) === null);

const outDir = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
if (!outDir) throw new Error("Give an output directory outside Git.");

function d1<T>(sql: string): T[] {
  const run = spawnSync("bunx", ["wrangler", "d1", "execute", "pinkslip", "--remote", "--json", "--command", sql], {
    encoding: "utf8", env: { ...process.env, CI: "1" }, maxBuffer: 256 * 1024 * 1024,
  });
  if (run.status !== 0) throw new Error(run.stderr || run.stdout);
  return (JSON.parse(run.stdout) as Array<{ results: T[] }>)[0]!.results;
}

/** Jev answers only through a Worker's AI binding, not Workers AI's REST API:
 * run a Worker that forwards `{ model, input }` to `env.AI.run` with
 * `wrangler dev --remote`, and give its address as JEV_PROXY. */
const proxy = process.env.JEV_PROXY ?? "http://localhost:8799";
const ai: JevRunner = {
  async run(model, input) {
    const response = await fetch(proxy, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model, input }) });
    if (!response.ok) throw new Error(`Jev ${response.status}: ${(await response.text()).slice(0, 200)}`);
    return ((await response.json()) as { result: unknown }).result;
  },
} as JevRunner;

interface Stop {
  id: string; user_id: string; dry_run: number; finished_at: string; needs_json: string; answered_json: string | null;
  title: string; company: string; location: string;
}
interface Need { ref: string; label: string; kind: string; options?: string[]; required?: boolean }

const stops = d1<Stop>(`SELECT s.id, s.user_id, s.dry_run, s.finished_at, s.needs_json, s.answered_json, j.title, c.name AS company, j.location
  FROM apply_sends s JOIN jobs j ON j.id = s.job_id JOIN companies c ON c.id = j.company_id
  WHERE s.status = 'needs_you' AND s.needs_json IS NOT NULL ORDER BY s.finished_at DESC`);
const users = [...new Set(stops.map((stop) => stop.user_id))];
const inUsers = users.map((id) => `'${id}'`).join(", ");
const answers = d1<{ user_id: string; answer_key: string; label: string; value_json: string; updated_at: string }>(
  `SELECT user_id, answer_key, label, value_json, updated_at FROM application_answers WHERE user_id IN (${inUsers})`);
const profiles = new Map(d1<{ user_id: string; data: string }>(`SELECT user_id, data FROM user_profiles WHERE user_id IN (${inUsers})`)
  .map((row) => [row.user_id, normalizeResumeProfile(JSON.parse(row.data))]));
const searches = new Map(d1<{ user_id: string; profile_json: string; onboarding_completed_at: string | null }>(
  `SELECT user_id, profile_json, onboarding_completed_at FROM user_search_profiles WHERE user_id IN (${inUsers})`)
  .map((row) => {
    const chosen = normalizeSearchProfile(JSON.parse(row.profile_json)).work_authorization;
    return [row.user_id, row.onboarding_completed_at || chosen !== DEFAULT_SEARCH_PROFILE.work_authorization ? chosen : null];
  }));
const names = new Map(d1<{ id: string; name: string | null }>(`SELECT id, name FROM users WHERE id IN (${inUsers})`).map((row) => [row.id, row.name ?? ""]));

const parse = (json: string): ApplicationAnswerValue | undefined => { try { return JSON.parse(json); } catch { return undefined; } };
const commonKeys = new Set<string>(COMMON_QUESTIONS.map((question) => question.key));
const keyOf = (label: string) => `q:${normalizeQuestion(label.replace(/^\(optional\)\s*/i, "").trim())}`;
const text = (value: ApplicationAnswerValue | undefined) => (Array.isArray(value) ? value.join(", ") : value == null ? "" : String(value));

// One case per person and question: the latest stop on it.
const seen = new Set<string>();
const forms: Array<{ stop: Stop; questions: Record<string, JevQuestion>; truth: Record<string, string> }> = [];
/** Every required question each stopped form asked: its case id, or null when Jev isn't asked it. */
const formNeeds: Array<Array<string | null>> = [];
for (const stop of stops) {
  const eligible = (need: Need) => CHOICE.has(need.kind) && (need.options?.length ?? 0) >= 2 && (need.options?.length ?? 0) <= 40 && !keptBack(need.label);
  const required = (JSON.parse(stop.needs_json) as Need[]).filter((need) => need.required && need.ref);
  formNeeds.push(required.map((need) => (eligible(need) ? `${stop.user_id}|${keyOf(need.label)}` : null)));
  const needs = required.filter(eligible);
  const answered = parse(stop.answered_json ?? "{}") as unknown as Record<string, ApplicationAnswerValue> | undefined;
  const questions: Record<string, JevQuestion> = {};
  const truth: Record<string, string> = {};
  for (const need of needs) {
    const id = `${stop.user_id}|${keyOf(need.label)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    questions[need.ref] = { label: need.label, options: need.options! };
    const later = answers.find((row) => row.user_id === stop.user_id && row.answer_key === keyOf(need.label));
    const given = answered?.[need.ref] ?? (later ? parse(later.value_json) : undefined);
    if (given !== undefined) truth[need.ref] = text(given);
  }
  if (Object.keys(questions).length > 0) forms.push({ stop, questions, truth });
}

interface Row {
  id: string; user: string; company: string; dry: boolean; label: string; options: string[];
  jev: string | null; probability: number | null; accepted: string | null; truth: string | null; verdict: string;
  /** Jev's own pick against the later answer, whatever its probability. */
  guess: "right" | "wrong" | "not stated" | null;
}
const rows: Row[] = [];
let cost = 0;
for (const { stop, questions, truth } of forms) {
  const at = stop.finished_at;
  const own = new Set(Object.values(questions).map((question) => keyOf(question.label)));
  const before = answers.filter((row) => row.user_id === stop.user_id && row.updated_at <= at && !own.has(row.answer_key));
  const saved = new Map(before.flatMap((row) => { const value = parse(row.value_json); return value === undefined ? [] : [[row.answer_key, value] as const]; }));
  const facts = applicantFacts({
    profile: profiles.get(stop.user_id) ?? normalizeResumeProfile({}),
    name: names.get(stop.user_id) ?? "",
    workAuthorization: searches.get(stop.user_id) ?? null,
    answered: before.filter((row) => !commonKeys.has(row.answer_key)).sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .flatMap((row) => { const value = parse(row.value_json); return value === undefined ? [] : [{ label: row.label, value }]; }),
    preferences: commonAnswerFacts(saved),
    job: { title: stop.title, company: stop.company, location: stop.location },
  });
  let result: Awaited<ReturnType<typeof answerWithJev>>;
  try {
    result = await answerWithJev(ai, facts, questions);
  } catch (error) {
    console.error(stop.id, error instanceof Error ? error.message : error);
    continue;
  }
  cost += result.costUsd;
  for (const [ref, question] of Object.entries(questions)) {
    const answer = result.answers[ref];
    const accepted = acceptedJevAnswer(answer);
    const known = truth[ref] ?? null;
    const expected = known === null ? undefined : bestOption(question.options, known) ?? known;
    const guess = known === null || !answer ? null : answer.choice === "Not stated" ? "not stated"
      : answer.choice.toLowerCase() === String(expected).toLowerCase() ? "right" : "wrong";
    const verdict = known === null ? (accepted ? "answered, no truth" : "left to person, no truth")
      : !accepted ? "left to person"
      : accepted.toLowerCase() === String(expected).toLowerCase() ? "right" : "wrong";
    rows.push({
      id: `${stop.user_id}|${keyOf(question.label)}`, user: stop.user_id.slice(0, 6), company: stop.company, dry: stop.dry_run === 1, label: question.label, options: question.options,
      jev: answer?.choice ?? null, probability: answer?.probability ?? null, accepted, truth: known, verdict, guess,
    });
  }
  process.stdout.write(".");
}

mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/replay.json`, JSON.stringify(rows, null, 2));
const count = (verdict: string) => rows.filter((row) => row.verdict === verdict).length;
const atLeast = (threshold: number) => rows.filter((row) => row.jev && row.jev !== "Not stated" && (row.probability ?? 0) >= threshold).length;
console.log(`\n${rows.length} questions from ${forms.length} forms, ${users.length} people, $${cost.toFixed(4)}`);
console.log(`with a later answer: right ${count("right")}, wrong ${count("wrong")}, left to person ${count("left to person")}`);
console.log(`no later answer: answered ${count("answered, no truth")}, left to person ${count("left to person, no truth")}`);
console.log(`answered at 0.75: ${atLeast(0.75)}, at 0.9: ${atLeast(0.9)}, at 0.95: ${atLeast(0.95)}`);
const byId = new Map(rows.map((row) => [row.id, row]));
const through = (threshold: number) => formNeeds.filter((ids) => ids.length > 0 && ids.every((id) => {
  const row = id ? byId.get(id) : undefined;
  return Boolean(row?.jev && row.jev !== "Not stated" && (row.probability ?? 0) >= threshold);
})).length;
const blocked = formNeeds.filter((ids) => ids.some((id) => id === null)).length;
console.log(`stopped forms: ${formNeeds.length}; ${blocked} also stopped on a question Jev isn't asked (text, legal or status)`);
for (const threshold of [0.75, 0.9, 0.95]) {
  const taken = (row: Row) => Boolean(row.jev && row.jev !== "Not stated" && (row.probability ?? 0) >= threshold);
  const checkable = rows.filter((row) => row.guess !== null);
  const kept = checkable.filter(taken);
  const left = checkable.filter((row) => !taken(row));
  const tally = (list: Row[], guess: string) => list.filter((row) => row.guess === guess).length;
  console.log(`at ${threshold}: answered ${rows.filter(taken).length} of ${rows.length}; checkable answered ${kept.length} (right ${tally(kept, "right")}, wrong ${tally(kept, "wrong")}); checkable left out ${left.length} (its guess right ${tally(left, "right")}, wrong ${tally(left, "wrong")}, not stated ${tally(left, "not stated")})`);
}
console.log(`forms Jev would have finished: at 0.75 ${through(0.75)}, at 0.9 ${through(0.9)}, at 0.95 ${through(0.95)}`);
