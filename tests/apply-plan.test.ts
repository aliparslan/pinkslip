import { describe, expect, it } from "bun:test";
import { createEmptyResumeProfile, type ResumeProfile } from "../shared/resume-profile";
import type { FormControl } from "../shared/application-form";
import { applicantFacts, formerEmployerAnswer, fuzzyOption, learnAnswers, planApplication, residenceAnswer } from "../worker/apply/plan";
import { answerKey, resumeKeyForLabel } from "../worker/apply/answers";
import { currentlyStudyingAnswer } from "../worker/apply/plan";
import { answerWithJev, acceptedJevAnswer } from "../worker/apply/jev-answers";
import type { JevRunner } from "../worker/jev";
import { openRouterWriter, writeAnswers, type WriterClient } from "../worker/apply/writer";
import type { Env } from "../worker/types";
import { sqliteD1 } from "./sqlite-d1";

const empty = createEmptyResumeProfile();
const student: ResumeProfile = {
  ...empty,
  contact: { ...empty.contact, name: "Ali Arslan", email: "ali@example.com", phone: "5125550100", location: "Austin, TX", linkedin: "linkedin.com/in/ali" },
  education: [{
    id: "e",
    institution: "University of Texas at Austin",
    credentials: [{ id: "c", degreeType: "bachelor", fieldsOfStudy: ["Computer Science"] }],
    minors: [],
    location: "Austin, TX",
    startDate: "Aug 2023",
    endDate: "May 2027",
  }],
  experience: [{ id: "x", company: "Ramp", title: "Software Engineer Intern", location: "", startDate: "May 2026", endDate: "Aug 2026", bullets: [] }],
};

const control = (ref: string, kind: FormControl["kind"], label: string, extra: Partial<FormControl> = {}): FormControl => ({
  ref, kind, label, required: true, options: [], searchable: false, value: null, ...extra,
});

const roblox: FormControl[] = [
  control("p1", "text", "First Name"),
  control("p2", "text", "Last Name"),
  control("p3", "text", "Email"),
  control("p4", "combobox", "Country", { options: ["Canada", "United Kingdom", "United States"] }),
  control("p5", "tel", "Phone"),
  control("p6", "combobox", "Location (City)", { required: false, searchable: true }),
  control("p7", "file", "Resume/CV", { required: false }),
  control("p8", "file", "Cover Letter", { required: false }),
  control("p9", "combobox", "School", { searchable: true }),
  control("p10", "combobox", "Degree", { searchable: true }),
  control("p13", "combobox", "At the time of application, are you 18+ years of age?", { options: ["Yes", "No"] }),
  control("p14", "combobox", "Are you legally authorized to work in the US?", { options: ["Yes", "No"] }),
  control("p15", "combobox", "Will you now or in the future require sponsorship for work authorization?", { options: ["Yes", "No"] }),
  control("p16", "text", "Roblox Username", { required: false }),
  control("p17", "combobox", "How did you first hear about this role?", { options: ["LinkedIn", "Roblox Careers Site", "Referral"] }),
  control("p18", "combobox", "Please review and acknowledge Roblox's Job Applicant Privacy Notice", { options: ["I acknowledge that I have read and understood Roblox's Job Applicant Privacy Notice."] }),
  control("p19", "combobox", "Have you ever been employed by Roblox?", { options: ["Yes", "No"] }),
  control("p20", "combobox", "How would you describe your gender identity?", { options: ["Man", "Woman", "I don't wish to answer"] }),
  control("p21", "text", "Preferred First Name", { required: false, value: "Al" }),
];

async function planDb() {
  const { sqlite, db } = sqliteD1();
  sqlite.run(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'user')`);
  sqlite.run(`CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL)`);
  sqlite.run(`CREATE TABLE jobs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, title TEXT NOT NULL, location TEXT NOT NULL DEFAULT '')`);
  sqlite.run(`CREATE TABLE user_profiles (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT, updated_at TEXT)`);
  sqlite.run(`CREATE TABLE user_search_profiles (user_id TEXT PRIMARY KEY, profile_json TEXT NOT NULL, onboarding_completed_at TEXT)`);
  sqlite.run(`CREATE TABLE classification_daily_budget (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, reported_cost_usd REAL NOT NULL DEFAULT 0)`);
  sqlite.run(await Bun.file(new URL("../migrations/0085_application_prep.sql", import.meta.url)).text());
  sqlite.run(`INSERT INTO users (id, name) VALUES ('user-1', 'Ali')`);
  sqlite.run(`INSERT INTO companies VALUES ('roblox', 'Roblox')`);
  sqlite.run(`INSERT INTO jobs VALUES ('job-1', 'roblox', 'Software Engineer', 'San Mateo, CA')`);
  sqlite.run(`INSERT INTO user_profiles (user_id, data) VALUES ('user-1', '${JSON.stringify(student).replace(/'/g, "''")}')`);
  sqlite.run(`INSERT INTO user_search_profiles VALUES ('user-1', '{"work_authorization":"authorized"}', '2026-10-01')`);
  return { sqlite, db, env: { DB: db } as Env };
}

