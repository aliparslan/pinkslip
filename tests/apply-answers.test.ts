import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { createEmptyResumeProfile, type ResumeProfile } from "../shared/resume-profile";
import type { FormControl } from "../shared/application-form";
import {
  answersByTopic,
  answerTopic,
  describeCommonAnswer,
  effectiveAuthorization,
  staleAuthorizationKeys,
  validCommonAnswer,
} from "../shared/application-answers";
import { applicantFacts, isSecretQuestion, learnAnswers, planApplication } from "../worker/apply/plan";
import type { JevRunner } from "../worker/jev";
import applyRoutes from "../worker/routes/apply";
import type { Env, Variables } from "../worker/types";
import { sqliteD1 } from "./sqlite-d1";

const empty = createEmptyResumeProfile();
const student: ResumeProfile = {
  ...empty,
  contact: { ...empty.contact, name: "Ali Arslan", email: "ali@example.com", location: "Austin, TX" },
};

async function answersDb() {
  const { sqlite, db } = sqliteD1();
  sqlite.run(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'user')`);
  sqlite.run(`CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL)`);
  sqlite.run(`CREATE TABLE jobs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, title TEXT NOT NULL, location TEXT NOT NULL DEFAULT '')`);
  sqlite.run(`CREATE TABLE user_profiles (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT, updated_at TEXT)`);
  sqlite.run(`CREATE TABLE user_search_profiles (user_id TEXT PRIMARY KEY, profile_json TEXT NOT NULL, onboarding_completed_at TEXT)`);
  sqlite.run(`CREATE TABLE classification_daily_budget (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, reported_cost_usd REAL NOT NULL DEFAULT 0)`);
  sqlite.run(await Bun.file(new URL("../migrations/0085_application_prep.sql", import.meta.url)).text());
  sqlite.run(`INSERT INTO users (id, name) VALUES ('user-1', 'Ali'), ('user-2', 'Sam')`);
  sqlite.run(`INSERT INTO user_profiles (user_id, data) VALUES ('user-1', '${JSON.stringify(student).replace(/'/g, "''")}')`);
  const env = { DB: db, AUTO_APPLY: "on" } as Env;
  return { sqlite, db, env };
}

function routes(env: Env, userId = "user-1") {
  const app = new Hono<{ Bindings: Env; Variables: Variables }>();
  app.use("*", async (c, next) => {
    c.set("userId", userId);
    c.set("sessionId", null);
    c.set("sessionState", "authenticated");
    c.set("authTransport", "native");
    await next();
  });
  app.route("/apply", applyRoutes);
  return (path: string, init?: RequestInit, environment: Env = env) =>
    (app.fetch as unknown as (request: Request, env: Env) => Promise<Response>)(
      new Request(`https://pinkslip.test/apply${path}`, init),
      environment,
    );
}

const put = (value: unknown, label?: string): RequestInit => ({
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(label === undefined ? { value } : { value, label }),
});

const control = (ref: string, kind: FormControl["kind"], label: string, extra: Partial<FormControl> = {}): FormControl => ({
  ref, kind, label, required: true, options: [], searchable: false, value: null, ...extra,
});

function jevWhenFactsSay(needle: string, seen: string[] = []): JevRunner {
  return {
    async run(_model, inputs) {
      const { state, questions } = inputs as { state: string; questions: Record<string, unknown> };
      seen.push(state);
      const choice = state.includes(needle) ? "Yes" : "Not stated";
      const answers = Object.fromEntries(Object.keys(questions).map((ref) => [ref, { choice, probabilities: { [choice]: 0.9 } }]));
      return { state: "Completed", result: { answers, usage: { input_tokens: 100 } } };
    },
  };
}

