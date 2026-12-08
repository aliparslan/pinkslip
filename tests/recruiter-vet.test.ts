import { Database } from "bun:sqlite";
import { afterEach, describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { recheckListed, vetCompany } from "@worker/outreach/sourcing/auto";
import { isEmployer, livesAbroad, readProfileCheck, schoolIn, vetCandidate, type ProfileCheck, type VetCandidate, type VetCompany } from "@worker/outreach/sourcing/vet";
import { recordRecruiterSighting } from "@worker/email/sightings";
import { recordRecruiterReply } from "@worker/email/replies";
import type { SearchResult } from "@worker/outreach/sourcing/linkedin-search";
import { sqliteD1 } from "./sqlite-d1";

const zephyr: VetCompany = {
  name: "Zephyr",
  linkedinName: "Zephyr",
  template: "{first}.{last}",
  templateSource: "github",
  templateVotes: 0,
  templateTotal: 0,
  small: false,
  headcount: null,
  seenTemplates: [],
  listedNames: [],
};

const person = (fields: Partial<VetCandidate> = {}): VetCandidate => ({
  name: "Dana Whitfield",
  profile_url: "https://www.linkedin.com/in/dana-whitfield",
  headline: "University Recruiter at Zephyr",
  current_title: "University Recruiter",
  current_employer: "Zephyr",
  employer_evidence: "current employer",
  email_guess: "dana.whitfield@zephyr.example",
  ...fields,
});

const check = (fields: Partial<ProfileCheck> = {}): ProfileCheck => ({
  name: "Dana Whitfield",
  employer: "Zephyr",
  title: "University Recruiter",
  location: "Austin, Texas, United States",
  school: "State University",
  text: "",
  ...fields,
});

const reason = (vet: ReturnType<typeof vetCandidate>) => (vet.verdict === "held" ? vet.reason : vet.verdict);

describe("vetting a sourced recruiter", () => {
  it("lists an early-career recruiter once their own profile names the company", () => {
    expect(vetCandidate(person(), zephyr).verdict).toBe("check");
    expect(vetCandidate(person(), zephyr, check())).toEqual({
      verdict: "listed",
      labels: { works_there: "yes", hires: ["interns", "new_grads"], hires_for: ["everything"], job: "recruiter", agency: false },
    });
  });

  it("lists a technical recruiter for experienced engineers", () => {
    const vet = vetCandidate(person({ current_title: "Senior Technical Recruiter", headline: "Hiring software engineers" }), zephyr, check({ title: "Senior Technical Recruiter" }));
    expect(vet).toMatchObject({ verdict: "listed", labels: { hires: ["experienced"], hires_for: ["engineering"] } });
  });

  it("lists a guess that's only wrong at worst, since its first bounce takes it off", () => {
    const listed = (fields: Partial<VetCandidate>, company: Partial<VetCompany> = {}) =>
      vetCandidate(person(fields), { ...zephyr, ...company }, check({ title: fields.current_title ?? "University Recruiter" })).verdict;
    expect(listed({}, { templateSource: "pages", templateVotes: 3, templateTotal: 4 })).toBe("listed");
    expect(listed({ name: "Larry Whitfield", profile_url: "https://www.linkedin.com/in/larrywhitfield" })).toBe("listed");
    expect(listed({ name: "Dana Guerra-Whitfield", profile_url: "https://www.linkedin.com/in/dana-guerra-whitfield" })).toBe("listed");
    expect(listed({ profile_url: "https://www.linkedin.com/in/danaroe" })).toBe("listed");
    expect(listed({ current_title: "Recruiter", headline: "Recruiter @ Zephyr" })).toBe("listed");
    expect(listed({ current_title: "Recruiting Coordinator", headline: "" })).toBe("listed");
    expect(listed({ current_title: "Talent Analyst, Campus Recruiting", headline: "" })).toBe("listed");
  });

  it("holds a guess likely to reach someone else, which would never bounce, and off-target jobs, saying why", () => {
    expect(reason(vetCandidate(person(), { ...zephyr, templateSource: "pages", templateVotes: 2, templateTotal: 5 }))).toBe("format sites disagree on the format");
    expect(reason(vetCandidate(person(), { ...zephyr, templateSource: null }))).toBe("format unknown");
    expect(reason(vetCandidate(person(), { ...zephyr, templateSource: "pages", seenTemplates: ["{f}{last}"] }))).toBe("real mail shows {f}{last}, the guess uses {first}.{last}");
    expect(vetCandidate(person(), { ...zephyr, templateSource: "pages", seenTemplates: ["{first}.{last}"] }).verdict).toBe("check");
    const sarah = person({ name: "Sarah Okafor", profile_url: "https://www.linkedin.com/in/sarahokafor", email_guess: "sarah@zephyr.example" });
    expect(reason(vetCandidate(sarah, { ...zephyr, template: "{first}" }))).toBe("first-name addresses at a large company often belong to someone else");
    expect(reason(vetCandidate(person(), { ...zephyr, template: "{first}", headcount: 30_000 }))).toBe("first-name addresses at a large company often belong to someone else");
    expect(reason(vetCandidate(person(), { ...zephyr, template: "{first}", listedNames: ["Dana Reyes"] }))).toBe("first-name addresses at a large company often belong to someone else");
    expect(vetCandidate(person(), { ...zephyr, template: "{first}", headcount: 4_000 }).verdict).toBe("check");
    const sam = person({ name: "Sam Okafor", profile_url: "https://www.linkedin.com/in/samokafor", email_guess: "sam@zephyr.example" });
    expect(reason(vetCandidate(sam, { ...zephyr, template: "{first}", headcount: 4_000 }))).toBe("first-name addresses at a large company often belong to someone else");
    expect(reason(vetCandidate(person({ name: "Dana Lee", profile_url: "https://www.linkedin.com/in/danalee" }), { ...zephyr, template: "{f}{last}" })))
      .toBe("common last name at a large company: the address may be someone else's");
    const garcia = person({ name: "Sarah Garcia", profile_url: "https://www.linkedin.com/in/sarahgarcia", email_guess: "sarah.garcia@zephyr.example" });
    expect(reason(vetCandidate(garcia, { ...zephyr, headcount: 300_000 }))).toBe("common name at a very large company: the address may be someone else's");
    expect(vetCandidate(garcia, { ...zephyr, headcount: 2_000 }).verdict).toBe("check");
    const foster = person({ name: "Kyra Foster", profile_url: "https://www.linkedin.com/in/kyrafoster", email_guess: "kyra.foster@zephyr.example" });
    expect(vetCandidate(foster, { ...zephyr, headcount: 300_000 }).verdict).toBe("check");
    expect(reason(vetCandidate(person({ email_guess: "dwhitfield@zephyr.example" }), { ...zephyr, template: "{f}{last}", headcount: 1_500_000 })))
      .toBe("initial addresses at a company this size often belong to someone else");
    expect(reason(vetCandidate(person({ name: "Navneet Kaur", profile_url: "https://www.linkedin.com/in/navneetkaur" }), { ...zephyr, template: "{f}{last}", headcount: 4_000 })))
      .toBe("common last name at a large company: the address may be someone else's");
    expect(reason(vetCandidate(person(), { ...zephyr, listedNames: ["Dana Whitfield"] }))).toBe("already listed under another profile");
    expect(reason(vetCandidate(person({ current_title: "Software Engineer", headline: "Building things" }), zephyr))).toBe("not in recruiting or leading the team");
    expect(reason(vetCandidate(person({ current_title: "Regional Recruiter - University Talent Acquisition", headline: "" }), zephyr))).toBe("may hire for hardware, factories or stores");
    expect(reason(vetCandidate(person({ current_title: "Senior Technical Recruiter", headline: "Spacecraft & Satellite Systems" }), zephyr)))
      .toBe("may hire for hardware, factories or stores");
    expect(reason(vetCandidate(person({ current_title: "Campus Recruiter, Sales", headline: "" }), zephyr))).toBe("hires for business roles");
  });

  it("lists the team at a small company, first-name addresses included, and holds it at a large one", () => {
    const founder = person({ current_title: "Co-Founder & CEO", headline: "Co-Founder & CEO at Zephyr", email_guess: "dana@zephyr.example" });
    const small = { ...zephyr, template: "{first}", small: true };
    expect(vetCandidate(founder, small, check({ title: "Co-Founder & CEO" }))).toEqual({
      verdict: "listed",
      labels: { works_there: "yes", hires: ["interns", "new_grads", "experienced"], hires_for: ["everything"], job: "founder", agency: false },
    });
    expect(vetCandidate(person({ current_title: "Head of Engineering", headline: "" }), { ...zephyr, small: true }, check({ title: "Head of Engineering" })))
      .toMatchObject({ verdict: "listed", labels: { job: "engineering_lead", hires_for: ["engineering"] } });
    expect(reason(vetCandidate(person({ current_title: "Head of Engineering", headline: "" }), zephyr))).toBe("leads the team at a company with recruiters");
    expect(vetCandidate(person({ name: "Dana Lee", profile_url: "https://www.linkedin.com/in/danalee" }), { ...zephyr, template: "{f}{last}", small: true }).verdict).toBe("check");
    // Format sites rarely cover a startup; there a wrong format only bounces.
    expect(vetCandidate(founder, { ...small, templateSource: "pages", templateVotes: 1, templateTotal: 2 }, check({ title: "Co-Founder & CEO" })).verdict).toBe("listed");
  });

  it("holds only a place that reads as abroad, not one Google cut short", () => {
    for (const place of ["Los Angeles ...", "Greater Sacramento", "Columbus", "Austin, Texas, United States"]) expect(livesAbroad(place)).toBe(false);
    for (const place of ["Toronto, Ontario, Canada", "Bengaluru", "London Area, United Kingdom"]) expect(livesAbroad(place)).toBe(true);
    expect(vetCandidate(person({ current_title: "Cofounder & CEO at Zephyr - We're hiring!", headline: "" }), { ...zephyr, small: true }, check({ title: "Cofounder & CEO at Zephyr - We're hiring!" })))
      .toMatchObject({ verdict: "listed", labels: { job: "founder" } });
    expect(vetCandidate(person({ current_title: "Chief Technical Officer", headline: "" }), { ...zephyr, small: true }, check({ title: "Chief Technical Officer" })))
      .toMatchObject({ verdict: "listed", labels: { job: "engineering_lead" } });
  });

  it("holds a namesake's recruiter, which the company name alone lets through", () => {
    expect(reason(vetCandidate(person(), zephyr, check({ employer: "Zephyr Space" })))).toBe("works at Zephyr Space");
    expect(vetCandidate(person(), { ...zephyr, linkedinName: null }, check({ employer: "Zephyr Industries" })).verdict).toBe("listed");
    expect(isEmployer("Zephyr, Inc.", zephyr)).toBe(true);
    expect(reason(vetCandidate(person(), zephyr, check({ location: "London, England, United Kingdom" })))).toBe("based outside the US (London, England, United Kingdom)");
  });

  it("reads the employer, title and school from the profile's own search result", () => {
    const results: SearchResult[] = [
      { title: "50+ \"Dana Whitfield\" profiles", link: "https://www.linkedin.com/pub/dir/Dana/Whitfield" },
      {
        title: "Dana Whitfield - University Recruiter at Zephyr | LinkedIn",
        link: "https://www.linkedin.com/in/dana-whitfield",
        subtitle: "Austin, Texas, United States · University Recruiter · Zephyr",
        snippet: "Dana Whitfield. University Recruiter at Zephyr. Zephyr State University of Texas. Austin, Texas.",
      },
    ];
    expect(readProfileCheck(results, "https://www.linkedin.com/in/dana-whitfield")).toMatchObject({
      employer: "Zephyr", title: "University Recruiter", location: "Austin, Texas, United States", school: "State University of Texas",
    });
    expect(readProfileCheck(results, "https://www.linkedin.com/in/someone-else")).toBeNull();
    expect(schoolIn("Experience: Zephyr · Education: Bates College · Location: Seattle", "Zephyr")).toBe("Bates College");
  });
});

const migrationsDir = new URL("../migrations/", import.meta.url).pathname;
const databases: Database[] = [];
afterEach(() => { for (const db of databases.splice(0)) db.close(); });

function setup() {
  const { sqlite, db } = sqliteD1();
  databases.push(sqlite);
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(`${migrationsDir}${file}`, "utf8"));
  }
  sqlite.run(`INSERT INTO companies (id, name, ats_type, ats_slug, website, enabled)
    VALUES ('zephyr', 'Zephyr', 'greenhouse', 'zephyr-test', 'https://zephyr.example', 1)`);
  sqlite.run(`INSERT INTO recruiter_sourcing (company_id, site, mail_domain, mail_domain_source, pattern, pattern_source, linkedin_name, ran_at)
    VALUES ('zephyr', 'zephyr.example', 'zephyr.example', 'website', '{first}.{last}', 'github', 'Zephyr', '2026-12-07T00:00:00Z')`);
  sqlite.run("INSERT INTO users (id, name) VALUES ('u1', '')");
  return { sqlite, db };
}