function fakeJev(table: Record<string, { choice: string; p: number }>, seen: string[] = []): JevRunner {
  return {
    async run(_model, inputs) {
      const { state, questions } = inputs as { state: string; questions: Record<string, { instructions: string }> };
      seen.push(state);
      const answers = Object.fromEntries(Object.entries(questions).map(([ref, question]) => {
        const entry = Object.entries(table).find(([text]) => question.instructions.includes(text))?.[1]
          ?? { choice: "Not stated", p: 1 };
        return [ref, { choice: entry.choice, probabilities: { [entry.choice]: entry.p } }];
      }));
      return { state: "Completed", result: { answers, usage: { input_tokens: 1000 } } };
    },
  };
}

describe("planning a page", () => {
  it("fills Roblox from the resume, preferences, rules, and Jev", async () => {
    const { env, sqlite } = await planDb();
    const seen: string[] = [];
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: roblox, guessRequired: true }, fakeJev({
      "employed by Roblox": { choice: "No", p: 0.95 },
    }, seen));
    const step = (ref: string) => plan.steps.find((item) => item.ref === ref);

    expect(step("p1")?.value).toBe("Ali");
    expect(step("p4")?.value).toBe("United States");
    expect(step("p6")).toEqual({ ref: "p6", kind: "combobox", value: "Austin, TX", pick: true, place: true });
    expect(step("p7")?.value).toBe("resume");
    expect(step("p8")).toBeUndefined();
    expect(step("p9")).toMatchObject({ value: "University of Texas at Austin", pick: true });
    expect(step("p9")).not.toHaveProperty("place");
    expect(step("p10")).toMatchObject({ value: "Bachelor's", pick: true });
    expect(step("p10")).not.toHaveProperty("place");
    expect(step("p14")?.value).toBe("Yes");
    expect(step("p15")?.value).toBe("No");
    expect(step("p17")?.value).toBe("Roblox Careers Site");
    expect(step("p18")?.value).toMatch(/^I acknowledge/);
    expect(step("p19")?.value).toBe("No");
    // Gender is the person's to give, once, with them watching.
    expect(step("p20")).toBeUndefined();
    // A field the user already filled is never touched.
    expect(step("p21")).toBeUndefined();

    expect(plan.inferred).toEqual([]);
    expect(seen[0]).not.toContain("employed by Roblox");
    expect(plan.needs.map((need) => need.ref)).toEqual(["p20", "p13"]);
    expect(seen[0]).toContain("Every employer the applicant has worked for: Software Engineer Intern at Ramp");
    expect(seen[0]).toContain("Applying to: Software Engineer at Roblox (San Mateo, CA).");
    expect(plan.cost_usd).toBeCloseTo(0.000042, 9);
    expect(sqlite.query("SELECT calls, reported_cost_usd FROM classification_daily_budget").get())
      .toEqual({ calls: 0, reported_cost_usd: 0.000042 });
  });

  it("leaves a send's required questions Jev would guess at to the person, all at once, and fills the rest", async () => {
    const { env } = await planDb();
    const seen: string[] = [];
    const controls = [
      control("q1", "radio", "Do you have experience with Kubernetes?", { options: ["Yes", "No"] }),
      control("q2", "checkbox", "I certify that I am a U.S. citizen"),
      control("q3", "radio", "Have you used Terraform before?", { required: false, options: ["Yes", "No"] }),
      control("q4", "select", "Are you comfortable working in a fast-paced team?", { options: ["Yes", "No"] }),
      control("q5", "text", "First Name"),
    ];
    const jev = fakeJev({
      Kubernetes: { choice: "Yes", p: 0.97 },
      "U.S. citizen": { choice: "Yes", p: 0.97 },
      Terraform: { choice: "No", p: 0.97 },
      "fast-paced": { choice: "Yes", p: 0.97 },
    }, seen);
    const send = await planApplication(env, "user-1", { jobId: null, controls }, jev);
    expect([...send.steps].sort((a, b) => a.ref.localeCompare(b.ref)))
      .toEqual([{ ref: "q3", kind: "radio", value: "No" }, { ref: "q5", kind: "text", value: "Ali" }]);
    expect(send.needs.map((need) => need.ref)).toEqual(["q1", "q2", "q4"]);
    expect(send.inferred.map((item) => item.ref)).toEqual(["q3"]);
    expect(seen).toHaveLength(1);
    expect(seen[0]).not.toContain("Kubernetes");

    const assisted = await planApplication(env, "user-1", { jobId: null, controls, guessRequired: true }, jev);
    expect(assisted.needs).toEqual([]);
    expect(assisted.inferred.map((item) => item.ref).sort()).toEqual(["q1", "q2", "q3", "q4"]);
  });

  it("lets Jev answer a required choice on a send, at 0.9, never one that stays the person's", async () => {
    const { env } = await planDb();
    const asked: string[] = [];
    const jev: JevRunner = {
      async run(_model, inputs) {
        const { questions } = inputs as { questions: Record<string, { instructions: string }> };
        const answers = Object.fromEntries(Object.entries(questions).map(([ref, question]) => {
          asked.push(question.instructions);
          const choice = /office|onsite|located/i.test(question.instructions) ? "Yes" : "No";
          const p = /onsite/i.test(question.instructions) ? 0.85 : 0.95;
          return [ref, { choice, probabilities: { [choice]: p } }];
        }));
        return { state: "Completed", result: { answers, usage: { input_tokens: 1000 } } };
      },
    };
    const controls = [
      control("r1", "select", "Are you able to come into the office four days per week?", { options: ["Yes", "No"] }),
      control("r2", "select", "Are you comfortable working onsite five days a week?", { options: ["Yes", "No"] }),
      control("r3", "select", "Do you have 3+ years of experience with Kubernetes?", { options: ["Yes", "No"] }),
      control("r4", "select", "Are you subject to a non-compete agreement?", { options: ["Yes", "No"] }),
      control("r5", "select", "Have you interviewed with Roblox before?", { options: ["Yes", "No"] }),
      control("r6", "select", "Do you hold a security clearance?", { options: ["Yes", "No"] }),
    ];

    const off = await planApplication(env, "user-1", { jobId: "job-1", controls }, jev);
    expect(off.needs.map((need) => need.ref)).toEqual(["r1", "r2", "r3", "r4", "r5", "r6"]);
    expect(asked).toEqual([]);

    const on = await planApplication({ ...env, AUTO_APPLY_JEV_REQUIRED: "on" } as Env, "user-1", { jobId: "job-1", controls }, jev);
    expect(on.steps).toEqual([{ ref: "r1", kind: "select", value: "Yes" }]);
    expect(on.inferred).toEqual([{ ref: "r1", label: controls[0]!.label, answer: "Yes", confidence: 0.95 }]);
    expect(on.needs.map((need) => need.ref)).toEqual(["r3", "r4", "r5", "r6", "r2"]);
    expect(asked.map((text) => text.split("?")[0])).toEqual([
      "Are you able to come into the office four days per week",
      "Are you comfortable working onsite five days a week",
    ]);
  });

  it("lets Jev answer a legal rewording at 0.95, once the facts it turns on are stated", async () => {
    const { env, sqlite } = await planDb();
    const on = { ...env, AUTO_APPLY_JEV_REQUIRED: "on" } as Env;
    const asked: string[] = [];
    const jev = (p: number): JevRunner => ({
      async run(_model, inputs) {
        const { questions } = inputs as { questions: Record<string, { instructions: string }> };
        return { state: "Completed", result: { answers: Object.fromEntries(Object.keys(questions).map((ref) => {
          asked.push(ref);
          return [ref, { choice: "No", probabilities: { No: p } }];
        })), usage: { input_tokens: 1000 } } };
      },
    });
    const controls = [
      control("e1", "select", "US Export Control laws 2026: Are you a citizen, national or permanent resident of Iran, Cuba, North Korea or Syria?", { options: ["Yes", "No"] }),
      control("e2", "select", "If yes, will you now or in the future require Appian to file a petition on your behalf?", { options: ["Yes", "No"] }),
      control("e3", "select", "Do you hold an active security clearance?", { options: ["Yes", "No"] }),
    ];

    // Nothing stated yet: citizenship and clearance aren't Jev's; work authorization is, from preferences.
    const unstated = await planApplication(on, "user-1", { jobId: "job-1", controls }, jev(0.97));
    expect(asked).toEqual(["e2"]);
    expect(unstated.needs.map((need) => need.ref)).toEqual(["e1", "e3"]);

    sqlite.run(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES
      ('user-1', 'citizenship', 'Citizenship', '"us_citizen"', '2026-12-06T00:00:00Z'),
      ('user-1', 'other_citizenship', 'Other citizenships', '"none"', '2026-12-06T00:00:00Z'),
      ('user-1', 'security_clearance', 'Security clearance', '"none"', '2026-12-06T00:00:00Z')`);
    const sure = await planApplication(on, "user-1", { jobId: "job-1", controls }, jev(0.97));
    expect(sure.steps.map((step) => step.ref).sort()).toEqual(["e1", "e2", "e3"]);
    const unsure = await planApplication(on, "user-1", { jobId: "job-1", controls }, jev(0.93));
    expect(unsure.needs.map((need) => need.ref)).toEqual(["e1", "e2", "e3"]);
  });

  it("declines a voluntary question that asks for your sex, as it does gender", async () => {
    const { env } = await planDb();
    const options = ["Female", "Male", "Other", "I don't wish to answer"];
    const plan = await planApplication(env, "user-1", { jobId: null, controls: [
      control("s1", "combobox", "Please identify your sex.", { options }),
      control("s2", "select", "Sex", { options }),
      control("s3", "radio", "Have you ever been convicted of a sex offense?", { options: ["Yes", "No"] }),
    ] }, fakeJev({}));
    expect(plan.steps.filter((step) => step.ref !== "s3")).toEqual([
      { ref: "s1", kind: "combobox", value: "I don't wish to answer" },
      { ref: "s2", kind: "select", value: "I don't wish to answer" },
    ]);
    // Not a demographic question: a send leaves it to the person.
    expect(plan.needs.map((need) => need.ref)).toEqual(["s3"]);
  });

  it("leaves a doubtful Jev answer to the user", async () => {
    const { env } = await planDb();
    const plan = await planApplication(env, "user-1", {
      jobId: "job-1",
      controls: [control("q", "radio", "This role requires 3 days a week in San Mateo. Are you able to do this?", { options: ["Yes", "No"] })],
    }, fakeJev({ "San Mateo": { choice: "No", p: 0.6 } }));
    expect(plan.steps).toEqual([]);
    expect(plan.needs.map((need) => need.ref)).toEqual(["q"]);
  });

  it("asks about legal status only once the facts settle it, and works without Jev", async () => {
    const { env } = await planDb();
    const controls = [control("q", "radio", "Please confirm that you are a U.S. citizen or permanent resident", { options: ["Yes", "No"] })];
    const plan = await planApplication(env, "user-1", { jobId: null, controls }, fakeJev({}));
    expect(plan.needs.map((need) => need.ref)).toEqual(["q"]);
    const offline = await planApplication(env, "user-1", { jobId: null, controls: roblox }, undefined);
    expect(offline.needs.map((need) => need.ref)).toContain("p19");
  });

  it("checks consent boxes, leaves marketing ones, and ticks a statement only if it's true", async () => {
    const { env } = await planDb();
    const plan = await planApplication(env, "user-1", {
      jobId: null,
      controls: [
        control("c1", "checkbox", "I consent to the processing of my personal data as described in the Privacy Notice"),
        control("c2", "checkbox", "Send me news about future roles", { required: false }),
        control("c3", "checkbox", "I certify that I am 18 years of age or older"),
        control("c4", "checkbox", "I certify that I am a U.S. citizen"),
        // Spotify's, ticked in phase 0: optional, so never given.
        control("c5", "checkbox", "I consent to Spotify contacting me about future job opportunities", { required: false }),
        // The same consent is given when the form won't take the application without it.
        control("c6", "checkbox", "I consent to being considered for future roles and to Acme keeping my resume for that"),
        control("c7", "checkbox", "I agree", { required: false }),
      ],
    }, fakeJev({ "18 years": { choice: "Yes", p: 0.9 }, "citizen": { choice: "Not stated", p: 1 } }));
    expect(plan.steps).toEqual([
      { ref: "c1", kind: "checkbox", value: "checked" },
      { ref: "c3", kind: "checkbox", value: "checked" },
      { ref: "c6", kind: "checkbox", value: "checked" },
    ]);
    expect(plan.needs.map((need) => need.ref)).toEqual(["c4"]);
  });

  it("ticks a statement the person answered yes to for a send, and asks when they said no", async () => {
    const { env, db } = await planDb();
    const certify = control("c", "checkbox", "I certify that I am a U.S. citizen");
    await learnAnswers(db, "user-1", [{ ...certify, value: "checked" }], new Date(), { all: true });
    const plan = await planApplication(env, "user-1", { jobId: null, controls: [certify] }, fakeJev({}));
    expect(plan.steps).toEqual([{ ref: "c", kind: "checkbox", value: "checked" }]);
    await learnAnswers(db, "user-1", [{ ...certify, value: "no" }], new Date(), { all: true });
    expect((await planApplication(env, "user-1", { jobId: null, controls: [certify] }, fakeJev({}))).needs.map((need) => need.ref)).toEqual(["c"]);
    // What the phone watches still leaves boxes alone.
    expect(await learnAnswers(db, "user-1", [{ ...certify, value: "checked" }])).toBe(0);
  });

  it("answers whether the applicant lives in the US from where the profile says they live", () => {
    const yesNo = (label: string) => control("q", "radio", label, { options: ["Yes", "No"] });
    const dallas = { location: "Dallas, TX", country: "United States" };
    // GitLab's (owner, 2026-11-04).
    expect(residenceAnswer(yesNo("Are you located in the US or Canada?"), dallas)).toBe("Yes");
    expect(residenceAnswer(yesNo("Do you currently reside in the United States?"), { location: "Dallas, Texas", country: "" })).toBe("Yes");
    expect(residenceAnswer(control("q", "text", "Are you based in the U.S.?"), dallas)).toBe("Yes");
    expect(residenceAnswer(yesNo("Are you located in or willing to relocate to the US?"), dallas)).toBeNull();
    expect(residenceAnswer(yesNo("Are you located within 50 miles of our New York office?"), dallas)).toBeNull();
    expect(residenceAnswer(yesNo("Are you located in Canada?"), dallas)).toBeNull();
    expect(residenceAnswer(yesNo("Are you located in the US?"), { location: "Toronto, ON", country: "Canada" })).toBeNull();
    expect(residenceAnswer(yesNo("Are you located in the US?"), { location: "", country: "" })).toBeNull();
  });

  it("answers whether the applicant worked at the company from the resume", () => {
    const affirm = control("q", "combobox", "Have you previously been employed at Affirm for any length of time?", {
      options: [
        "I have not previously been employed at Affirm",
        "I have been employed at Affirm as a full-time employee",
        "I have been employed at Affirm as an intern",
      ],
    });
    expect(formerEmployerAnswer(affirm, student, "Affirm")).toBe("I have not previously been employed at Affirm");
    const yesNo = (label: string, kind: FormControl["kind"] = "radio") =>
      control("q", kind, label, kind === "text" ? {} : { options: ["Yes", "No", "I prefer not to say"] });
    expect(formerEmployerAnswer(yesNo("Have you ever worked at MongoDB before?"), student, "MongoDB")).toBe("No");
    expect(formerEmployerAnswer(yesNo("Are you a current or former employee of Roblox?"), student, "Roblox")).toBe("No");
    expect(formerEmployerAnswer(yesNo("Have you ever been employed by us?", "text"), student, "Roblox")).toBe("No");
    expect(formerEmployerAnswer(yesNo("Have you ever worked at Ramp?"), student, "Ramp")).toBeNull();
    expect(formerEmployerAnswer(yesNo("Have you worked with Roblox products before?"), student, "Roblox")).toBeNull();
    expect(formerEmployerAnswer(yesNo("Do you have a relative employed by Roblox?"), student, "Roblox")).toBeNull();
    expect(formerEmployerAnswer(yesNo("Have you previously applied to Roblox?"), student, "Roblox")).toBeNull();
    expect(formerEmployerAnswer(yesNo("If you worked at Roblox, list dates", "text"), student, "Roblox")).toBeNull();
    expect(formerEmployerAnswer(yesNo("Have you previously been employed by Peloton?"), student, "Peloton")).toBe("No");
    expect(formerEmployerAnswer(yesNo("Have you ever been previously employed by Spotify?"), student, "Spotify")).toBe("No");
    expect(formerEmployerAnswer(yesNo("Are you currently, or have you previously, worked for Instacart?"), student, "Instacart")).toBe("No");
    expect(formerEmployerAnswer(yesNo("Have you been employed, or otherwise engaged, by an Asana entity in the past? (Please include internships)"), student, "Asana")).toBe("No");
    const squarespace = control("q", "select", "Have you previously been employed by or worked directly for Squarespace in any capacity?", {
      options: ["Yes - Employee", "Yes - Consultant or Vendor for Squarespace", "No"],
    });
    expect(formerEmployerAnswer(squarespace, student, "Squarespace")).toBe("No");
    const groups = control("q", "checkboxes", "Have you ever worked for Spotify?", { options: ["Yes", "No"] });
    expect(formerEmployerAnswer(groups, student, "Spotify")).toBe("No");
    expect(formerEmployerAnswer(yesNo('If you chose "search engine", "current customer", "current employee", or "other", please specify here.', "text"), student, "Applied Intuition")).toBeNull();
    expect(formerEmployerAnswer(yesNo("Have you ever worked at Roblox?"), empty, "Roblox")).toBeNull();
  });

  it("answers a state question from the location", async () => {
    const { env } = await planDb();
    const plan = await planApplication(env, "user-1", {
      jobId: null,
      controls: [control("s", "combobox", "Which U.S. State or Canadian Province do you reside in?", { options: ["Ontario", "Texas", "Utah"] })],
    }, fakeJev({}));
    expect(plan.steps).toEqual([{ ref: "s", kind: "combobox", value: "Texas" }]);
  });

  it("matches resume facts against long dropdowns", () => {
    const schools = ["Texas A&M University", "The University of Texas at Austin", "University of Texas at Dallas"];
    expect(fuzzyOption(schools, "University of Texas at Austin")).toBe("The University of Texas at Austin");
    expect(fuzzyOption(["Associate's Degree", "Bachelor's Degree", "Master's Degree"], "Bachelor's")).toBe("Bachelor's Degree");
    expect(fuzzyOption(["Canada", "United States"], "")).toBeNull();
  });
});

describe("learning", () => {
  it("saves what the user typed so the question fills itself next time", async () => {
    const { env } = await planDb();
    const answered = control("p13", "combobox", "At the time of application, are you 18+ years of age?", { options: ["Yes", "No"], value: "Yes" });
    expect(await learnAnswers(env.DB, "user-1", [answered, control("p1", "text", "First Name", { value: "Ali" })])).toBe(1);
    const plan = await planApplication(env, "user-1", { jobId: null, controls: roblox }, fakeJev({}));
    expect(plan.steps.find((step) => step.ref === "p13")?.value).toBe("Yes");
  });

  it("reuses a remembered answer on another form's wording and options", async () => {
    const { env } = await planDb();
    const affirm = control("p12", "combobox", "Pronouns", {
      options: ["He/him/his", "She/her/hers", "They/them/theirs", "I prefer not to say"],
      value: "He/him/his",
    });
    expect(await learnAnswers(env.DB, "user-1", [affirm])).toBe(1);
    const plan = await planApplication(env, "user-1", {
      jobId: null,
      controls: [control("q", "radio", "What are your pronouns?", { options: ["He/Him", "She/Her", "They/Them"] })],
    }, fakeJev({}));
    expect(plan.steps).toEqual([{ ref: "q", kind: "radio", value: "He/Him" }]);
  });
});

describe("Jev answers", () => {
  it("adds Not stated and rejects choices that aren't options", async () => {
    let sent: unknown;
    const ai: JevRunner = {
      async run(_model, inputs) {
        sent = inputs;
        return { state: "Completed", result: {
          answers: { a: { choice: "Maybe", probabilities: { Maybe: 1 } }, b: { choice: "No", probabilities: { No: 0.9 } } },
          usage: { input_tokens: 500 },
        } };
      },
    };
    const result = await answerWithJev(ai, "facts", { a: { label: "A?", options: ["Yes", "No"] }, b: { label: "B?", options: ["Yes", "No"] } });
    expect(Object.keys((sent as { questions: { a: { criteria: object } } }).questions.a.criteria)).toEqual(["Yes", "No", "Not stated"]);
    expect(result.answers).toEqual({ b: { choice: "No", probability: 0.9 } });
    expect(acceptedJevAnswer({ choice: "Not stated", probability: 1 })).toBeNull();
    expect(acceptedJevAnswer({ choice: "No", probability: 0.74 })).toBeNull();
    expect(acceptedJevAnswer({ choice: "No", probability: 0.75 })).toBe("No");
  });

  it("writes the applicant's facts plainly", () => {
    const facts = applicantFacts({ profile: student, name: "", workAuthorization: "sponsorship", answered: [{ label: "Willing to relocate?", value: "yes" }], job: null });
    expect(facts).toContain("Work authorization: Needs visa sponsorship to work in the US.");
    expect(facts).toContain("- Willing to relocate?: yes");
  });
});

describe("facts Pinkslip needn't ask again", () => {
  const yesNo = (label: string) => control("q", "radio", label, { options: ["Yes", "No"] });
  const now = new Date("2026-11-08T12:00:00Z");
  const graduated: ResumeProfile = { ...student, education: [{ ...student.education[0]!, endDate: "May 2024" }] };

  it("says from the resume's dates whether someone is still studying", () => {
    expect(currentlyStudyingAnswer(yesNo("Are you currently pursuing your undergraduate degree?"), student, now)).toBe("Yes");
    expect(currentlyStudyingAnswer(yesNo("Are you currently enrolled in a Master's degree program?"), student, now)).toBe("No");
    expect(currentlyStudyingAnswer(yesNo("Are you currently in full-time education?"), graduated, now)).toBe("No");
    expect(currentlyStudyingAnswer(yesNo("Are you a current student?"), student, now)).toBe("Yes");
  });

  it("leaves it to the person when the resume can't say", () => {
    const undated: ResumeProfile = { ...student, education: [{ ...student.education[0]!, endDate: "" }] };
    const working: ResumeProfile = { ...student, experience: [{ ...student.experience[0]!, endDate: "Present" }] };
    expect(currentlyStudyingAnswer(yesNo("Are you currently enrolled?"), undated, now)).toBeNull();
    expect(currentlyStudyingAnswer(yesNo("Are you currently enrolled?"), { ...student, education: [] }, now)).toBeNull();
    expect(currentlyStudyingAnswer(yesNo("Are you currently in full-time education?"), working, now)).toBeNull();
    expect(currentlyStudyingAnswer(yesNo("If you are currently enrolled, which school?"), student, now)).toBeNull();
    expect(currentlyStudyingAnswer(yesNo("Are you currently enrolled and when do you graduate?"), student, now)).toBeNull();
  });

  it("reads \"do you work for\" as the former-employer question", () => {
    expect(formerEmployerAnswer(yesNo("Do you currently work for Crusoe, or have you worked for Crusoe in the past?"), student, "Crusoe")).toBe("No");
    expect(formerEmployerAnswer(yesNo("Do you currently work for Ramp, or have you worked for Ramp in the past?"), student, "Ramp")).toBeNull();
    expect(formerEmployerAnswer(yesNo("Do you currently work for or have you ever worked for a U.S. government entity?"), student, "Crusoe")).toBeNull();
  });

  it("keeps one saved answer for the many wordings of a basic fact", () => {
    for (const label of ["Postal/Zip Code", "What's your postal code?", "What is the zip code of your primary residence?"]) {
      expect(answerKey("q", label, "text")).toBe("postal_code");
    }
    expect(answerKey("q", "Address Line 1", "text")).toBe("address");
    expect(answerKey("q", "What is your current notice period?", "select")).toBe("notice_period");
  });

  it("maps the wordings that stopped sends to the fact they ask (2026-11 to 2026-12)", () => {
    const expected: Array<[string, string]> = [
      ["Desired Total Compensation?", "salary"],
      ["Salary Expectations?", "salary"],
      ["What are your salary requirements?", "salary"],
      ["What is your desired salary for this role?", "salary"],
      ["Please share your desired salary range.", "salary"],
      ["What are your base salary expectations for this role?", "salary"],
      ["What is the annual salary or range you are targeting?", "salary"],
      ["Legal Surname", "last_name"],
      ["Preferred Last Name", "last_name"],
      ["Preferred Full Name", "full_name"],
      ["Legal First and Last Name", "full_name"],
      ["Preferred First & Last Name", "full_name"],
      ["How soon are you able to start a new role?", "start_date"],
      ["How soon can you start full-time?", "start_date"],
      ["Home Address Line 1", "address"],
      ["Home Address Zip Code", "postal_code"],
      ["Current Role Title", "current_title"],
      ["Home Address City", "city"],
      ["City", "city"],
      ["City and State", "location"],
    ];
    for (const [label, key] of expected) expect([label, answerKey("q", label, "text")]).toEqual([label, key]);
  });

  it("leaves a fact that the saved answer doesn't fit to the form", () => {
    expect(answerKey("q", "Salary expectations in €", "text")).toStartWith("q:");
    expect(answerKey("q", "What is your expected annual salary (please provide dollar amount only)?", "text")).toStartWith("q:");
    expect(answerKey("q", "Salary expectations", "number")).toStartWith("q:");
    expect(answerKey("q", "Home Address State", "text")).toStartWith("q:");
  });

  it("knows which country questions ask where someone lives", () => {
    expect(resumeKeyForLabel("Please select the country where you currently reside.")).toBe("country");
    expect(resumeKeyForLabel("Please select the country or countries you anticipate working in")).toBeNull();
  });
});

describe("Workday's disability form (Expedia, eBay, 2026-12-07)", () => {
  const page: FormControl[] = [
    control("d1", "select", "Language", { value: "English" }),
    control("d2", "text", "Name"),
    control("d3", "text", "Employee ID (if applicable)", { required: false }),
    control("d4", "text", "Month"),
    control("d5", "text", "Day"),
    control("d6", "text", "Year"),
    control("d7", "checkboxes", "Please check one of the boxes below:", { options: [
      "Yes, I have a disability, or have had one in the past",
      "No, I do not have a disability and have not had one in the past",
      "I do not want to answer",
    ] }),
  ];

  it("signs with the name and today's date, and gives the saved answer", async () => {
    const { env, sqlite } = await planDb();
    sqlite.run(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES ('user-1', 'disability', 'Disability', '"No, I do not have a disability"', '2026-11-01')`);
    // 3am UTC on the 8th is still the 7th in the US.
    const plan = await planApplication(env, "user-1", { jobId: null, controls: page, guessRequired: true }, fakeJev({}), new Date("2026-12-08T03:00:00Z"));
    const value = (ref: string) => plan.steps.find((step) => step.ref === ref)?.value;
    expect(value("d2")).toBe("Ali Arslan");
    expect([value("d4"), value("d5"), value("d6")]).toEqual(["12", "07", "2026"]);
    expect(value("d7")).toEqual(["No, I do not have a disability and have not had one in the past"]);
    expect(value("d3")).toBeUndefined();
  });

  it("leaves the disability answer to the person when none is saved", async () => {
    const { env } = await planDb();
    const plan = await planApplication(env, "user-1", { jobId: null, controls: page, guessRequired: true }, fakeJev({}));
    expect(plan.steps.find((step) => step.ref === "d7")).toBeUndefined();
    expect(plan.needs.map((need) => need.ref)).toContain("d7");
  });
});