describe("answers routes", () => {
  it("lists, edits, and deletes remembered answers", async () => {
    const { env, sqlite } = await answersDb();
    const call = routes(env);
    await learnAnswers(env.DB, "user-1", [
      control("a", "combobox", "Are you open to relocation?", { options: ["Yes", "No"], value: "Yes" }),
      control("b", "text", "What's your favorite programming language?", { value: "Go" }),
    ], new Date("2026-10-01T00:00:00Z"));

    const listed = await (await call("/answers")).json() as { answers: Array<{ key: string; label: string; value: unknown }> };
    expect(listed.answers.map((answer) => [answer.key, answer.value])).toEqual([
      ["q:what s your favorite programming language", "Go"],
      ["relocation", "yes"],
    ]);

    const key = encodeURIComponent("q:what s your favorite programming language");
    const edited = await call(`/answers/${key}`, put("Rust"));
    expect(edited.status).toBe(200);
    expect(await edited.json()).toMatchObject({
      key: "q:what s your favorite programming language",
      label: "What's your favorite programming language?",
      value: "Rust",
    });

    expect((await call(`/answers/${key}`, { method: "DELETE" })).status).toBe(204);
    expect(sqlite.query("SELECT answer_key FROM application_answers").all()).toEqual([{ answer_key: "relocation" }]);
  });

  it("saves up-front answers under their shared keys", async () => {
    const { env, sqlite } = await answersDb();
    const call = routes(env);
    expect((await call("/answers/office_days", put("3"))).status).toBe(200);
    expect(await (await call("/answers/start_date", put("2027-06-01"))).json())
      .toMatchObject({ key: "start_date", label: "Earliest start", value: "2027-06-01" });
    expect((await call("/answers/pronouns", put(" she/her "))).status).toBe(200);
    expect(sqlite.query("SELECT answer_key, value_json FROM application_answers WHERE user_id = 'user-1' ORDER BY answer_key").all()).toEqual([
      { answer_key: "office_days", value_json: "\"3\"" },
      { answer_key: "pronouns", value_json: "\"she/her\"" },
      { answer_key: "start_date", value_json: "\"2027-06-01\"" },
    ]);
    // Another user sees none of it.
    const other = await (await routes(env, "user-2")("/answers")).json() as { answers: unknown[] };
    expect(other.answers).toEqual([]);
  });

  it("rejects answers of the wrong shape or size", async () => {
    const { env } = await answersDb();
    const call = routes(env);
    const status = async (path: string, init: RequestInit) => (await call(path, init)).status;
    expect(await status("/answers/office_days", put("6"))).toBe(400);
    expect(await status("/answers/office_days", put(3))).toBe(400);
    expect(await status("/answers/relocation", put("maybe"))).toBe(400);
    expect(await status("/answers/salary", put("x".repeat(121)))).toBe(400);
    expect(await status("/answers/q%3Aanything", put(""))).toBe(400);
    expect(await status("/answers/q%3Aanything", put("x".repeat(10_001)))).toBe(400);
    expect(await status("/answers/q%3Aanything", put(["a", 7]))).toBe(400);
    expect(await status("/answers/q%3Aanything", put(Array.from({ length: 51 }, (_, index) => String(index))))).toBe(400);
    expect(await status("/answers/q%3Aanything", { method: "PUT", body: "{}" })).toBe(400);
    expect(await status(`/answers/${"k".repeat(300)}`, put("yes"))).toBe(400);
    expect(await status("/answers/q%3Aanything", put(["Python", "Go"]))).toBe(200);
  });

  it("is hidden while the flag is off", async () => {
    const { env } = await answersDb();
    expect((await routes(env)("/answers", undefined, { ...env, AUTO_APPLY: "off" })).status).toBe(404);
  });
});

