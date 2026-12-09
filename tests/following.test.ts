import { afterEach, describe, expect, it } from "bun:test";
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { createGuestSession } from "@worker/auth";
import { buildToday } from "@worker/activity";
import { queueFollowingNews } from "@worker/following";
import worker from "@worker/index";
import { createNotificationCandidates } from "@worker/notification-delivery";
import { notificationLinks } from "@worker/notification-kinds";
import { runNotificationScheduler } from "@worker/notification-scheduler";
import { MATCHER_VERSION } from "@worker/user-job-matches";
import { deleteUserAccountData, mergeGuestDataIntoAccount } from "@worker/account";
import type { Env } from "@worker/types";
import { sqliteD1 } from "./sqlite-d1";

// Every person, company and job here is made up.

const migrationsDir = new URL("../migrations/", import.meta.url).pathname;
const databases: Database[] = [];
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

const ORIGIN = "https://pinkslip.work";
const NOW = new Date("2026-12-09T15:00:00Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

async function setup(flags: Partial<Env> = { FOLLOWING: "admin", OUTREACH: "on" }) {
  const { sqlite, db } = sqliteD1();
  databases.push(sqlite);
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(`${migrationsDir}${file}`, "utf8"));
  }
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.run("UPDATE companies SET enabled = 0");
  sqlite.run(`INSERT INTO companies (id, name, ats_type, ats_slug, website, enabled)
    VALUES ('zephyr', 'Zephyr Labs', 'greenhouse', 'zephyrlabs-test', 'https://zephyrlabs.example', 1),
           ('other', 'Other Co', 'greenhouse', 'otherco-test', 'https://otherco.example', 1)`);
  const mail: Array<{ text?: string }> = [];
  const env = {
    DB: db,
    EMAIL: { send: async (message: { text?: string }) => { mail.push(message); } },
    EMAIL_FROM_ADDRESS: "login@pinkslip.work",
    ...flags,
  } as unknown as Env;
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil(promise: Promise<unknown>) { pending.push(promise); }, passThroughOnException() {} } as unknown as ExecutionContext;
  const app = (token: string) => async (path: string, body?: unknown, method = "POST") => {
    const response = await worker.fetch(new Request(`${ORIGIN}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "x-pinkslip-client": "ios" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), env, ctx);
    await Promise.all(pending.splice(0));
    return response;
  };
  const signedIn = async (email: string, role: "user" | "admin" = "user") => {
    const session = await createGuestSession(db);
    const start = app(session.id);
    await start("/api/v2/auth/email/code/start", { email });
    const code = mail.at(-1)?.text?.match(/code is (\d{6})/)?.[1] ?? "";
    const { native_token: token } = await (await start("/api/v2/auth/email/code/verify", { email, code })).json() as { native_token: string };
    const userId = (sqlite.query("SELECT user_id FROM auth_identities WHERE provider_subject = ?").get(email) as { user_id: string }).user_id;
    if (role === "admin") sqlite.run("UPDATE users SET role = 'admin' WHERE id = ?", [userId]);
    return { token, userId, call: app(token) };
  };
  const follow = (userId: string, companyId: string, at = ago(10)) =>
    sqlite.run("INSERT INTO company_follows (user_id, company_id, created_at) VALUES (?, ?, ?)", [userId, companyId, at]);
  return { sqlite, db, env, signedIn, follow };
}

describe("following routes", () => {
  it("answers 404 while the flag is closed for the person, and follows once it is open", async () => {
    const { sqlite, signedIn } = await setup();
    const owner = await signedIn("owner@example.com", "admin");
    const user = await signedIn("user@example.com");
    const closed = await user.call("/api/v2/interactions/companies/zephyr/follow");
    expect(closed.status).toBe(404);
    expect((await closed.json()) as unknown).toEqual({ error: "Not found", code: "not_found" });
    expect((await user.call("/api/v2/interactions/companies/zephyr/follow", undefined, "DELETE")).status).toBe(404);

    const followed = await owner.call("/api/v2/interactions/companies/zephyr/follow");
    expect(followed.status).toBe(200);
    expect((await followed.json()) as unknown).toEqual({ following: true });
    await owner.call("/api/v2/interactions/companies/zephyr/follow");
    expect(sqlite.query("SELECT COUNT(*) AS n FROM company_follows").get()).toEqual({ n: 1 });
    expect((await owner.call("/api/v2/interactions/companies/nope/follow")).status).toBe(404);

    const list = await (await owner.call("/api/v2/companies", undefined, "GET")).json() as { companies: Array<{ id: string; following: number; blocked: number }> };
    expect(list.companies.find((company) => company.id === "zephyr")).toMatchObject({ following: 1, blocked: 0 });
    expect(list.companies.find((company) => company.id === "other")).toMatchObject({ following: 0 });

    expect((await (await owner.call("/api/v2/interactions/companies/zephyr/follow", undefined, "DELETE")).json()) as unknown).toEqual({ following: false });
    expect(sqlite.query("SELECT COUNT(*) AS n FROM company_follows").get()).toEqual({ n: 0 });
    expect(sqlite.query("SELECT event_name FROM product_events WHERE event_name LIKE 'company_%' ORDER BY rowid").all()).toEqual([
      { event_name: "company_followed" }, { event_name: "company_followed" }, { event_name: "company_unfollowed" },
    ]);

    const me = async (caller: typeof owner) => ((await (await caller.call("/api/v2/me", undefined, "GET")).json()) as { features: { following_enabled: boolean } }).features;
    expect((await me(owner)).following_enabled).toBe(true);
    expect((await me(user)).following_enabled).toBe(false);
    sqlite.run("INSERT INTO feature_grants (user_id, flag, created_at) VALUES (?, 'FOLLOWING', ?)", [user.userId, NOW.toISOString()]);
    expect((await me(user)).following_enabled).toBe(true);
  });

  it("narrows the feed with following=1", async () => {
    const { sqlite, signedIn, follow } = await setup();
    const owner = await signedIn("owner@example.com", "admin");
    for (const [id, company] of [["z1", "zephyr"], ["o1", "other"]] as const) {
      sqlite.run(`INSERT INTO jobs (id, company_id, external_id, title, url, location, posted_at, first_seen_at, description)
        VALUES (?, ?, ?, 'Software Engineer, New Grad', '', 'New York, NY', ?, ?, 'Build things.')`, [id, company, id, NOW.toISOString(), NOW.toISOString()]);
    }
    follow(owner.userId, "zephyr");
    const ids = async (query: string) => ((await (await owner.call(`/api/v2/jobs?scope=all${query}`, undefined, "GET")).json()) as { jobs: Array<{ id: string }> }).jobs.map((job) => job.id).sort();
    expect(await ids("&following=1")).toEqual(["z1"]);
    expect(await ids("")).toEqual(["o1", "z1"]);
  });

  it("copies follows when accounts merge and removes them with the account", async () => {
    const { sqlite, db, signedIn, follow } = await setup();
    const from = await signedIn("from@example.com");
    const into = await signedIn("into@example.com");
    follow(from.userId, "zephyr");
    follow(into.userId, "other");
    await mergeGuestDataIntoAccount(db, { sourceUserId: from.userId, targetUserId: into.userId, sourceLabel: "test" });
    expect(sqlite.query("SELECT company_id FROM company_follows WHERE user_id = ? ORDER BY company_id").all(into.userId)).toEqual([{ company_id: "other" }, { company_id: "zephyr" }]);
    await deleteUserAccountData(db, into.userId);
    expect(sqlite.query("SELECT COUNT(*) AS n FROM company_follows").get()).toEqual({ n: 0 });
  });
});

describe("alerts", () => {
  it("lists following_only and the following kind only while the flag is open", async () => {
    const { signedIn } = await setup();
    const owner = await signedIn("owner@example.com", "admin");
    const user = await signedIn("user@example.com");
    const read = async (caller: typeof owner) => (await (await caller.call("/api/v2/notifications", undefined, "GET")).json()) as { kinds: Record<string, Record<string, unknown>> };
    expect((await read(owner)).kinds.new_jobs).toEqual({ enabled: false, mode: "post", daily_time: "08:00", following_only: false });
    expect((await read(owner)).kinds.following).toEqual({ enabled: true });
    const closed = await read(user);
    expect(closed.kinds.new_jobs).toEqual({ enabled: false, mode: "post", daily_time: "08:00" });
    expect(closed.kinds.following).toBeUndefined();

    const saved = await owner.call("/api/v2/notifications", { kinds: { new_jobs: { following_only: true } } }, "PATCH");
    expect(((await saved.json()) as { kinds: { new_jobs: { following_only: boolean } } }).kinds.new_jobs.following_only).toBe(true);
    const refused = await user.call("/api/v2/notifications", { kinds: { new_jobs: { following_only: true } } }, "PATCH");
    expect(refused.status).toBe(400);
    expect((await user.call("/api/v2/notifications", { kinds: { new_jobs: { following_only: "yes" } } }, "PATCH")).status).toBe(400);
  });

  it("queues and delivers a new job only at a followed company for someone who asked for that", async () => {
    const { sqlite, db, env, signedIn, follow } = await setup();
    const person = await signedIn("person@example.com", "admin");
    sqlite.run("INSERT OR IGNORE INTO user_search_profiles (user_id, profile_json, notifications_enabled) VALUES (?, '{}', 1)", [person.userId]);
    sqlite.run("INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, user_id, platform) VALUES ('d1', 'apns:d1', '', '', ?, 'ios')", [person.userId]);
    await person.call("/api/v2/notifications", { kinds: { new_jobs: { enabled: true, following_only: true } } }, "PATCH");
    for (const [id, company] of [["z1", "zephyr"], ["o1", "other"]] as const) {
      sqlite.run(`INSERT INTO jobs (id, company_id, external_id, title, url, location, posted_at, first_seen_at, description)
        VALUES (?, ?, ?, 'Software Engineer, New Grad', '', 'New York, NY', ?, ?, 'Build things.')`, [id, company, id, new Date().toISOString(), new Date().toISOString()]);
      sqlite.run("INSERT INTO user_job_matches (user_id, job_id, matcher_version) VALUES (?, ?, ?)", [person.userId, id, MATCHER_VERSION]);
    }
    follow(person.userId, "zephyr");
    await createNotificationCandidates(db, ["z1", "o1"]);
    expect(sqlite.query("SELECT job_id FROM notification_candidates WHERE user_id = ?").all(person.userId)).toEqual([{ job_id: "z1" }]);
    expect(env).toBeDefined();
  });
});

describe("news at followed companies", () => {
  async function news() {
    const world = await setup();
    const person = await world.signedIn("person@example.com", "admin");
    const user = await world.signedIn("user@example.com");
    const event = (id: string, company: string, createdAt: string, startsAt = new Date(NOW.getTime() + 5 * DAY).toISOString()) =>
      world.sqlite.run(`INSERT INTO company_events (id, company_id, title, starts_at, location, url, created_at, updated_at)
        VALUES (?, ?, 'Info session', ?, 'Online', 'https://zephyrlabs.example/e', ?, ?)`, [id, company, startsAt, createdAt, createdAt]);
    const contact = (id: string, company: string, name: string, createdAt: string, extra: { source?: string; status?: string } = {}) =>
      world.sqlite.run(`INSERT INTO company_contacts (id, company_id, email, name, title, source, created_at, status)
        VALUES (?, ?, ?, ?, 'Recruiter', ?, ?, ?)`, [id, company, `${id}@zephyrlabs.example`, name, extra.source ?? "serper", createdAt, extra.status ?? "listed"]);
    const pushes = () => world.sqlite.query("SELECT user_id, kind, title, body, url, dedupe_key, entity_type, entity_id FROM notification_log ORDER BY dedupe_key").all() as Array<Record<string, string>>;
    return { ...world, person, user, event, contact, pushes };
  }

  it("tells a person about an event added after they followed, once", async () => {
    const { env, follow, event, pushes, person, user } = await news();
    follow(person.userId, "zephyr", ago(10));
    follow(user.userId, "zephyr", ago(10));
    event("fresh", "zephyr", ago(1));
    event("before-follow", "zephyr", ago(11));
    event("old", "zephyr", ago(4));
    event("past", "zephyr", ago(1), ago(0.5));
    event("elsewhere", "other", ago(1));
    expect(await queueFollowingNews(env, NOW)).toBe(1);
    expect(await queueFollowingNews(env, NOW)).toBe(0);
    expect(pushes()).toEqual([{
      user_id: person.userId, kind: "following", title: "Zephyr Labs added an event", body: "Info session",
      url: notificationLinks.event("fresh"), dedupe_key: "following_event:fresh", entity_type: "company_event", entity_id: "fresh",
    }]);
  });

  it("sends one push per company for new recruiters, naming the newest, and skips test sources", async () => {
    const { env, follow, contact, pushes, person } = await news();
    follow(person.userId, "zephyr", ago(10));
    contact("c1", "zephyr", "Ana Ruiz", ago(2));
    expect(await queueFollowingNews(env, NOW)).toBe(1);
    expect(pushes()[0]).toMatchObject({
      title: "A recruiter at Zephyr Labs", body: "Ana Ruiz is on Zephyr Labs's page.",
      url: "/companies/zephyr-labs?id=zephyr", dedupe_key: "following_recruiter:zephyr:c1", entity_type: "company", entity_id: "zephyr",
    });
    contact("c2", "zephyr", "Ben Cho", ago(1));
    contact("c3", "zephyr", "Test Person", ago(0.5), { source: "pinkslip-test" });
    contact("c4", "zephyr", "Hidden Person", ago(0.4), { status: "hidden" });
    contact("c0", "zephyr", "Too old", ago(5));
    expect(await queueFollowingNews(env, new Date(NOW.getTime() + 60_000))).toBe(1);
    expect(pushes().map((push) => push.body)).toEqual(["Ana Ruiz is on Zephyr Labs's page.", "2 recruiters are on Zephyr Labs's page."]);
  });

  it("stays quiet for people the flags are closed for", async () => {
    const { env, follow, event, contact, user, person, pushes } = await news();
    follow(user.userId, "zephyr");
    event("fresh", "zephyr", ago(1));
    contact("c1", "zephyr", "Ana Ruiz", ago(1));
    expect(await queueFollowingNews(env, NOW)).toBe(0);
    expect(await queueFollowingNews({ ...env, FOLLOWING: "" } as Env, NOW)).toBe(0);
    follow(person.userId, "zephyr");
    // Recruiter news also needs OUTREACH open to the person.
    expect(await queueFollowingNews({ ...env, OUTREACH: "" } as Env, NOW)).toBe(1);
    expect(pushes().map((push) => push.dedupe_key)).toEqual(["following_event:fresh"]);
    expect(await queueFollowingNews({ ...env, FOLLOWING: "on" } as Env, NOW)).toBe(3);
  });

  it("runs from the scheduler tick", async () => {
    const { env, follow, event, person, pushes } = await news();
    follow(person.userId, "zephyr");
    event("fresh", "zephyr", ago(1));
    await runNotificationScheduler(env, new Date("2026-12-09T15:01:00Z"));
    expect(pushes()).toHaveLength(0);
    await runNotificationScheduler(env, new Date("2026-12-09T15:05:00Z"));
    expect(pushes()).toHaveLength(1);
  });

  it("uses an index for each sweep query", async () => {
    const { sqlite } = await news();
    const plan = (sql: string) => sqlite.query(`EXPLAIN QUERY PLAN ${sql}`).all().map((row) => (row as { detail: string }).detail).join("\n");
    const events = plan(`SELECT 1 FROM company_follows cf CROSS JOIN company_events e ON e.company_id = cf.company_id WHERE e.starts_at > 'x' AND e.created_at > 'y' AND e.created_at > cf.created_at`);
    expect(events).toMatch(/USING (COVERING )?INDEX idx_company_events/);
    const contacts = plan(`SELECT 1 FROM company_follows cf CROSS JOIN company_contacts k ON k.company_id = cf.company_id WHERE k.status = 'listed' AND k.created_at > 'y'`);
    expect(contacts).toMatch(/USING (COVERING )?INDEX/);
    expect(contacts).not.toMatch(/SCAN k/);
  });

  it("adds followed companies' events to Coming up only while the flag is open", async () => {
    const { db, follow, event, person } = await news();
    follow(person.userId, "zephyr");
    event("soon", "zephyr", ago(1), new Date(NOW.getTime() + 2 * DAY).toISOString());
    const ids = async (open: boolean) => (await buildToday(db, person.userId, NOW, open)).coming_up
      .flatMap((entry) => entry.kind === "upcoming_event" ? [entry.event.id] : []);
    expect(await ids(true)).toEqual(["soon"]);
    expect(await ids(false)).toEqual([]);
  });
});