function profileResult(slug: string, name: string, title: string, employer: string): SearchResult {
  return {
    title: `${name} - ${title} | LinkedIn`,
    link: `https://www.linkedin.com/in/${slug}`,
    subtitle: `Austin, Texas, United States · ${title} · ${employer}`,
    snippet: `Experience: ${employer} · Education: State University · Location: Austin`,
  };
}

describe("vetting a company's people", () => {
  it("lists who passes, holds the rest with the reason, and keeps the school", async () => {
    const { sqlite, db } = setup();
    const candidate = (id: string, name: string, slug: string, title: string) => sqlite.run(
      `INSERT INTO recruiter_candidates (id, company_id, profile_url, name, headline, current_title, current_employer, kind,
         employer_evidence, email_guess, found_at, seen_at)
       VALUES (?, 'zephyr', ?, ?, ?, ?, 'Zephyr', 'early_career', 'current employer', ?, '2026-12-07T00:00:00Z', '2026-12-07T00:00:00Z')`,
      [id, `https://www.linkedin.com/in/${slug}`, name, `${title} at Zephyr`, title, `${slug.replace("-", ".")}@zephyr.example`]);
    candidate("c1", "Dana Whitfield", "dana-whitfield", "University Recruiter");
    candidate("c2", "Robin Marsh", "robin-marsh", "Software Engineer");
    candidate("c3", "Avery Stone", "avery-stone", "Campus Recruiter");
    const searched: string[] = [];
    const search = async (query: string) => {
      searched.push(query);
      if (query.endsWith("dana-whitfield")) return [profileResult("dana-whitfield", "Dana Whitfield", "University Recruiter", "Zephyr")];
      return [profileResult("avery-stone", "Avery Stone", "Campus Recruiter", "Zephyr Robotics")];
    };

    expect(await vetCompany(db, "zephyr", search)).toEqual({ listed: 1, held: 2, checks: 2 });
    // Robin, an engineer at a company with recruiters, is held before any search is spent.
    expect(searched).toEqual(["linkedin.com/in/dana-whitfield", "linkedin.com/in/avery-stone"]);
    expect(sqlite.query("SELECT email, status FROM company_contacts").all()).toEqual([{ email: "dana.whitfield@zephyr.example", status: "listed" }]);
    expect(sqlite.query("SELECT id, vet_verdict, vet_reason, school, works_there FROM recruiter_candidates ORDER BY id").all()).toEqual([
      { id: "c1", vet_verdict: "listed", vet_reason: null, school: "State University", works_there: "yes" },
      { id: "c2", vet_verdict: "held", vet_reason: "not in recruiting or leading the team", school: null, works_there: null },
      { id: "c3", vet_verdict: "held", vet_reason: "works at Zephyr Robotics", school: "State University", works_there: null },
    ]);
    // Nobody is looked at twice until the company is searched again.
    expect(await vetCompany(db, "zephyr", search)).toEqual({ listed: 0, held: 0, checks: 0 });
  });

  it("takes a listed recruiter off once their profile names another employer", async () => {
    const { sqlite, db } = setup();
    sqlite.run(`INSERT INTO recruiter_candidates (id, company_id, profile_url, name, headline, current_title, kind, employer_evidence,
        email_guess, found_at, seen_at, works_there, job)
      VALUES ('c1', 'zephyr', 'https://www.linkedin.com/in/dana-whitfield', 'Dana Whitfield', 'University Recruiter', 'University Recruiter',
        'early_career', 'current employer', 'dana.whitfield@zephyr.example', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z', 'yes', 'recruiter')`);
    sqlite.run(`INSERT INTO company_contacts (id, company_id, email, name, title, source, status, created_at, candidate_id)
      VALUES ('k1', 'zephyr', 'dana.whitfield@zephyr.example', 'Dana Whitfield', 'University Recruiter', 'sourcing', 'listed', '2026-09-01T00:00:00Z', 'c1')`);
    const moved = async () => [profileResult("dana-whitfield", "Dana Whitfield", "University Recruiter", "Globex")];

    expect(await recheckListed(db, moved, 2)).toBe(1);
    expect(sqlite.query("SELECT status FROM company_contacts").get()).toEqual({ status: "hidden" });
    expect(sqlite.query("SELECT works_there, vet_reason FROM recruiter_candidates").get()).toEqual({ works_there: "no", vet_reason: "moved on: now at Globex" });
  });
});