describe("up-front answers when filling a page", () => {
  it("never keep or fill a password or a government number, whatever sends them", async () => {
    const { env, sqlite } = await answersDb();
    const secrets = [
      control("p", "text", "Password", { value: "hunter2" }),
      control("c", "text", "Confirm Password", { value: "hunter2" }),
      control("s", "text", "Social Security Number", { value: "123-45-6789" }),
      control("b", "text", "Date of Birth", { value: "1999-04-02" }),
      control("b2", "text", "Birthday (MM/DD/YYYY)", { value: "04/02/1999" }),
      control("d", "text", "Driver’s License Number", { value: "D1234567" }),
      control("d2", "text", "Driving licence no.", { value: "QUINN901029A99" }),
      control("n", "text", "National ID", { value: "AB123456C" }),
      control("n2", "text", "National Insurance Number", { value: "QQ123456C" }),
      control("t", "text", "Taxpayer Identification Number", { value: "912-34-5678" }),
      control("q", "text", "Security question: your first pet", { value: "Biscuit" }),
      control("m", "text", "Mother's maiden name", { value: "Quinn" }),
      control("i", "text", "Create a 4-digit PIN", { value: "4821" }),
    ];
    expect(await learnAnswers(env.DB, "user-1", secrets)).toBe(0);
    expect(sqlite.query("SELECT count(*) AS n FROM application_answers").get()).toEqual({ n: 0 });
    const plan = await planApplication(env, "user-1", { jobId: null, controls: [...secrets, control("r", "radio", "Are you willing to relocate?", { options: ["Yes", "No"] })] }, undefined);
    expect([...plan.needs.map((need) => need.ref), ...plan.steps.map((step) => step.ref)]).toEqual(["r"]);
  });

  it("still asks ordinary questions that sound close", async () => {
    const { env } = await answersDb();
    const close = [
      control("v", "radio", "Do you have a valid passport?", { options: ["Yes", "No"] }),
      control("l", "radio", "Do you have a valid driver's license?", { options: ["Yes", "No"] }),
      control("o", "radio", "National origin", { options: ["Prefer not to say", "Other"] }),
      control("a", "radio", "Are you at least 18 years of age?", { options: ["Yes", "No"] }),
    ];
    const plan = await planApplication(env, "user-1", { jobId: null, controls: close }, undefined);
    expect([...plan.needs.map((need) => need.ref), ...plan.steps.map((step) => step.ref)].sort()).toEqual(["a", "l", "o", "v"]);
    expect(isSecretQuestion("PIN code")).toBe(false);
    expect(isSecretQuestion("Postal / PIN Code")).toBe(false);
  });

  it("fill a shared question directly", async () => {
    const { env } = await answersDb();
    const relocate = [control("r", "radio", "Are you willing to relocate?", { options: ["Yes", "No"] })];
    const before = await planApplication(env, "user-1", { jobId: null, controls: relocate }, undefined);
    expect(before.needs.map((need) => need.ref)).toEqual(["r"]);

    await routes(env)("/answers/relocation", put("yes"));
    const after = await planApplication(env, "user-1", { jobId: null, controls: relocate }, undefined);
    expect(after.steps).toEqual([{ ref: "r", kind: "radio", value: "Yes" }]);
    expect(after.needs).toEqual([]);
  });

  it("reach Jev even when many learned answers are newer", async () => {
    const { env } = await answersDb();
    const call = routes(env);
    await call("/answers/office_days", put("3"));
    await learnAnswers(env.DB, "user-1", Array.from({ length: 45 }, (_, index) =>
      control(`l${index}`, "text", `Question number ${index}`, { value: `Answer ${index}` })), new Date(Date.now() + 60_000));

    const question = [control("q", "radio", "This role requires 3 days a week in San Mateo. Are you able to do this?", { options: ["Yes", "No"] })];
    const seen: string[] = [];
    const plan = await planApplication(env, "user-1", { jobId: null, controls: question, guessRequired: true }, jevWhenFactsSay("office: Up to 3 (hybrid)", seen));
    expect(plan.steps).toEqual([{ ref: "q", kind: "radio", value: "Yes" }]);
    expect(seen[0]).toContain("Answers the applicant set for every application:");
    expect(seen[0].match(/- Question number/g)).toHaveLength(40);

    await call("/answers/office_days", put("0"));
    const remote = await planApplication(env, "user-1", { jobId: null, controls: question, guessRequired: true }, jevWhenFactsSay("office: Up to 3 (hybrid)"));
    expect(remote.needs.map((need) => need.ref)).toEqual(["q"]);
  });

  it("writes each up-front answer as a plain fact", () => {
    const facts = applicantFacts({
      profile: student,
      name: "",
      workAuthorization: null,
      answered: [],
      preferences: [{ label: "Earliest start date", value: describeCommonAnswer("start_date", "2027-06-01") }],
      job: null,
    });
    expect(facts).toContain("- Earliest start date: June 1, 2027");
    expect(describeCommonAnswer("office_days", "0")).toBe("None; fully remote roles only");
    expect(describeCommonAnswer("office_days", "5")).toBe("Any, including fully onsite (5 days a week)");
    expect(describeCommonAnswer("relocation", "no")).toBe("No");
  });
});

