import { describe, expect, it } from "bun:test";
import { createEmptyResumeProfile, type ResumeProfile } from "../shared/resume-profile";
import type { FormControl } from "../shared/application-form";
import { answerKey, knownAnswer, nationalNumber, placeOption, rangeOption, workStatusOption } from "../worker/apply/answers";
import { planApplication } from "../worker/apply/plan";
import { linkedinUrl, workdayEntriesWanted, workdayEntryAnswer, workdaySkills } from "../worker/apply/workday-entries";
import type { Env } from "../worker/types";
import { sqliteD1 } from "./sqlite-d1";

// The questions a tester's sends stopped on (2026-10-29/30), with the
// choices exactly as the forms gave them.
const GRADUATION = ["Earlier than Fall 2026", "Spring 2027", "Summer 2027", "Fall 2027 or later"];
const GPA = ["2.4 or below", "2.5 - 2.7 (out of 4.0)", "2.8 - 3.0 (out of 4.0)", "3.1 - 3.3 (out of 4.0)", "3.4 - 3.5 (out of 4.0)",
  "3.6 or above (out of 4.0)", "80% or above (Canadian Institutions)", "70-79% (Canadian Institutions)"];
const AUTHORISED = [
  "I am authorised to work in the country which this role is located (citizen, permanent resident etc)",
  "My current work authorisation requires sponsorship or renewal now or in the future.",
  "My authorisation to work in this country is unknown",
];
const REGIONS = ["Australia", "Brazil", "England", "India", "Ireland", "EMEA - Other", "APAC - Other",
  "US - California (San Francisco Metro)", "US - California (San Francisco Non-Metro)", "US - Colorado",
  "US - Illinois (Chicago Metro)", "US - Illinois (Chicago Non-Metro)", "US - New York", "US - Texas", "US - Other"];
const PHONE_COUNTRIES = ["United States +1", "Afghanistan +93", "Åland Islands +358", "Albania +355", "American Samoa +1"];

describe("a date or GPA asked as ranges", () => {
  it("puts a graduation date in the one range that holds it", () => {
    expect(rangeOption(GRADUATION, "graduation", "May 2025")).toBe("Earlier than Fall 2026");
    expect(rangeOption(GRADUATION, "graduation", "May 2027")).toBe("Spring 2027");
    expect(rangeOption(GRADUATION, "graduation", "Expected December 2027")).toBe("Fall 2027 or later");
    expect(rangeOption(["Before 2024", "2024", "2025", "2026 or later"], "graduation", "May 2025")).toBe("2025");
    expect(rangeOption(["Dec 2025 - May 2026", "Jun 2026 - Dec 2026"], "graduation", "May 2026")).toBe("Dec 2025 - May 2026");
  });

  it("leaves a date that fits no range, or several, to the person", () => {
    expect(rangeOption(GRADUATION, "graduation", "2027")).toBeNull();
    expect(rangeOption(["2024", "2025"], "graduation", "Present")).toBeNull();
  });

  it("puts a GPA in its range on a 4.0 scale only", () => {
    expect(rangeOption(GPA, "gpa", "3.7")).toBe("3.6 or above (out of 4.0)");
    expect(rangeOption(GPA, "gpa", "3.42/4.0")).toBe("3.4 - 3.5 (out of 4.0)");
    expect(rangeOption(GPA, "gpa", "2.1")).toBe("2.4 or below");
    expect(rangeOption(GPA, "gpa", "3.35")).toBeNull();
    expect(rangeOption(GPA, "gpa", "8.5/10")).toBeNull();
  });
});

describe("where the applicant lives, as a choice", () => {
  it("picks the state, and the metro for a city named in it", () => {
    expect(placeOption(REGIONS, "Dallas, TX", "United States")).toBe("US - Texas");
    expect(placeOption(REGIONS, "Chicago, IL", "United States")).toBe("US - Illinois (Chicago Metro)");
    expect(placeOption(REGIONS, "Boise, ID", "United States")).toBe("US - Other");
  });

  it("finds the country however it's written", () => {
    expect(placeOption(PHONE_COUNTRIES, "Dallas, TX", "United States")).toBe("United States +1");
    expect(placeOption(["Canada", "USA", "Mexico"], "Austin, Texas", "United States")).toBe("USA");
    expect(placeOption(["Canada", "Mexico"], "Austin, Texas", "United States")).toBeNull();
    expect(placeOption(REGIONS, "Illinois", "United States")).toBeNull();
  });
});

