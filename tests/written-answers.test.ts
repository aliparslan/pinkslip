import { describe, expect, it } from "bun:test";
import { createEmptyResumeProfile, type ResumeProfile } from "../shared/resume-profile";
import type { FormControl } from "../shared/application-form";
import { asksAboutAiUse, draftAnswers, forbidsAi, isWrittenQuestion } from "../worker/apply/drafter";
import { planApplication } from "../worker/apply/plan";
import type { WriterClient } from "../worker/apply/writer";
import type { Env } from "../worker/types";
import { sqliteD1 } from "./sqlite-d1";

const NOW = new Date("2026-12-08T18:00:00Z");

const control = (ref: string, label: string, extra: Partial<FormControl> = {}): FormControl => ({
  ref, kind: "textarea", label, required: true, options: [], searchable: false, value: null, ...extra,
});

const applicant: ResumeProfile = {
  ...createEmptyResumeProfile(),
  contact: { ...createEmptyResumeProfile().contact, name: "Jordan Lee", email: "jordan@example.com", location: "Columbus, OH" },
  experience: [{ id: "root", company: "Root Insurance", title: "Software Engineer", location: "Columbus, OH", startDate: "Jul 2026", endDate: "Present", bullets: ["Builds claims APIs in Go."] }],
};

/** Answers every written question with its own question, and remembers what it was sent. */
function fakeDrafter(sent: string[] = [], text = (question: string) => `Draft for: ${question}`): WriterClient {
  return {
    messages: {
      async create(params) {
        const content = params.messages[0]!.content;
        sent.push(content);
        const questions = JSON.parse(content.slice(content.lastIndexOf("Questions:") + "Questions:".length)) as Array<{ ref: string; question: string }>;
        return {
          content: [{ type: "text", text: JSON.stringify({ answers: questions.map((question) => ({ ref: question.ref, text: text(question.question) })) }) }],
          stop_reason: "end_turn",
          usage: { input_tokens: 1000, output_tokens: 200 },
        };
      },
    },
  };
}

function writtenDb(written: "off" | "draft" | "send", description = "Build payments APIs in Go.") {
  const { sqlite, db } = sqliteD1();
  sqlite.run(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'user')`);
  sqlite.run(`CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL, ats_type TEXT NOT NULL DEFAULT 'greenhouse', source_type TEXT, ats_slug TEXT NOT NULL DEFAULT '')`);
  sqlite.run(`CREATE TABLE jobs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, title TEXT NOT NULL, location TEXT NOT NULL DEFAULT '',
    external_id TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', description TEXT, salary TEXT, closed_at TEXT)`);
  sqlite.run(`CREATE TABLE user_profiles (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT, updated_at TEXT)`);
  sqlite.run(`CREATE TABLE user_search_profiles (user_id TEXT PRIMARY KEY, profile_json TEXT NOT NULL, onboarding_completed_at TEXT)`);
  sqlite.run(`CREATE TABLE classification_daily_budget (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, reported_cost_usd REAL NOT NULL DEFAULT 0)`);
  sqlite.run(`CREATE TABLE feature_grants (user_id TEXT NOT NULL, flag TEXT NOT NULL, created_at TEXT NOT NULL)`);
  sqlite.run(`CREATE TABLE auto_apply_settings (user_id TEXT PRIMARY KEY, mode TEXT NOT NULL DEFAULT 'ask', paused_until TEXT, updated_at TEXT NOT NULL)`);
  return Bun.file(new URL("../migrations/0085_application_prep.sql", import.meta.url)).text().then(async (prep) => {
    sqlite.run(prep);
    sqlite.exec(await Bun.file(new URL("../migrations/0138_written_answers.sql", import.meta.url)).text());
    sqlite.run(`INSERT INTO users (id, name, role) VALUES ('user-1', 'Jordan', 'admin')`);
    sqlite.run(`INSERT INTO companies (id, name) VALUES ('acme', 'Acme')`);
    sqlite.run(`INSERT INTO jobs (id, company_id, title, location, description) VALUES ('job-1', 'acme', 'Software Engineer', 'Remote', ?)`, [description]);
    sqlite.run(`INSERT INTO user_profiles (user_id, data) VALUES ('user-1', ?)`, [JSON.stringify(applicant)]);
    sqlite.run(`INSERT INTO user_search_profiles VALUES ('user-1', '{"work_authorization":"authorized"}', '2026-10-01')`);
    sqlite.run(`INSERT INTO auto_apply_settings (user_id, written, updated_at) VALUES ('user-1', ?, ?)`, [written, NOW.toISOString()]);
    return { sqlite, env: { DB: db, WRITTEN_ANSWERS: "admin" } as unknown as Env };
  });
}

