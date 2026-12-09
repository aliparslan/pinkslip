import { afterEach, describe, expect, it } from "bun:test";
import { Database, type SQLQueryBindings } from "bun:sqlite";
import worker from "../worker";
import type { Env } from "../worker/types";

const databases: Database[] = [];
afterEach(() => { for (const db of databases.splice(0)) db.close(); });

function fixture() {
  const sqlite = new Database(":memory:");
  databases.push(sqlite);
  sqlite.exec(`
    CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT, website TEXT, enabled INTEGER);
    CREATE TABLE jobs (
      id TEXT PRIMARY KEY, external_id TEXT, company_id TEXT, title TEXT, url TEXT, location TEXT,
      department TEXT, salary TEXT, posted_at TEXT, first_seen_at TEXT,
      evergreen INTEGER, closed_at TEXT, description TEXT
    );
    CREATE TABLE job_review_queue (job_id TEXT, state TEXT, admin_note TEXT);
    CREATE TABLE job_aliases (alias_id TEXT, job_id TEXT);
    CREATE TABLE job_features (
      job_id TEXT PRIMARY KEY, role_family TEXT, specialties_json TEXT, seniority TEXT NOT NULL,
      min_years INTEGER, max_years INTEGER, work_mode TEXT, countries_json TEXT,
      metro_areas_json TEXT, salary_min INTEGER, salary_max INTEGER, salary_currency TEXT,
      salary_period TEXT, sponsorship_available INTEGER, requires_advanced_degree INTEGER,
      requires_security_clearance INTEGER, qualification_requirements_json TEXT,
      classifier_version TEXT, confidence REAL
    );
    -- Every fixture job starts as a new-grad software role in Chicago, which a
    -- new guest's default profile matches; tests override.
    CREATE TRIGGER default_features AFTER INSERT ON jobs BEGIN
      INSERT INTO job_features VALUES (NEW.id, 'engineering', '["software_engineering"]', 'new_grad',
        NULL, NULL, 'onsite', '["US"]', '["chicago"]', NULL, NULL, NULL, NULL, NULL, 0, 0, NULL, 'test', 1);
    END;
    INSERT INTO companies VALUES ('company', 'Acme', 'example.com', 1), ('disabled', 'Hidden', 'hidden.example', 0);
    INSERT INTO jobs VALUES (
      'open', 'ext-open', 'company', 'Frontend Engineer', 'https://example.com/job', 'Chicago',
      'Engineering', '$120,000', datetime('now'), datetime('now'), 0, NULL, '<p>Build interfaces.</p>'
    );
    INSERT INTO job_aliases VALUES ('old-id', 'open');
  `);
  const queries: string[] = [];
  // Execute the route's actual SQL. This adapter intentionally rejects writes
  // and has no auth/user tables: anonymous reads must never touch either.
  const db = {
    prepare(sql: string) {
      queries.push(sql);
      if (!/^\s*SELECT\b/i.test(sql)) throw new Error("Public reads attempted a write");
      let values: SQLQueryBindings[] = [];
      const statement = {
        bind(...bindings: SQLQueryBindings[]) { values = bindings; return statement; },
        async first() { return sqlite.prepare(sql).get(...values); },
        async all() { return { results: sqlite.prepare(sql).all(...values), success: true, meta: {} }; },
      };
      return statement;
    },
  } as D1Database;
  const env = { DB: db } as Env;
  const request = (path: string, init?: RequestInit) =>
    worker.fetch(new Request(`https://pinkslip.work/api/v2${path}`, init), env);
  return { sqlite, queries, env, request };
}