describe("up-front answer rules", () => {
  it("validates each common question's value", () => {
    expect(validCommonAnswer("office_days", "4")).toBe("4");
    expect(validCommonAnswer("office_days", "hybrid")).toBeNull();
    expect(validCommonAnswer("relocation", "yes")).toBe("yes");
    expect(validCommonAnswer("start_date", "2027-06-01")).toBe("2027-06-01");
    expect(validCommonAnswer("start_date", "Immediately")).toBe("Immediately");
    expect(validCommonAnswer("pronouns", "  ")).toBeNull();
  });

  it("groups answers from forms by what they ask, as saved on real forms", () => {
    const topic = (label: string, value = "Yes") => answerTopic({ label, value });
    expect(topic("Are you a US Citizen or Lawful Permanent Resident?*")).toBe("Work status");
    expect(topic("US Export Control laws 2026: Do you hold an ADDITIONAL citizenship, nationality, or permanent residence?")).toBe("Work status");
    expect(topic("Have you held H-1B status, or had an H-1B petition approved on your behalf?")).toBe("Work status");
    expect(topic("If offered employment by Amazon, would you be legally eligible to begin employment immediately?")).toBe("Work status");
    expect(topic("What are your salary requirements?")).toBe("Start and pay");
    expect(topic("Are you able to work from our San Francisco office three days per week?")).toBe("Office and location");
    expect(topic("Where do you plan on working from (for payroll tax purposes)?")).toBe("Office and location");
    expect(topic("Do you possess 3 years experience with API design and data modeling?")).toBe("Experience");
    expect(topic("Have you previously been employed by Amazon or any Amazon subsidiary?")).toBe("Experience");
    expect(topic("Are you subject to a non-competition agreement?")).toBe("Experience");
    expect(topic("GPA (Undergraduate)")).toBe("Education");
    expect(topic("What is your military status?")).toBe("About you");
    expect(topic("Why do you want to work at Discord?", "x".repeat(300))).toBe("Written answers");
    expect(topic("Are you comfortable completing a live coding interview without AI assistance?")).toBe("Experience");
    expect(topic("Anything else?")).toBe("Other questions");
  });

  it("lists topics in page order, newest answer first in each", () => {
    const answer = (label: string, updated_at: string) => ({ label, value: "Yes", updated_at });
    const grouped = answersByTopic([
      answer("GPA", "2026-11-01"), answer("Do you need sponsorship?", "2026-11-02"), answer("Are you a US citizen?", "2026-11-05"),
    ]);
    expect(grouped.map((group) => [group.topic, group.answers.map((item) => item.label)])).toEqual([
      ["Work status", ["Are you a US citizen?", "Do you need sponsorship?"]],
      ["Education", ["GPA"]],
    ]);
  });

  it("keeps work status to its choices, and says each as a plain fact", () => {
    expect(validCommonAnswer("citizenship", "us_citizen")).toBe("us_citizen");
    expect(validCommonAnswer("citizenship", "yes")).toBeNull();
    expect(validCommonAnswer("other_citizenship", "none")).toBe("none");
    expect(validCommonAnswer("other_citizenship", "Canada")).toBe("Canada");
    expect(validCommonAnswer("security_clearance", "active")).toBe("active");
    expect(validCommonAnswer("government_official", "maybe")).toBeNull();
    expect(describeCommonAnswer("other_citizenship", "none")).toContain("no citizenship, nationality or permanent residence");
    expect(describeCommonAnswer("government_official", "relative")).toBe("Not a government official, but a close relative is one");
  });

  it("drops saved answers that contradict a new work authorization", () => {
    const saved = [
      { key: "sponsorship", value: "yes" },
      { key: "work_authorization", value: "no" },
      { key: "relocation", value: "yes" },
    ];
    expect(effectiveAuthorization("authorized", saved)).toBe("sponsorship");
    expect(staleAuthorizationKeys("authorized", saved)).toEqual(["sponsorship", "work_authorization"]);
    // Needing sponsorship later says nothing against being authorized today.
    expect(staleAuthorizationKeys("sponsorship", [{ key: "work_authorization", value: "yes" }])).toEqual([]);
    expect(effectiveAuthorization("not_sure", [])).toBe("not_sure");
  });
});
