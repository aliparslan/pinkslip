import { Database } from "bun:sqlite";
import { afterEach, describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { recheckListed, vetCompany } from "@worker/outreach/sourcing/auto";
import { isEmployer, readProfileCheck, schoolIn, vetCandidate, type ProfileCheck, type VetCandidate, type VetCompany } from "@worker/outreach/sourcing/vet";
import { recordRecruiterSighting } from "@worker/email/sightings";
import { recordRecruiterReply } from "@worker/email/replies";
import type { SearchResult } from "@worker/outreach/sourcing/linkedin-search";
import { sqliteD1 } from "./sqlite-d1";

const zephyr: VetCompany = {
  name: "Zephyr",
  linkedinName: "Zephyr",
  template: "{first}.{last}",
  templateSource: "github",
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

  it("holds anyone whose address or job can't be read with confidence, saying why", () => {
    expect(reason(vetCandidate(person(), { ...zephyr, templateSource: "pages" }))).toBe("format only from format sites");
    expect(reason(vetCandidate(person(), { ...zephyr, templateSource: "pages", seenTemplates: ["{f}{last}"] }))).toBe("real mail shows {f}{last}, the guess uses {first}.{last}");
    expect(vetCandidate(person(), { ...zephyr, templateSource: "pages", seenTemplates: ["{first}.{last}"] }).verdict).toBe("check");
    expect(reason(vetCandidate(person(), { ...zephyr, template: "{first}" }))).toBe("first-name addresses often belong to someone else");
    expect(reason(vetCandidate(person({ name: "Larry Whitfield", profile_url: "https://www.linkedin.com/in/larrywhitfield" }), zephyr)))
      .toBe("goes by a short name; the address may use the full one");
    expect(reason(vetCandidate(person({ name: "Dana Lee", profile_url: "https://www.linkedin.com/in/danalee" }), { ...zephyr, template: "{f}{last}" })))
      .toBe("common last name: the address may be someone else's");
    expect(reason(vetCandidate(person({ name: "Dana Whitfield (Roe)" }), zephyr))).toBe("last name has more than one spelling");
    expect(reason(vetCandidate(person({ name: "Dana Guerra-Whitfield", profile_url: "https://www.linkedin.com/in/dana-guerra-whitfield" }), zephyr)))
      .toBe("last name has more than one spelling");
    expect(reason(vetCandidate(person({ profile_url: "https://www.linkedin.com/in/danaroe" }), zephyr))).toBe("profile link shows another name, maybe a name change");
    expect(reason(vetCandidate(person(), { ...zephyr, listedNames: ["Dana Whitfield"] }))).toBe("already listed under another profile");
    expect(reason(vetCandidate(person({ current_title: "Recruiting Coordinator", headline: "" }), zephyr))).toBe("coordinators aren't listed");
    expect(reason(vetCandidate(person({ current_title: "Recruiter", headline: "Recruiter @ Zephyr" }), zephyr))).toBe("title doesn't say what they hire for");
    expect(reason(vetCandidate(person({ current_title: "Talent Analyst, Campus Recruiting", headline: "" }), zephyr))).toBe("recruiting operations or regional hiring");
    expect(reason(vetCandidate(person({ current_title: "Regional Recruiter - University Talent Acquisition", headline: "" }), zephyr))).toBe("recruiting operations or regional hiring");
    expect(reason(vetCandidate(person(), zephyr, check({ name: "Dana Whitfield (Roe)" })))).toBe("profile shows another last name, maybe a name change");
    expect(reason(vetCandidate(person({ current_title: "Senior Technical Recruiter", headline: "Spacecraft & Satellite Systems" }), zephyr)))
      .toBe("may hire for hardware or manufacturing");
    expect(reason(vetCandidate(person({ current_title: "Campus Recruiter, Sales", headline: "" }), zephyr))).toBe("hires for business roles");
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
    candidate("c2", "Robin Marsh", "robin-marsh", "Recruiter");
    candidate("c3", "Avery Stone", "avery-stone", "Campus Recruiter");
    const searched: string[] = [];
    const search = async (query: string) => {
      searched.push(query);
      if (query.endsWith("dana-whitfield")) return [profileResult("dana-whitfield", "Dana Whitfield", "University Recruiter", "Zephyr")];
      return [profileResult("avery-stone", "Avery Stone", "Campus Recruiter", "Zephyr Robotics")];
    };

    expect(await vetCompany(db, "zephyr", search)).toEqual({ listed: 1, held: 2, checks: 2 });
    // Robin's plain title is held before any search is spent.
    expect(searched).toEqual(["linkedin.com/in/dana-whitfield", "linkedin.com/in/avery-stone"]);
    expect(sqlite.query("SELECT email, status FROM company_contacts").all()).toEqual([{ email: "dana.whitfield@zephyr.example", status: "listed" }]);
    expect(sqlite.query("SELECT id, vet_verdict, vet_reason, school, works_there FROM recruiter_candidates ORDER BY id").all()).toEqual([
      { id: "c1", vet_verdict: "listed", vet_reason: null, school: "State University", works_there: "yes" },
      { id: "c2", vet_verdict: "held", vet_reason: "title doesn't say what they hire for", school: null, works_there: null },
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
