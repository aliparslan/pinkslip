import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import authRoutes from "../worker/routes/auth";
import { sqliteD1 } from "./sqlite-d1";

// A failed send must not leave a token behind: the 60-second cooldown would
// then answer the retry with "ok" and send nothing (the owner saw exactly
// this: the first try failed, the second "succeeded", no email arrived).

async function setup(send: () => Promise<void>, { email = true, origin = "https://pinkslip.work" } = {}) {
  const { db, sqlite } = sqliteD1();
  sqlite.exec(`CREATE TABLE email_login_tokens (
    id TEXT PRIMARY KEY, email TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL,
    consumed_at TEXT, redirect_uri TEXT, request_ip TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
    kind TEXT NOT NULL DEFAULT 'link', attempts INTEGER NOT NULL DEFAULT 0)`);
  const sent: unknown[] = [];
  const env = {
    DB: db,
    ...(email ? { EMAIL: { send: async (message: unknown) => { sent.push(message); await send(); } } } : {}),
    EMAIL_FROM_ADDRESS: "login@pinkslip.work",
  };
  const app = new Hono().route("/api/v2/auth", authRoutes as unknown as Hono);
  const start = () => app.fetch(new Request(`${origin}/api/v2/auth/email/code/start`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "avery@example.com" }),
  }), env);
  const tokens = () => (sqlite.query("SELECT COUNT(*) AS count FROM email_login_tokens").get() as { count: number }).count;
  return { start, tokens, sent };
}

describe("sign-in code start", () => {
  it("sends the code and keeps its token", async () => {
    const { start, tokens, sent } = await setup(async () => undefined);
    const response = await start();
    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(tokens()).toBe(1);
  });

  it("reports a failed send and lets the retry send for real", async () => {
    let fail = true;
    const { start, tokens, sent } = await setup(async () => {
      if (fail) throw new Error("E_SENDER_NOT_VERIFIED");
    });
    const failed = await start();
    expect(failed.status).toBe(503);
    expect(await failed.json()).toMatchObject({ code: "email_unavailable" });
    expect(tokens()).toBe(0);

    fail = false;
    const retry = await start();
    expect(retry.status).toBe(200);
    expect(sent).toHaveLength(2);
    expect(tokens()).toBe(1);
  });

  // Local development has no email service: on localhost the code comes
  // back in the answer so the site can fill it in. Anywhere else it fails.
  it("hands the code back on localhost when there's no email service", async () => {
    const { start, tokens } = await setup(async () => undefined, { email: false, origin: "http://localhost:3002" });
    const response = await start();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ local_code: expect.stringMatching(/^\d{6}$/) });
    expect(tokens()).toBe(1);
  });

  it("never hands the code back off localhost", async () => {
    const missing = await setup(async () => undefined, { email: false });
    const failed = await missing.start();
    expect(failed.status).toBe(503);
    expect(await failed.json()).not.toHaveProperty("local_code");

    const sending = await setup(async () => undefined, { origin: "http://localhost:3002" });
    const sent = await sending.start();
    expect(await sent.json()).not.toHaveProperty("local_code");
    expect(sending.sent).toHaveLength(1);
  });
});
