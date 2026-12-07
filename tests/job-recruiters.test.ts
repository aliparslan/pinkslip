import { Database } from "bun:sqlite";
import { afterEach, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { createGuestSession } from "@worker/auth";
import worker from "@worker/index";
import type { Env } from "@worker/types";
import { sqliteD1 } from "./sqlite-d1";

const migrationsDir = new URL("../migrations/", import.meta.url).pathname;
const databases: Database[] = [];
afterEach(() => { for (const db of databases.splice(0)) db.close(); });

it("says how many recruiters are listed at the job's company, so Email recruiter shows only where someone is", async () => {
  const { sqlite, db } = sqliteD1();
  databases.push(sqlite);
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(`${migrationsDir}${file}`, "utf8"));
  }
  const now = new Date().toISOString();
  sqlite.run(`INSERT INTO companies (id, name, ats_type, ats_slug, website, enabled)
    VALUES ('zephyr', 'Zephyr Labs', 'greenhouse', 'zephyrlabs-test', 'https://zephyrlabs.example', 1),
           ('other', 'Other Co', 'greenhouse', 'otherco-test', 'https://otherco.example', 1)`);
  sqlite.run(`INSERT INTO jobs (id, company_id, external_id, title, url, location, posted_at, first_seen_at, description)
    VALUES ('z1', 'zephyr', 'z1', 'Software Engineer', 'https://boards.greenhouse.io/zephyrlabs-test/jobs/z1', 'New York, NY', ?, ?, 'Build things.'),
           ('o1', 'other', 'o1', 'Software Engineer', 'https://boards.greenhouse.io/otherco-test/jobs/o1', 'New York, NY', ?, ?, 'Build things.')`, [now, now, now, now]);
  sqlite.run(`INSERT INTO company_contacts (id, company_id, email, name, source, status, created_at) VALUES
    ('c1', 'zephyr', 'jane@zephyr.example', 'Jane Doe', 'test', 'listed', ?),
    ('c2', 'zephyr', 'sam@zephyr.example', 'Sam Roe', 'test', 'listed', ?),
    ('c3', 'zephyr', 'gone@zephyr.example', 'Gone Person', 'test', 'bounced', ?),
    ('c4', 'other', 'left@otherco.example', 'Left Alone', 'test', 'removed', ?)`, [now, now, now, now]);

  const env = { DB: db } as unknown as Env;
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
  const session = await createGuestSession(db);
  const job = async (id: string) => (await worker.fetch(new Request(`https://pinkslip.work/api/v2/jobs/${id}`, {
    headers: { authorization: `Bearer ${session.id}`, "x-pinkslip-client": "ios" },
  }), env, ctx)).json() as Promise<{ recruiters?: number }>;

  expect((await job("z1")).recruiters).toBe(2);
  expect((await job("o1")).recruiters).toBe(0);
});