describe("what forwarded mail proves", () => {
  const email = (sqlite: Database, id: string, name: string, address: string, stage = "interview") => sqlite.run(
    `INSERT INTO inbound_emails (id, user_id, message_hash, received_at, sender_name, sender_address, detected_stage, company_id, status, created_at)
     VALUES (?, 'u1', ?, '2026-12-07T00:00:00Z', ?, ?, ?, 'zephyr', 'applied', '2026-12-07T00:00:00Z')`,
    [id, id, name, address, stage]);

  it("keeps a recruiter writing from the company's own domain, with the format their address shows", async () => {
    const { sqlite, db } = setup();
    email(sqlite, "e1", "Jordan Pike", "jordan.pike@zephyr.example");
    email(sqlite, "e2", "Zephyr Careers", "careers@zephyr.example");
    email(sqlite, "e3", "Jordan Pike", "jordan.pike@gmail.com");
    email(sqlite, "e4", "Jordan Pike", "jordan.pike@zephyr.example", "offer");

    expect(await recordRecruiterSighting(db, "e1")).toBe(true);
    expect(await recordRecruiterSighting(db, "e2")).toBe(false);
    expect(await recordRecruiterSighting(db, "e3")).toBe(false);
    expect(await recordRecruiterSighting(db, "e4")).toBe(true);
    expect(sqlite.query("SELECT email, name, template, stage, times_seen FROM recruiter_sightings").all()).toEqual([
      { email: "jordan.pike@zephyr.example", name: "Jordan Pike", template: "{first}.{last}", stage: "offer", times_seen: 2 },
    ]);
  });

  it("marks a listed address as working when it writes to someone, a reply first", async () => {
    const { sqlite, db } = setup();
    sqlite.run(`INSERT INTO company_contacts (id, company_id, email, name, title, source, status, created_at) VALUES
      ('k1', 'zephyr', 'dana.whitfield@zephyr.example', 'Dana Whitfield', 'University Recruiter', 'sourcing', 'listed', '2026-12-01T00:00:00Z'),
      ('k2', 'zephyr', 'sam.reyes@zephyr.example', 'Sam Reyes', 'Technical Recruiter', 'sourcing', 'listed', '2026-12-01T00:00:00Z')`);
    sqlite.run(`INSERT INTO outreach_threads (id, user_id, company_id, contact_id, status, created_at, updated_at)
      VALUES ('t1', 'u1', 'zephyr', 'k1', 'active', '2026-12-02T00:00:00Z', '2026-12-02T00:00:00Z')`);
    email(sqlite, "e1", "Sam Reyes", "sam.reyes@zephyr.example");

    await recordRecruiterReply(db, "u1", "Dana.Whitfield@zephyr.example", new Date("2026-12-07T01:00:00Z"));
    await recordRecruiterSighting(db, "e1", new Date("2026-12-07T02:00:00Z"));
    await recordRecruiterSighting(db, "e1", new Date("2026-12-08T02:00:00Z"));
    expect(sqlite.query("SELECT id, confirmed_by, confirmed_at FROM company_contacts ORDER BY id").all()).toEqual([
      { id: "k1", confirmed_by: "reply", confirmed_at: "2026-12-07T01:00:00.000Z" },
      { id: "k2", confirmed_by: "mail", confirmed_at: "2026-12-07T02:00:00.000Z" },
    ]);
  });
});