describe("which questions get a draft", () => {
  it("drafts prose questions and leaves facts alone", () => {
    expect(isWrittenQuestion(control("a", "Why Acme?", { kind: "text" }))).toBe(true);
    expect(isWrittenQuestion(control("a", "Tell us about a project you're proud of."))).toBe(true);
    expect(isWrittenQuestion(control("a", "Cover letter"))).toBe(true);
    expect(isWrittenQuestion(control("a", "What are your salary expectations?"))).toBe(false);
    expect(isWrittenQuestion(control("a", "If yes, please describe the relationship to the employee."))).toBe(false);
    expect(isWrittenQuestion(control("a", "LinkedIn profile", { kind: "text" }))).toBe(false);
    expect(isWrittenQuestion(control("a", "Why Acme?", { kind: "select", options: ["A", "B"] }))).toBe(false);
  });

  it("reads an employer asking applicants not to use AI", () => {
    expect(forbidsAi(["While we encourage people to use AI systems in their role, please do not use AI assistants during the application process."])).toBe(true);
    expect(forbidsAi(["Responses written with ChatGPT or other AI tools are not permitted."])).toBe(true);
    expect(forbidsAi(["We build AI products for developers.", "Why Acme?"])).toBe(false);
    expect(forbidsAi(["Experience with generative AI is a plus."])).toBe(false);
  });

  it("knows a question about using AI", () => {
    expect(asksAboutAiUse("Did you use AI tools to help write your application?")).toBe(true);
    expect(asksAboutAiUse("Have you used ChatGPT or similar for any part of this application?")).toBe(true);
    expect(asksAboutAiUse("How have you used AI in your engineering work?")).toBe(false);
  });

  it("takes long dashes out of a draft", async () => {
    const { answers } = await draftAnswers(fakeDrafter([], () => "I build APIs — mostly in Go."), {
      profile: applicant, job: { title: "Engineer", company: "Acme", location: "" }, description: null, examples: [], questions: [control("a", "Why Acme?")],
    });
    expect(answers.get("a")).toBe("I build APIs, mostly in Go.");
  });
});

describe("drafts on a page", () => {
  const why = control("why", "Why Acme?");
  const ai = control("ai", "Did you use AI tools to help write your application?", { kind: "radio", options: ["Yes", "No"] });

  it("fills a draft for the person watching, shown like a guess, and says yes to the AI question", async () => {
    const { env, sqlite } = await writtenDb("draft");
    const sent: string[] = [];
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: [why, ai], guessRequired: true, drafter: fakeDrafter(sent) }, undefined, NOW);
    expect(plan.steps).toContainEqual({ ref: "why", kind: "textarea", value: "Draft for: Why Acme?" });
    expect(plan.steps).toContainEqual({ ref: "ai", kind: "radio", value: "Yes" });
    expect(plan.inferred.map((guess) => guess.ref)).toContain("why");
    expect(sent[0]).toContain("Build payments APIs in Go.");
    expect(sent[0]).toContain("Root Insurance");
    expect(sqlite.query("SELECT job_id FROM written_drafts").all()).toEqual([{ job_id: "job-1" }]);
  });

  it("brings a send's draft back to the person on Draft, and sends it on Send", async () => {
    const draft = await writtenDb("draft");
    const held = await planApplication(draft.env, "user-1", { jobId: "job-1", controls: [why, ai], drafter: fakeDrafter() }, undefined, NOW);
    expect(held.steps.map((step) => step.ref)).not.toContain("why");
    expect(held.needs).toContainEqual(expect.objectContaining({ ref: "why", draft: "Draft for: Why Acme?" }));
    // Nothing went in, so the AI question is theirs.
    expect(held.needs.map((need) => need.ref)).toContain("ai");

    const send = await writtenDb("send");
    const sent = await planApplication(send.env, "user-1", { jobId: "job-1", controls: [why], drafter: fakeDrafter() }, undefined, NOW);
    expect(sent.steps).toContainEqual({ ref: "why", kind: "textarea", value: "Draft for: Why Acme?" });
  });

  it("drafts nothing for an employer that asks for no AI, or with the setting off", async () => {
    const forbidden = await writtenDb("send", "Please do not use AI tools when writing your application.");
    const sent: string[] = [];
    const plan = await planApplication(forbidden.env, "user-1", { jobId: "job-1", controls: [why], guessRequired: true, drafter: fakeDrafter(sent) }, undefined, NOW);
    expect(sent).toEqual([]);
    expect(plan.steps.map((step) => step.ref)).not.toContain("why");

    const off = await writtenDb("off");
    await planApplication(off.env, "user-1", { jobId: "job-1", controls: [why], guessRequired: true, drafter: fakeDrafter(sent) }, undefined, NOW);
    expect(sent).toEqual([]);
  });

  it("leaves a question the facts can't answer for the person", async () => {
    const { env } = await writtenDb("send");
    const story = control("story", "Tell us about a time you disagreed with a teammate.");
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: [story], drafter: fakeDrafter([], () => null as unknown as string) }, undefined, NOW);
    expect(plan.needs.map((need) => need.ref)).toEqual(["story"]);
  });

  it("learns the person's voice from their own answers, never from a draft", async () => {
    const { env, sqlite } = await writtenDb("draft");
    const theirs = "I started programming by fixing my high school's attendance spreadsheet, and that habit of fixing the thing in front of me stuck with me through college.";
    sqlite.run(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES ('user-1', 'q:about you', 'About you', ?, ?)`, [JSON.stringify(theirs), NOW.toISOString()]);
    const first: string[] = [];
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: [why], guessRequired: true, drafter: fakeDrafter(first, () => "A".repeat(200)) }, undefined, NOW);
    expect(first[0]).toContain(theirs);
    // The draft is saved like any typed answer, but isn't taken as their writing.
    sqlite.run(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES ('user-1', 'q:why acme', 'Why Acme?', ?, ?)`, [JSON.stringify(plan.steps[0]!.value), new Date(NOW.getTime() + 1000).toISOString()]);
    const second: string[] = [];
    await planApplication(env, "user-1", { jobId: "job-1", controls: [control("proud", "Tell us about a project you're proud of.")], guessRequired: true, drafter: fakeDrafter(second) }, undefined, NOW);
    expect(second[0]).toContain(theirs);
    expect(second[0]).not.toContain("A".repeat(200));
  });
});