describe("work authorization said in sentences", () => {
  it("picks the plain statement of authorization for a US role", () => {
    const label = "Are you authorised to work in the country in which this role is located? (Fin sponsors immigration for some roles so we encourage you to still apply if you require sponsorship)";
    expect(workStatusOption(label, AUTHORISED, true, true)).toBe(AUTHORISED[0]);
    expect(workStatusOption("Will you require visa sponsorship?", [
      "Yes, I will require sponsorship now or in the future",
      "No, I will not require sponsorship",
    ], true, true)).toBe("No, I will not require sponsorship");
  });

  it("picks authorized for any employer over a status limited to one employer", () => {
    // A Greenhouse send stopped on these three times (2026-12-01).
    const options = [
      "I am authorized to work in the United States for any employer",
      "I am authorized to work in the United States for my present employer only",
      "I require sponsorship to work in the United States",
      "I am not authorized to work in the United States",
      "My status to work in the United States is unknown",
    ];
    expect(workStatusOption("Are you legally authorized to work in the United States?", options, true, true)).toBe(options[0]);
  });

  it("answers nothing for a role abroad, an unknown status, plain yes/no, or a choice that claims a status", () => {
    expect(workStatusOption("Are you authorised to work in this country?", AUTHORISED, true, false)).toBeNull();
    expect(workStatusOption("Are you authorised to work in this country?", AUTHORISED, false, true)).toBeNull();
    expect(workStatusOption("Are you authorized to work in the US?", ["Yes", "No"], true, true)).toBeNull();
    expect(workStatusOption("What is your work authorization status?", [
      "I am a U.S. citizen", "I am a permanent resident", "I am authorized to work on a visa",
    ], true, true)).toBeNull();
  });
});

const empty = createEmptyResumeProfile();
/** A made-up new grad whose resume, like the tester's, has no city. */
const graduate: ResumeProfile = {
  ...empty,
  contact: { ...empty.contact, name: "Jordan Lee", email: "jordan@example.com", phone: "5550102030" },
  education: [{
    id: "e", institution: "Example State University", credentials: [{ id: "c", degreeType: "bachelor", fieldsOfStudy: ["Computer Science"] }],
    minors: [], location: "Springfield, IL", startDate: "", endDate: "May 2025",
  }],
  experience: [{ id: "x", company: "Northwind Bank", title: "Software Engineer", location: "Dallas, TX", startDate: "Aug 2025", endDate: "Present", bullets: [] }],
};