describe("writing to a startup's team", () => {
  it("rests a founder after two Pinkslip users wrote this week, where a recruiter takes three", async () => {
    const { sqlite, db } = setup();
    for (const id of ["u2", "u3", "u4"]) sqlite.run("INSERT INTO users (id, name) VALUES (?, '')", [id]);
    sqlite.run(`INSERT INTO recruiter_candidates (id, company_id, profile_url, name, headline, current_title, kind, employer_evidence,
        email_guess, found_at, seen_at, works_there, job, hires, hires_for)
      VALUES ('f1', 'zephyr', 'https://www.linkedin.com/in/dana-whitfield', 'Dana Whitfield', 'Co-Founder & CEO', 'Co-Founder & CEO', 'other',
        'current employer', 'dana@zephyr.example', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', 'yes', 'founder', '["new_grads"]', '["everything"]'),
             ('r1', 'zephyr', 'https://www.linkedin.com/in/sam-reyes', 'Sam Reyes', 'Technical Recruiter', 'Technical Recruiter', 'technical',
        'current employer', 'sam@zephyr.example', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', 'yes', 'recruiter', '["new_grads"]', '["engineering"]')`);
    sqlite.run(`INSERT INTO company_contacts (id, company_id, email, name, title, source, status, created_at, candidate_id) VALUES
      ('kf', 'zephyr', 'dana@zephyr.example', 'Dana Whitfield', 'Co-Founder & CEO', 'sourcing', 'listed', '2026-12-01T00:00:00Z', 'f1'),
      ('kr', 'zephyr', 'sam@zephyr.example', 'Sam Reyes', 'Technical Recruiter', 'sourcing', 'listed', '2026-12-01T00:00:00Z', 'r1')`);
    for (const [index, user] of ["u2", "u3"].entries()) {
      for (const contact of ["kf", "kr"]) {
        sqlite.run(`INSERT INTO outreach_threads (id, user_id, company_id, contact_id, status, created_at, updated_at)
          VALUES (?, ?, 'zephyr', ?, 'active', '2026-12-06T00:00:00Z', '2026-12-06T00:00:00Z')`, [`t${index}${contact}`, user, contact]);
      }
    }
    const { companyContacts } = await import("@worker/outreach/contacts");
    const contacts = await companyContacts({ DB: db } as never, "zephyr", "u4", new Date("2026-12-07T00:00:00Z"));
    expect(contacts.available.map((contact) => contact.id)).toEqual(["kr"]);
    expect(contacts.resting).toBe(1);
  });
});