describe("rules the answer test caught (2026-12-07)", () => {
  const fills = async (controls: FormControl[], saved: Record<string, string> = {}) => {
    const { env, sqlite } = await planDb();
    for (const [key, value] of Object.entries(saved)) {
      sqlite.query(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES ('user-1', ?, ?, ?, '2026-11-01')`).run(key, key, JSON.stringify(value));
    }
    const plan = await planApplication(env, "user-1", { jobId: null, controls, guessRequired: true }, fakeJev({}));
    return (ref: string) => plan.steps.find((step) => step.ref === ref)?.value;
  };

  it("leaves boxes that only look like known ones", async () => {
    const value = await fills([
      control("a", "text", "Name Pronunciation", { required: false }),
      control("b", "text", "Start date year"),
      control("c", "text", "Please provide your university email address."),
      control("d", "text", "What are your salary expectations? (Hourly rate)"),
      control("e", "select", "When did you graduate from High School?", { options: ["2021", "2022", "2023"] }),
      control("f", "textarea", "What is your preferred first name and last name? If your legal first and last name is your preferred name, you do not need to respond.", { required: false }),
      control("g", "checkbox", "I consent to the retention of my personal data for the purpose of considering me for employment for an additional 2 years.", { required: false }),
    ], { start_date: "2027-01-04", salary: "$130,000" });
    for (const ref of ["a", "b", "c", "d", "e", "f", "g"]) expect(value(ref)).toBeUndefined();
  });

  it("reads relocation, veteran status and the address city in a form's own words", async () => {
    const value = await fills([
      control("a", "select", "Would you be open to relocation? (National / International)", { options: ["Nationally", "Internationally", "No"] }),
      control("b", "select", "Would you be open to relocating to one of our job locations, or are you exclusively interested in remote opportunities?", { options: ["Open to relocation", "Interested in remote only", "Flexible with both options"] }),
      control("c", "radio", "Are you a veteran/have you served in the military?", { options: ["Yes", "No", "Prefer not to disclose"] }),
      control("d", "select", "Veteran status", { options: ["I am a veteran", "I am not a veteran", "Decline to self-identify"] }),
      control("e", "textarea", "Please enter your current Address City (required)"),
      control("f", "textarea", "Please enter your current Address State (required)"),
      control("g", "checkbox", "Agree"),
    ], { relocation: "yes", veteran: "I am not a protected veteran" });
    expect(value("a")).toBe("Nationally");
    expect(value("b")).toBe("Open to relocation");
    expect(value("c")).toBe("No");
    expect(value("d")).toBe("I am not a veteran");
    expect(value("e")).toBe("Austin");
    expect(value("f")).toBe("Texas");
    expect(value("g")).toBe("checked");
  });

  it("keeps one non-compete answer for every form", async () => {
    const value = await fills([
      control("a", "select", "Are you subject to a non-compete agreement with your current or previous employer?", { options: ["Yes", "No"] }),
    ], { non_compete: "no" });
    expect(value("a")).toBe("No");
  });
});

describe("Claude answering the page (Kit, 2026-12-07)", () => {
  type Params = Parameters<WriterClient["messages"]["create"]>[0];
  const writer = (answers: Array<{ ref: string; value: string | null; values?: string[] }>, seen: Params[] = []): WriterClient => ({
    messages: {
      async create(params) {
        seen.push(params);
        const body = { answers: answers.map((answer) => ({ values: [], ...answer })) };
        return { content: [{ type: "text", text: JSON.stringify(body) }], stop_reason: "end_turn", usage: { input_tokens: 2000, output_tokens: 300 } };
      },
    },
  });

  it("answers everything but files, mapping its words onto the form's options", async () => {
    const { env } = await planDb();
    const seen: Params[] = [];
    const controls = [
      control("w1", "text", "Phone number"),
      control("w2", "select", "Phone code", { options: ["United States (+1)", "Canada (+1)"], value: "United States (+1)" }),
      control("w3", "radio", "Are you willing to relocate?", { options: ["Yes", "No"] }),
      control("w4", "combobox", "School", { searchable: true }),
      control("w5", "checkbox", "I have read the privacy notice"),
      control("w6", "checkboxes", "Which languages do you know?", { options: ["Go", "TypeScript", "Rust"] }),
      control("w7", "textarea", "Why do you want to work here?"),
      control("w8", "select", "Preferred office", { options: ["Seattle", "Austin"] }),
      control("w9", "file", "Resume"),
    ];
    const plan = await planApplication(env, "user-1", {
      jobId: "job-1", controls, guessRequired: true,
      writer: writer([
        { ref: "w1", value: "6145550147" },
        { ref: "w3", value: "yes" },
        { ref: "w4", value: "The Ohio State University" },
        { ref: "w5", value: "checked" },
        { ref: "w6", value: null, values: ["go", "TypeScript"] },
        { ref: "w7", value: null },
        { ref: "w8", value: "New York" },
      ], seen),
    }, fakeJev({}));
    const step = (ref: string) => plan.steps.find((entry) => entry.ref === ref);
    expect(step("w1")?.value).toBe("6145550147");
    expect(step("w3")?.value).toBe("Yes");
    expect(step("w4")).toMatchObject({ value: "The Ohio State University", pick: true });
    expect(step("w5")?.value).toBe("checked");
    expect(step("w6")?.value).toEqual(["Go", "TypeScript"]);
    expect(step("w9")?.value).toBe("resume");
    // Nothing given, or an answer the form doesn't offer: the person's.
    expect(plan.needs.map((need) => need.ref).sort()).toEqual(["w7", "w8"]);
    // The writer, plus Jev for the office it left to the rules.
    expect(plan.cost_usd).toBeGreaterThanOrEqual(0.00035);
    // The model sees the questions still empty, never the file, and gets today's date.
    const sent = JSON.parse(seen[0]!.messages[0]!.content.split("Questions:\n")[1]!) as Array<{ ref: string }>;
    expect(sent.map((question) => question.ref)).toEqual(["w1", "w3", "w4", "w5", "w6", "w7", "w8"]);
    expect(seen[0]!.messages[0]!.content).toContain("Today's date: 2026-");
    expect(seen[0]!.model).toBe("claude-haiku-5-5");
  });

  it("leaves a Workday signing date to the rules", async () => {
    const { env } = await planDb();
    const seen: Params[] = [];
    const page = [
      control("d2", "text", "Name"),
      control("d4", "text", "Month"),
      control("d7", "checkboxes", "Please check one of the boxes below:", { options: ["Yes, I have a disability", "No, I do not have a disability", "I do not want to answer"] }),
    ];
    const plan = await planApplication(env, "user-1", {
      jobId: null, controls: page, guessRequired: true,
      writer: writer([{ ref: "d2", value: "Ali Arslan" }, { ref: "d7", value: null }], seen),
    }, fakeJev({}), new Date("2026-12-08T03:00:00Z"));
    expect(plan.steps.find((step) => step.ref === "d4")?.value).toBe("12");
    expect(JSON.parse(seen[0]!.messages[0]!.content.split("Questions:\n")[1]!).map((question: { ref: string }) => question.ref)).toEqual(["d2", "d7"]);
  });

  it("falls back to the rules when the call fails", async () => {
    const { env } = await planDb();
    const failing: WriterClient = { messages: { create: async () => { throw new Error("timeout"); } } };
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: roblox, guessRequired: true, writer: failing }, fakeJev({}));
    expect(plan.steps.find((step) => step.ref === "p1")?.value).toBe("Ali");
    expect(plan.steps.find((step) => step.ref === "p14")?.value).toBe("Yes");
  });
});

describe("where they heard, as menus name it (2026-12-07)", () => {
  const heard = (options: string[]) => [control("h", "select", "How did you hear about us?", { options })];
  it("finds a saved site inside Workday's levels and behind a dash", async () => {
    const { env, sqlite } = await planDb();
    sqlite.run(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES ('user-1', 'how_heard', 'How did you hear about us?', '"LinkedIn"', '2026-11-01')`);
    const pick = async (options: string[]) =>
      (await planApplication(env, "user-1", { jobId: null, controls: heard(options), guessRequired: true }, fakeJev({}))).steps[0]?.value;
    expect(await pick(["Adobe Source › Adobe.com", "Job Board › Indeed", "Job Board › LinkedIn", "Social Media › LinkedIn"])).toBe("Job Board › LinkedIn");
    expect(await pick(["Award Announcement", "LinkedIn - Company Post", "LinkedIn - Job Posting", "Other"])).toBe("LinkedIn - Job Posting");
  });
});

describe("Claude through OpenRouter", () => {
  it("asks for Haiku with a strict schema and reads the answers back", async () => {
    let sent: { model: string; provider: unknown; response_format: { type: string }; messages: Array<{ role: string }> } | null = null;
    const send = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return Response.json({
        choices: [{ message: { content: JSON.stringify({ answers: [{ ref: "a", value: "Yes", values: [] }] }) }, finish_reason: "stop" }],
        usage: { prompt_tokens: 1000, completion_tokens: 100 },
      });
    }) as unknown as typeof fetch;
    const result = await writeAnswers(openRouterWriter("key", send), "facts", [control("a", "select", "Over 18?", { options: ["Yes", "No"] })]);
    expect(result.answers.get("a")).toBe("Yes");
    expect(sent!.model).toBe("anthropic/claude-haiku-5.5");
    expect(sent!.provider).toEqual({ data_collection: "deny" });
    expect(sent!.response_format.type).toBe("json_schema");
    expect(sent!.messages.map((message) => message.role)).toEqual(["system", "user"]);
  });
});