async function planDb() {
  const { sqlite, db } = sqliteD1();
  sqlite.run(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'user')`);
  sqlite.run(`CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL)`);
  sqlite.run(`CREATE TABLE jobs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, title TEXT NOT NULL, location TEXT NOT NULL DEFAULT '')`);
  sqlite.run(`CREATE TABLE user_profiles (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT, updated_at TEXT)`);
  sqlite.run(`CREATE TABLE user_search_profiles (user_id TEXT PRIMARY KEY, profile_json TEXT NOT NULL, onboarding_completed_at TEXT)`);
  sqlite.run(`CREATE TABLE classification_daily_budget (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, reported_cost_usd REAL NOT NULL DEFAULT 0)`);
  sqlite.run(await Bun.file(new URL("../migrations/0085_application_prep.sql", import.meta.url)).text());
  sqlite.run(`INSERT INTO users (id, name) VALUES ('user-1', 'Jordan')`);
  sqlite.run(`INSERT INTO companies VALUES ('acme', 'Acme')`);
  sqlite.run(`INSERT INTO jobs VALUES ('job-1', 'acme', 'Software Engineer', 'Chicago, Illinois')`);
  sqlite.run(`INSERT INTO user_profiles (user_id, data) VALUES ('user-1', '${JSON.stringify(graduate).replace(/'/g, "''")}')`);
  sqlite.run(`INSERT INTO user_search_profiles VALUES ('user-1', '{"work_authorization":"authorized"}', '2026-10-01')`);
  sqlite.run(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES
    ('user-1', 'location', 'If located in the US, in what city and state do you reside?', '"Dallas, TX"', '2026-10-29T18:08:00Z'),
    ('user-1', 'gpa', 'What is your GPA?', '"3.7"', '2026-10-29T18:10:00Z')`);
  return { env: { DB: db } as Env };
}

const control = (ref: string, kind: FormControl["kind"], label: string, options: string[] = []): FormControl => ({
  ref, kind, label, required: true, options, searchable: false, value: null,
});

describe("facts in other words (sends stopped on these, 2026-11 to 2026-12)", () => {
  it("fill from the saved salary and start date, and the resume's name", async () => {
    const { env } = await planDb();
    const db = env.DB as unknown as { prepare(sql: string): { bind(...values: unknown[]): { run(): Promise<unknown> } } };
    await db.prepare(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES
      ('user-1', 'salary', 'Salary expectation', '"160000 a year"', '2026-11-07T00:00:00Z'),
      ('user-1', 'start_date', 'Earliest start', '"2027-06-01"', '2026-11-09T00:00:00Z')`).bind().run();
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: [
      control("s1", "text", "Desired Total Compensation?"),
      control("s2", "text", "How soon are you able to start a new role?"),
      control("n1", "text", "Legal Surname"),
      control("n2", "text", "Preferred Full Name"),
      control("c1", "text", "Home Address City"),
    ] }, undefined);
    const value = (ref: string) => plan.steps.find((step) => step.ref === ref)?.value;
    expect(value("s1")).toBe("160000 a year");
    expect(value("s2")).toBeTruthy();
    expect(value("n1")).toBe("Lee");
    expect(value("n2")).toBe("Jordan Lee");
    expect(value("c1")).toBe("Dallas");
    expect(plan.needs).toEqual([]);
  });
});

describe("a send that used to stop on these", () => {
  it("fills them from the resume, the person's earlier answers and their work authorization", async () => {
    const { env } = await planDb();
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: [
      control("p1", "combobox", "What is your graduation date?", GRADUATION),
      control("p2", "combobox", "What is your GPA", GPA),
      control("p3", "combobox", "Are you authorised to work in the country in which this role is located? (Fin sponsors immigration for some roles so we encourage you to still apply if you require sponsorship)", AUTHORISED),
      control("p4", "combobox", "Current Location", REGIONS),
      control("p5", "combobox", "Country", PHONE_COUNTRIES),
      control("p6", "combobox", "Are you willing to relocate?", ["Yes", "No"]),
    ] }, undefined);

    const value = (ref: string) => plan.steps.find((step) => step.ref === ref)?.value;
    expect(value("p1")).toBe("Earlier than Fall 2026");
    expect(value("p2")).toBe("3.6 or above (out of 4.0)");
    expect(value("p3")).toBe(AUTHORISED[0]);
    expect(value("p4")).toBe("US - Texas");
    expect(value("p5")).toBe("United States +1");
    expect(plan.needs.map((need) => need.ref)).toEqual(["p6"]);
  });
});