describe("telling a startup from a large company", () => {
  it("takes the middle headcount the snippets give, ranges at their midpoint", async () => {
    const { readHeadcount } = await import("@worker/outreach/sourcing/linkedin-search");
    const result = (snippet: string): SearchResult => ({ title: "Company size", link: "https://example.com", snippet });
    expect(readHeadcount([result("51-200 employees"), result("Has 127 employees."), result("7 employees"), result("216 employees")])).toBe(126);
    expect(readHeadcount([result("22,798 employees"), result("10,001+ employees"), result("18,500 employees"), result("960 employees")])).toBe(10001);
    expect(readHeadcount([result("A great place to work.")])).toBeNull();
  });

  it("lists a founder only where the headcount is known and small and search found no more than one recruiter", async () => {
    const { sqlite, db } = setup();
    sqlite.run(`INSERT INTO recruiter_candidates (id, company_id, profile_url, name, headline, current_title, current_employer, kind,
        employer_evidence, email_guess, found_at, seen_at)
      VALUES ('f1', 'zephyr', 'https://www.linkedin.com/in/dana-whitfield', 'Dana Whitfield', 'Co-Founder & CEO at Zephyr', 'Co-Founder & CEO',
        'Zephyr', 'other', 'current employer', 'dana.whitfield@zephyr.example', '2026-12-07T00:00:00Z', '2026-12-07T00:00:00Z')`);
    const search = async () => [profileResult("dana-whitfield", "Dana Whitfield", "Co-Founder & CEO", "Zephyr")];
    // The dates are given: a candidate is vetted again only when sourcing ran
    // after the last vet, and the real clock passed this ran_at on 2026-12-08.
    expect(await vetCompany(db, "zephyr", search, new Date("2026-12-07T12:00:00Z"))).toEqual({ listed: 0, held: 1, checks: 0 });
    sqlite.run("UPDATE recruiter_sourcing SET headcount = 40, ran_at = '2026-12-08T00:00:00Z'");
    expect(await vetCompany(db, "zephyr", search, new Date("2026-12-08T12:00:00Z"))).toEqual({ listed: 1, held: 0, checks: 1 });
    expect(sqlite.query("SELECT job FROM recruiter_candidates WHERE id = 'f1'").get()).toEqual({ job: "founder" });
  });
});