describe("public job projection", () => {
  it("returns explicit catalog fields with no personal data, session work, or cookie", async () => {
    const { request, queries, env } = fixture();
    env.ACCESS_CODE = "invite-gate";
    const response = await request("/public/jobs", {
      headers: { Cookie: "psid=private-session; psaccess=private-access", Authorization: "Bearer private-token" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    const body = await response.json() as { jobs: Record<string, unknown>[] };
    expect(body.jobs).toHaveLength(1);
    expect(Object.keys(body.jobs[0]!).sort()).toEqual([
      "id", "title", "url", "location", "department", "salary", "posted_at",
      "first_seen_at", "evergreen", "company_name", "company_domain",
      "match_fact",
    ].sort());
    expect(body.jobs[0]!.evergreen).toBe(false);
    expect(queries).toHaveLength(1);
    expect(queries.join("\n")).not.toMatch(/auth_sessions|users|saved_jobs|applications|user_job_matches/);
  });

  it("keeps closed, disabled, stale, and unapproved jobs out of both list and detail", async () => {
    const { request, sqlite } = fixture();
    for (const id of ["closed", "disabled", "stale", "needs-review", "rejected", "approved", "evergreen", "undated"]) {
      sqlite.run(`INSERT INTO jobs SELECT ?, external_id, company_id, title, url, location, department,
        salary, posted_at, first_seen_at, evergreen, closed_at, description FROM jobs WHERE id = 'open'`, [id]);
    }
    sqlite.run("UPDATE jobs SET closed_at = datetime('now') WHERE id = 'closed'");
    sqlite.run("UPDATE jobs SET company_id = 'disabled' WHERE id = 'disabled'");
    sqlite.run("UPDATE jobs SET posted_at = '2020-01-01' WHERE id IN ('stale', 'evergreen')");
    sqlite.run("UPDATE jobs SET evergreen = 1 WHERE id = 'evergreen'");
    sqlite.run("UPDATE jobs SET posted_at = NULL WHERE id = 'undated'");
    sqlite.run(`INSERT INTO job_review_queue VALUES
      ('needs-review', 'needs_review', 'private note'),
      ('rejected', 'rejected', 'private note'), ('approved', 'approved', 'private note')`);
    const body = await (await request("/public/jobs")).json() as { jobs: { id: string }[] };
    expect(body.jobs.map((j) => j.id).sort()).toEqual(["approved", "evergreen", "open", "undated"]);
    for (const id of ["closed", "disabled", "stale", "needs-review", "rejected", "missing"]) {
      expect((await request(`/public/jobs/${id}`)).status).toBe(404);
    }
    const detail = await (await request("/public/jobs/old-id")).json();
    expect(detail).toMatchObject({ id: "open", description: "<p>Build interfaces.</p>" });
    expect(detail).not.toHaveProperty("admin_note");
  });

  it("lists only what a new guest's default feed would show", async () => {
    const { request, sqlite } = fixture();
    for (const id of ["senior", "senior-short", "clearance", "abroad", "no-description", "not-software"]) {
      sqlite.run(`INSERT INTO jobs SELECT ?, external_id, company_id, title, url, location, department,
        salary, posted_at, first_seen_at, evergreen, closed_at, description FROM jobs WHERE id = 'open'`, [id]);
    }
    sqlite.run("UPDATE job_features SET seniority = 'senior', min_years = 8 WHERE job_id = 'senior'");
    sqlite.run("UPDATE job_features SET seniority = 'senior', min_years = 2 WHERE job_id = 'senior-short'");
    sqlite.run("UPDATE job_features SET requires_security_clearance = 1 WHERE job_id = 'clearance'");
    sqlite.run("UPDATE jobs SET location = 'London, United Kingdom' WHERE id = 'abroad'");
    sqlite.run("UPDATE jobs SET description = '  ' WHERE id = 'no-description'");
    sqlite.run(`UPDATE job_features SET specialties_json = '["mechanical"]' WHERE job_id = 'not-software'`);
    sqlite.run("UPDATE jobs SET title = 'Senior Weld Engineer' WHERE id = 'not-software'");
    const body = await (await request("/public/jobs")).json() as { jobs: { id: string }[] };
    expect(body.jobs.map((j) => j.id).sort()).toEqual(["open", "senior-short"]);
    for (const id of ["senior", "clearance", "abroad", "no-description", "not-software"]) {
      expect((await request(`/public/jobs/${id}`)).status).toBe(404);
    }
  });

  it("lists every public job page for the sitemap, and nothing else", async () => {
    const { request, sqlite } = fixture();
    for (const id of ["closed", "senior"]) {
      sqlite.run(`INSERT INTO jobs SELECT ?, external_id, company_id, title, url, location, department,
        salary, posted_at, first_seen_at, evergreen, closed_at, description FROM jobs WHERE id = 'open'`, [id]);
    }
    sqlite.run("UPDATE jobs SET closed_at = datetime('now') WHERE id = 'closed'");
    sqlite.run("UPDATE job_features SET seniority = 'senior', min_years = 8 WHERE job_id = 'senior'");
    const response = await request("/public/sitemap");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    const body = await response.json() as { jobs: { id: string; lastmod: string }[] };
    expect(body.jobs.map((job) => job.id)).toEqual(["open"]);
    expect(Object.keys(body.jobs[0]!).sort()).toEqual(["id", "lastmod"]);
  });

  it("serves a company's page by its name, across all its sources, with only its public jobs", async () => {
    const { request, sqlite } = fixture();
    sqlite.run("INSERT INTO companies VALUES ('acme-2', 'ACME', 'acme.example', 1), ('other', 'Acme Rockets', 'rockets.example', 1)");
    sqlite.run(`INSERT INTO jobs SELECT 'second', external_id, 'acme-2', 'Data Engineer', url, location, department,
      salary, posted_at, first_seen_at, evergreen, NULL, description FROM jobs WHERE id = 'open'`);
    sqlite.run(`INSERT INTO jobs SELECT 'rocket', external_id, 'other', title, url, location, department,
      salary, posted_at, first_seen_at, evergreen, NULL, description FROM jobs WHERE id = 'open'`);
    sqlite.run(`INSERT INTO jobs SELECT 'gone', external_id, 'company', title, url, location, department,
      salary, posted_at, first_seen_at, evergreen, datetime('now'), description FROM jobs WHERE id = 'open'`);

    const response = await request("/public/companies/acme");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    const body = await response.json() as { company: { slug: string; name: string; website: string | null }; jobs: { id: string; company_name: string }[] };
    expect(body.company).toEqual({ slug: "acme", name: "Acme", website: "example.com" });
    expect(body.jobs.map((job) => job.id).sort()).toEqual(["open", "second"]);
    expect(Object.keys(body.jobs[0]!)).not.toContain("description");
    expect(Object.keys(body.jobs[0]!)).not.toContain("company_id");
  });

  it("lists every public role on a company's page, however many newer ones aren't public", async () => {
    const { request, sqlite } = fixture();
    sqlite.run("UPDATE jobs SET posted_at = datetime('now', '-3 days') WHERE id = 'open'");
    for (let i = 0; i < 520; i++) sqlite.run(`INSERT INTO jobs SELECT ?, external_id, company_id, title, url, location, department,
      salary, datetime('now'), first_seen_at, evergreen, NULL, description FROM jobs WHERE id = 'open'`, [`senior-${i}`]);
    sqlite.run("UPDATE job_features SET seniority = 'senior', min_years = 8 WHERE job_id LIKE 'senior-%'");
    for (let i = 0; i < 4; i++) sqlite.run(`INSERT INTO jobs SELECT ?, external_id, company_id, title, url, location, department,
      salary, datetime('now', '-4 days'), first_seen_at, evergreen, NULL, description FROM jobs WHERE id = 'open'`, [`older-${i}`]);

    const page = await (await request("/public/companies/acme")).json() as { jobs: { id: string }[] };
    const stats = await (await request("/public/companies")).json() as { companies: { slug: string; open: number }[] };
    expect(page.jobs).toHaveLength(5);
    expect(stats.companies.find((company) => company.slug === "acme")?.open).toBe(5);
  });

  it("names a company after its source with the most open jobs, and gives its site as a host", async () => {
    const { request, sqlite } = fixture();
    sqlite.run("INSERT INTO companies VALUES ('acme-2', 'ACME', 'https://www.ACME.example/careers', 1)");
    for (const id of ["second", "third"]) {
      sqlite.run(`INSERT INTO jobs SELECT '${id}', external_id, 'acme-2', title, url, location, department,
        salary, posted_at, first_seen_at, evergreen, NULL, description FROM jobs WHERE id = 'open'`);
    }
    const body = await (await request("/public/companies/acme")).json() as { company: { name: string; website: string | null } };
    expect(body.company).toMatchObject({ name: "ACME", website: "acme.example" });
  });

  it("answers a company with no open jobs, and 404s one it doesn't know or has turned off", async () => {
    const { request, sqlite } = fixture();
    sqlite.run("UPDATE jobs SET closed_at = datetime('now')");
    const quiet = await (await request("/public/companies/acme")).json() as { jobs: unknown[] };
    expect(quiet.jobs).toEqual([]);
    expect((await request("/public/companies/nobody")).status).toBe(404);
    expect((await request("/public/companies/hidden")).status).toBe(404);
  });

  it("lists in the sitemap only the companies with a public job", async () => {
    const { request, sqlite } = fixture();
    sqlite.run("INSERT INTO companies VALUES ('quiet', 'Quiet Co', 'quiet.example', 1)");
    const body = await (await request("/public/sitemap")).json() as { companies: { slug: string; lastmod: string | null }[] };
    expect(body.companies.map((company) => company.slug)).toEqual(["acme"]);
  });

  it("gives the Companies page each company's public roles and stats, and only its public ones", async () => {
    const { request, sqlite } = fixture();
    sqlite.run("INSERT INTO companies VALUES ('quiet', 'Quiet Co', 'quiet.example', 1)");
    sqlite.run(`INSERT INTO jobs SELECT 'gone', external_id, 'company', title, url, location, department,
      salary, posted_at, first_seen_at, evergreen, datetime('now'), description FROM jobs WHERE id = 'open'`);
    sqlite.run("UPDATE job_features SET salary_min = 120000, salary_max = 140000, salary_currency = 'USD', salary_period = 'year', sponsorship_available = 1 WHERE job_id = 'open'");
    // A posting with no description isn't public, so it isn't counted.
    sqlite.run(`INSERT INTO jobs SELECT 'blank', external_id, company_id, title, url, location, department,
      salary, posted_at, first_seen_at, evergreen, NULL, '  ' FROM jobs WHERE id = 'open'`);

    const response = await request("/public/companies");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("public, max-age=600");
    const body = await response.json() as { companies: Array<Record<string, unknown>> };
    expect(body.companies).toEqual([{
      slug: "acme", open: 1, fresh: 1, pay: { low: 130000, high: 130000 }, sponsors: true, cities: ["Chicago"], more_cities: 0,
      last_posted: expect.any(String),
      recent: [{ id: "open", title: "Frontend Engineer", location: "Chicago", posted_at: expect.any(String), first_seen_at: expect.any(String) }],
    }]);
  });

  it("bounds the public preview and does not accept private feed filters", async () => {
    const { request, sqlite } = fixture();
    for (let i = 0; i < 35; i++) sqlite.run(`INSERT INTO jobs SELECT ?, external_id, company_id, title,
      url, location, department, salary, posted_at, first_seen_at, evergreen,
      closed_at, description FROM jobs WHERE id = 'open'`, [`job-${i}`]);
    const body = await (await request("/public/jobs?saved=true&limit=1000")).json() as { jobs: unknown[] };
    expect(body.jobs).toHaveLength(30);
  });

  it("rejects writes and unknown public routes before session creation", async () => {
    const { request, queries } = fixture();
    for (const [path, method] of [["/public", "POST"], ["/public/", "POST"], ["/public/jobs", "POST"], ["/public/jobs/open", "DELETE"], ["/public/profile", "GET"]]) {
      const response = await request(path!, { method });
      expect(response.status).toBe(404);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
    expect(queries).toHaveLength(0);
  });

  it("serves company logos behind the invite gate, like the catalog", async () => {
    const { request, env } = fixture();
    env.ACCESS_CODE = "invite-gate";
    const response = await request("/logo?domain=not-a-domain");
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "Invalid domain" });
  });

  it("lists enabled companies for a signed-out visitor, with no poll state and nothing hidden", async () => {
    const { request, sqlite } = fixture();
    sqlite.exec(`ALTER TABLE companies ADD COLUMN ats_type TEXT; ALTER TABLE companies ADD COLUMN ats_slug TEXT;
      ALTER TABLE companies ADD COLUMN source_type TEXT; ALTER TABLE companies ADD COLUMN last_poll_error TEXT;
      UPDATE companies SET ats_type = 'greenhouse', ats_slug = 'acme', last_poll_error = 'timeout';`);
    const response = await request("/companies");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    const { companies } = await response.json() as { companies: Record<string, unknown>[] };
    expect(companies).toEqual([{ id: "company", name: "Acme", ats_type: "greenhouse", ats_slug: "acme", source_type: null, website: "example.com", enabled: 1, blocked: 0, following: 0 }]);
  });

  it("leaves personal routes protected, including behind the invite gate", async () => {
    const { request, env, queries } = fixture();
    for (const path of ["/jobs/saved/list", "/profile"]) {
      const response = await request(path);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: "session_required" });
    }
    env.ACCESS_CODE = "invite-gate";
    expect(await (await request("/profile")).json()).toMatchObject({ code: "access_required" });
    expect(queries).toHaveLength(0);
  });
});

describe("apple-app-site-association", () => {
  it("opens job pages in the iOS app, and leaves sign-in to the browser that asked", async () => {
    const response = await worker.fetch(new Request("https://pinkslip.work/.well-known/apple-app-site-association"), { APPLE_TEAM_ID: "TEAM", APPLE_APP_ID: "dev.alip.pinkslip" } as Env);
    const body = await response.json() as { applinks: { details: { appID: string; paths: string[] }[] }; webcredentials: { apps: string[] } };
    expect(body.applinks.details).toEqual([{ appID: "TEAM.dev.alip.pinkslip", paths: ["/jobs/*", "/support/thanks*"] }]);
  });

  it("lets iOS save and fill the app's passwords for the site", async () => {
    const response = await worker.fetch(new Request("https://pinkslip.work/.well-known/apple-app-site-association"), { APPLE_TEAM_ID: "TEAM", APPLE_APP_ID: "dev.alip.pinkslip" } as Env);
    const body = await response.json() as { webcredentials: { apps: string[] } };
    expect(body.webcredentials.apps).toEqual(["TEAM.dev.alip.pinkslip"]);
  });
});