describe("Workday's My Information page (owner's run, 2026-12-07)", () => {
  it("keys the phone boxes apart", () => {
    expect(answerKey("q", "Phone Number", "phone")).toBe("phone");
    expect(answerKey("q", "Phone Extension", "text")).toStartWith("q:");
    expect(answerKey("q", "Phone Device Type", "select")).toStartWith("q:");
    expect(answerKey("q", "Country Phone Code", "text")).toStartWith("q:");
  });

  it("gives the national number beside a country code box", () => {
    expect(nationalNumber("+15715268996")).toBe("5715268996");
    expect(nationalNumber("+1 (571) 526-8996")).toBe("5715268996");
    expect(nationalNumber("1-571-526-8996")).toBe("5715268996");
    expect(nationalNumber("(571) 526-8996")).toBe("(571) 526-8996");
    expect(nationalNumber("13812345678")).toBe("13812345678");
    expect(nationalNumber("+44 20 7946 0958")).toBe("+44 20 7946 0958");
  });

  it("reads the city and state from shorthand", () => {
    const living = (location: string) => {
      const profile = createEmptyResumeProfile();
      profile.contact.location = location;
      return profile;
    };
    expect(knownAnswer(living("NYC"), new Map(), "city")).toBe("New York");
    expect(knownAnswer(living("NYC"), new Map(), "state")).toBe("New York");
    expect(knownAnswer(living("Dallas, TX"), new Map(), "city")).toBe("Dallas");
    expect(knownAnswer(living("Texas"), new Map(), "city")).toBe("");
    expect(knownAnswer(living(""), new Map([["location", "NYC"]]), "city")).toBe("New York");
  });

  it("fills City and State from the resume, ahead of older saved answers", async () => {
    const { env } = await planDb();
    const db = env.DB as unknown as { prepare(sql: string): { bind(...values: unknown[]): { run(): Promise<unknown> } } };
    await db.prepare(`INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES
      ('user-1', 'q:state', 'State', '"CA"', '2026-11-09T00:00:00Z'),
      ('user-1', 'phone', 'Phone', '"+15715550100"', '2026-11-09T00:00:00Z')`).bind().run();
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: [
      control("city", "text", "City"),
      control("state", "select", "State", ["California", "New York", "Texas"]),
      control("code", "combobox", "Country Phone Code"),
      control("phone", "tel", "Phone Number"),
      control("type", "select", "Phone Device Type", ["Home", "Mobile", "Work"]),
    ] }, undefined);
    const value = (ref: string) => plan.steps.find((step) => step.ref === ref)?.value;
    expect(value("city")).toBe("Dallas");
    expect(value("state")).toBe("Texas");
    expect(value("phone")).toBe("5715550100");
    expect(value("type")).toBe("Mobile");
  });
});

describe("Workday's job and school panels (Adobe, 2026-12-07)", () => {
  const entry = (label: string, kind: FormControl["kind"] = "text", options: string[] = []) => control("e", kind, label, options);
  const person = (() => {
    const profile = createEmptyResumeProfile();
    profile.experience = [{ id: "x", company: "Northwind", title: "Software Engineer", location: "Dallas, TX", startDate: "July 2026", endDate: "Present", bullets: ["Built a thing", "Ran it"] }];
    profile.education = [{ id: "e", institution: "Example University", minors: [], location: "", startDate: "", endDate: "May 2025", gpa: "3.9",
      credentials: [{ id: "b", degreeType: "bachelor", fieldsOfStudy: ["Math"] }, { id: "m", degreeType: "master", fieldsOfStudy: ["Computer Science"] }] }];
    return profile;
  })();

  it("fills each field from the matching job", () => {
    expect(workdayEntryAnswer(entry("Work experience 1: Job Title"), person)).toBe("Software Engineer");
    expect(workdayEntryAnswer(entry("Work experience 1: Location"), person)).toBe("Dallas, TX");
    expect(workdayEntryAnswer(entry("Work experience 1: Role Description", "textarea"), person)).toBe("Built a thing\nRan it");
    expect(workdayEntryAnswer(entry("Work experience 1: start date month", "date"), person)).toBe("07");
    expect(workdayEntryAnswer(entry("Work experience 1: start date year", "date"), person)).toBe("2026");
    expect(workdayEntryAnswer(entry("Work experience 1: I currently work here", "checkbox"), person)).toBe("checked");
    expect(workdayEntryAnswer(entry("Work experience 1: end date month", "date"), person)).toBeNull();
    expect(workdayEntryAnswer(entry("Work experience 2: Job Title"), person)).toBe("");
    expect(workdayEntryAnswer(entry("Job Title"), person)).toBeUndefined();
  });

  it("fills the school with its highest degree", () => {
    expect(workdayEntryAnswer(entry("Education 1: Degree", "select", ["GED", "Bachelors", "Masters", "Doctorate"]), person)).toBe("Masters");
    expect(workdayEntryAnswer(entry("Education 1: Field of Study", "combobox"), person)).toBe("Computer Science");
    expect(workdayEntryAnswer(entry("Education 1: last year attended", "date"), person)).toBe("2025");
    expect(workdayEntryAnswer(entry("Education 1: first year attended", "date"), person)).toBe("");
  });

  it("gives each degree its own entry, the higher first", () => {
    const degree = (label: string) => entry(label, "select", ["Bachelors", "Masters"]);
    expect(workdayEntryAnswer(degree("Education 1: Degree"), person)).toBe("Masters");
    expect(workdayEntryAnswer(degree("Education 2: Degree"), person)).toBe("Bachelors");
    expect(workdayEntryAnswer(entry("Education 2: Field of Study", "combobox"), person)).toBe("Math");
  });

  it("picks the plain degree of its level, never a dual or narrower one (Blue Origin, 2026-12-07)", () => {
    const blueOrigin = ["Dual MBA/MS Degree", "National Council of Examiners for Engineering and Surveying (NCEES)", "Technical License",
      "Graduate level coursework (12 credits or more) or graduate level certificate", "Doctorate", "Project Management Professional (PMP)",
      "Vocational Diploma/Certificate", "GED", "High School/Equiv", "Associate of Applied Science (AAS)", "Associate of Science (AS)",
      "Associate of Science (Archive)", "Associate of Arts (AA)", "Bachelor of Engineering Technology (BTech)", "Bachelor's Degree (BA/BS)",
      "Bachelor of Applied Science (BAS)", "Bachelor of Science (BS)", "Bachelor of Arts (BA)", "Master of Engineering (MEng)",
      "Master of Arts (MA)", "Master of Science (MS)", "Master of Business Administration (MBA)", "Juris Doctor (JD)",
      "Doctor of Philosophy (PhD)", "Other", "JourneyWorker Electrician (DOL registered program)"];
    expect(workdayEntryAnswer(entry("Education 1: Degree", "select", blueOrigin), person)).toBe("Master of Science (MS)");
    expect(workdayEntryAnswer(entry("Education 2: Degree", "select", blueOrigin), person)).toBe("Bachelor's Degree (BA/BS)");
    // No plain bachelor's on the list: Science for a science field.
    const noPlain = blueOrigin.filter((option) => option !== "Bachelor's Degree (BA/BS)");
    expect(workdayEntryAnswer(entry("Education 2: Degree", "select", noPlain), person)).toBe("Bachelor of Science (BS)");
  });

  it("asks for an entry per job and degree the page doesn't show yet", () => {
    const shown = [entry("Work experience 1: Job Title"), entry("Education 1: Degree", "select")];
    const twoJobs = { ...person, experience: [...person.experience, { ...person.experience[0]!, id: "y", endDate: "June 2026" }] };
    expect(workdayEntriesWanted(shown, twoJobs)).toEqual([
      { section: "Work Experience", count: 2 },
      { section: "Education", count: 2 },
    ]);
    expect(workdayEntriesWanted([entry("First Name")], twoJobs)).toEqual([]);
  });

  it("starts sections the page shows empty, and the websites (CrowdStrike, 2026-12-07)", () => {
    const linked = { ...person, contact: { ...person.contact, website: "alip.dev", linkedin: "linkedin.com/in/someone" } };
    const page = [control("r", "file", "Resume/CV"), entry("Work experience 1: Job Title")];
    expect(workdayEntriesWanted(page, linked)).toEqual([
      { section: "Education", count: 2 },
      { section: "Websites", count: 2 },
    ]);
    expect(workdayEntryAnswer(entry("Websites 1: URL"), linked)).toBe("https://alip.dev");
    expect(workdayEntryAnswer(entry("Websites 2: URL"), linked)).toBe("https://www.linkedin.com/in/someone");
    expect(workdayEntryAnswer(entry("Websites 3: URL"), linked)).toBe("");
  });

  it("gives Workday's Skills search the resume's skills, once each and at most twelve", () => {
    const skills = { ...control("s", "combobox", "Type to Add Skills"), searchable: true };
    const skilled = { ...person, skills: [
      { category: "Languages", items: "Python, TypeScript; C++" },
      { category: "Tools", items: "React • python | Docker, Git, AWS, SQL, Figma, Linux, Go, Rust, Swift" },
    ] };
    expect(workdaySkills(skills, skilled)).toEqual(["Python", "TypeScript", "C++", "React", "Docker", "Git", "AWS", "SQL", "Figma", "Linux", "Go", "Rust"]);
    expect(workdaySkills(skills, person)).toEqual([]);
    // A list of choices or another question isn't the search.
    expect(workdaySkills(control("s", "combobox", "Type to Add Skills"), skilled)).toBeUndefined();
    expect(workdaySkills({ ...control("s", "combobox", "Which skills apply?"), searchable: true }, skilled)).toBeUndefined();
  });

  it("writes LinkedIn as Workday accepts it", () => {
    expect(linkedinUrl("https://linkedin.com/in/someone")).toBe("https://www.linkedin.com/in/someone");
    expect(linkedinUrl("linkedin.com/in/someone/")).toBe("https://www.linkedin.com/in/someone");
    expect(linkedinUrl("https://alip.dev")).toBe("https://alip.dev");
  });

  it("reads a long question by its opening (CrowdStrike, 2026-12-07)", () => {
    const conflict = "Conflict of Interest If hired, do you expect that you will engage in any outside employment, consulting, freelance or advisory work, board service, trade or industry group, teaching role, personally owned business, financial interest, or other outside professional or business activity that could reasonably conflict with CrowdStrike's business or interfere with the responsibilities of the position for which you are applying (excluding non-competing personal hobbies, passive investments, or uncompensated volunteer work) at any point after your start date?";
    expect(answerKey("q", conflict, "select")).toStartWith("q:");
    expect(answerKey("q", "What is your earliest start date?", "text")).toBe("start_date");
  });

  it("knows legal age is the over-18 question", () => {
    expect(answerKey("q", "Are you of legal age to work in the country in which this position will be based?", "select")).toBe("over_18");
  });
});

describe("Blue Origin's questions (2026-12-08)", () => {
  const CITIZENSHIP = ["U.S. Citizen or National", "U.S. Lawful Permanent Resident (Green Card Holder) as defined by 8 U.S.C. 1101(a)(20)",
    "Admitted Refugee under 8 U.S.C. 1157", "Granted Asylum under 8 U.S.C. 1158", "None of the Above"];
  const VETERAN = ["I identify as one or more of the classifications of protected Veterans listed above",
    "I identify as a Veteran, just not a protected Veteran", "I am not a Veteran"];
  const answered = async (saved: Record<string, unknown>, controls: FormControl[]) => {
    const { env } = await planDb();
    const db = env.DB as unknown as { prepare(sql: string): { bind(...values: unknown[]): { run(): Promise<unknown> } } };
    for (const [key, value] of Object.entries(saved)) {
      await db.prepare("INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at) VALUES ('user-1', ?, ?, ?, '2026-12-01')")
        .bind(key, key, JSON.stringify(value)).run();
    }
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls, guessRequired: true }, undefined);
    return Object.fromEntries(controls.map((one) => [one.ref, plan.steps.find((step) => step.ref === one.ref)?.value ?? null]));
  };

  it("answers Citizenship Status from the saved citizenship, and only from it", async () => {
    const status = control("c", "select", "Citizenship Status", CITIZENSHIP);
    expect(await answered({ citizenship: "us_citizen" }, [status])).toEqual({ c: "U.S. Citizen or National" });
    expect(await answered({ citizenship: "permanent_resident" }, [status])).toEqual({ c: CITIZENSHIP[1] });
    expect(await answered({ citizenship: "visa" }, [status])).toEqual({ c: null });
    expect(await answered({}, [status])).toEqual({ c: null });
  });

  it("takes a plain \"no\" for veteran as \"I am not a Veteran\"", async () => {
    const veteran = { ...control("v", "select", "Please select the veteran status which most accurately describes your status.", VETERAN), required: false };
    expect(await answered({ veteran: "no" }, [veteran])).toEqual({ v: "I am not a Veteran" });
    expect(await answered({ veteran: "yes" }, [veteran])).toEqual({ v: null });
  });
});

describe("Workday's voluntary page (Adobe, 2026-12-07)", () => {
  it("declines with \"Not declared\"", async () => {
    const { env } = await planDb();
    const plan = await planApplication(env, "user-1", { jobId: "job-1", controls: [
      control("g", "select", "Please select your gender.", ["Female", "Male", "Not declared"]),
    ] }, undefined);
    expect(plan.steps.find((step) => step.ref === "g")?.value).toBe("Not declared");
  });
});
