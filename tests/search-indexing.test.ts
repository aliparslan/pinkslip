import { beforeAll, describe, expect, it } from "bun:test";
import { readdirSync } from "node:fs";
import {
  INDEXING_DAILY_LIMIT,
  INDEXING_PER_RUN,
  jobPageUrl,
  pacificDay,
  parseServiceAccountKey,
  planNotices,
  runSearchIndexing,
  serviceAccountAssertion,
  type IndexingDeps,
  type NoticeType,
} from "@worker/search-indexing";
import type { Env } from "@worker/types";
import { sqliteD1 } from "./sqlite-d1";

let keyJson = "";
let publicKey: CryptoKey;

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  ) as CryptoKeyPair;
  publicKey = pair.publicKey;
  const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  const pem = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g)!.join("\n")}\n-----END PRIVATE KEY-----\n`;
  keyJson = JSON.stringify({ type: "service_account", client_email: "indexer@pinkslip.iam.gserviceaccount.com", private_key: pem });
});

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

describe("the service account", () => {
  it("is off without a usable key", () => {
    expect(parseServiceAccountKey(undefined)).toBeNull();
    expect(parseServiceAccountKey("  ")).toBeNull();
    expect(parseServiceAccountKey("{not json")).toBeNull();
    expect(parseServiceAccountKey(JSON.stringify({ client_email: "a@b" }))).toBeNull();
    expect(parseServiceAccountKey(keyJson)?.client_email).toBe("indexer@pinkslip.iam.gserviceaccount.com");
  });

  it("signs an assertion Google can check", async () => {
    const now = Date.UTC(2026, 10, 12, 3, 0, 0);
    const assertion = await serviceAccountAssertion(parseServiceAccountKey(keyJson)!, now);
    const [header, claims, signature] = assertion.split(".");
    expect(decode(header!)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decode(claims!)).toEqual({
      iss: "indexer@pinkslip.iam.gserviceaccount.com",
      scope: "https://www.googleapis.com/auth/indexing",
      aud: "https://oauth2.googleapis.com/token",
      iat: now / 1000,
      exp: now / 1000 + 3600,
    });
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publicKey,
      Buffer.from(signature!, "base64url"),
      new TextEncoder().encode(`${header}.${claims}`),
    );
    expect(valid).toBe(true);
  });
});

describe("pacificDay", () => {
  it("rolls over at midnight in California, when Google's allowance resets", () => {
    expect(pacificDay(Date.UTC(2026, 10, 12, 7, 59))).toBe("2026-11-11");
    expect(pacificDay(Date.UTC(2026, 10, 12, 8, 1))).toBe("2026-11-12");
  });
});

describe("planNotices", () => {
  const told = (entries: Array<[string, NoticeType]>) => new Map(entries);

  it("sends opened pages newest first and skips ones Google already has", () => {
    expect(planNotices(["c", "b", "a"], told([["b", "URL_UPDATED"]]), 10)).toEqual([
      { jobId: "c", type: "URL_UPDATED" },
      { jobId: "a", type: "URL_UPDATED" },
    ]);
  });

  it("reports a page gone only when Google was told it opened", () => {
    expect(planNotices(["a"], told([["a", "URL_UPDATED"], ["b", "URL_UPDATED"], ["c", "URL_DELETED"]]), 10)).toEqual([
      { jobId: "b", type: "URL_DELETED" },
    ]);
  });

  it("tells Google again about a page that came back", () => {
    expect(planNotices(["a"], told([["a", "URL_DELETED"]]), 10)).toEqual([{ jobId: "a", type: "URL_UPDATED" }]);
  });

  it("keeps a quarter of the room for gone pages while new ones wait", () => {
    const opened = Array.from({ length: 30 }, (_, i) => `new${i}`);
    const gone = told(Array.from({ length: 30 }, (_, i) => [`old${i}`, "URL_UPDATED"] as [string, NoticeType]));
    const plan = planNotices(opened, gone, 20);
    expect(plan.filter((notice) => notice.type === "URL_UPDATED")).toHaveLength(15);
    expect(plan.filter((notice) => notice.type === "URL_DELETED")).toHaveLength(5);
    expect(planNotices(opened, gone, 0)).toEqual([]);
  });
});

describe("runSearchIndexing", () => {
  const NOW = Date.UTC(2026, 10, 12, 18, 0, 0);

  async function setup() {
    const { sqlite, db } = sqliteD1();
    const dir = new URL("../migrations/", import.meta.url).pathname;
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
      sqlite.run(await Bun.file(`${dir}${file}`).text());
    }
    let jobs = ["j3", "j2", "j1"];
    const calls: Array<{ url: string; body: string | null }> = [];
    let answer = (_url: string): Response => new Response("{}", { status: 200 });
    const deps: IndexingDeps = {
      now: () => NOW,
      listJobs: async () => jobs.map((id) => ({ id })),
      fetch: async (url, init) => {
        calls.push({ url, body: typeof init?.body === "string" ? init.body : null });
        if (url.startsWith("https://oauth2.googleapis.com/")) {
          return new Response(JSON.stringify({ access_token: "token-1" }), { status: 200 });
        }
        return answer(url);
      },
    };
    const env = { DB: db, GOOGLE_INDEXING_KEY: keyJson } as unknown as Env;
    const notices = () => sqlite.query("SELECT job_id, type FROM search_index_notices ORDER BY job_id").all();
    const usage = () => sqlite.query("SELECT day, sent, stopped FROM search_index_usage").all();
    const errors = () => (sqlite.query("SELECT COUNT(*) AS n FROM errors").get() as { n: number }).n;
    const published = () => calls.filter((call) => call.url.startsWith("https://indexing.googleapis.com/")).map((call) => JSON.parse(call.body!));
    return {
      db, env, deps, calls, notices, usage, errors, published,
      setJobs: (next: string[]) => { jobs = next; },
      setAnswer: (next: (url: string) => Response) => { answer = next; },
      seedUsage: (sent: number) => sqlite.query("INSERT INTO search_index_usage (day, sent) VALUES (?, ?)").run(pacificDay(NOW), sent),
    };
  }

  it("does nothing while the key isn't set", async () => {
    const t = await setup();
    expect(await runSearchIndexing({ ...t.env, GOOGLE_INDEXING_KEY: undefined } as Env, t.deps)).toBeNull();
    expect(t.calls).toHaveLength(0);
  });

  it("tells Google about open pages, then about one that closed", async () => {
    const t = await setup();
    expect(await runSearchIndexing(t.env, t.deps)).toEqual({ sent: 3, waiting: 0, stopped: null });
    expect(t.published()).toEqual(["j3", "j2", "j1"].map((id) => ({ url: jobPageUrl(id), type: "URL_UPDATED" })));
    expect(t.calls[0]!.url).toBe("https://oauth2.googleapis.com/token");
    expect(t.calls[0]!.body).toContain("grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer");

    t.calls.length = 0;
    t.setJobs(["j4", "j3", "j1"]);
    expect(await runSearchIndexing(t.env, t.deps)).toEqual({ sent: 2, waiting: 0, stopped: null });
    expect(t.published()).toEqual([
      { url: jobPageUrl("j4"), type: "URL_UPDATED" },
      { url: jobPageUrl("j2"), type: "URL_DELETED" },
    ]);
    expect(t.notices()).toEqual([
      { job_id: "j1", type: "URL_UPDATED" },
      { job_id: "j2", type: "URL_DELETED" },
      { job_id: "j3", type: "URL_UPDATED" },
      { job_id: "j4", type: "URL_UPDATED" },
    ]);
    expect(t.usage()).toEqual([{ day: pacificDay(NOW), sent: 5, stopped: null }]);

    t.calls.length = 0;
    expect(await runSearchIndexing(t.env, t.deps)).toEqual({ sent: 0, waiting: 0, stopped: null });
    expect(t.calls).toHaveLength(0);
  });

  it("spreads a backlog across runs and stops at the daily allowance", async () => {
    const t = await setup();
    t.setJobs(Array.from({ length: 50 }, (_, i) => `j${i}`));
    expect(await runSearchIndexing(t.env, t.deps)).toEqual({ sent: INDEXING_PER_RUN, waiting: 50 - INDEXING_PER_RUN, stopped: null });

    const u = await setup();
    u.setJobs(Array.from({ length: 50 }, (_, i) => `j${i}`));
    u.seedUsage(INDEXING_DAILY_LIMIT - 3);
    expect((await runSearchIndexing(u.env, u.deps))?.sent).toBe(3);
    expect(u.usage()).toEqual([{ day: pacificDay(NOW), sent: INDEXING_DAILY_LIMIT, stopped: null }]);
    u.calls.length = 0;
    expect((await runSearchIndexing(u.env, u.deps))?.sent).toBe(0);
    expect(u.calls).toHaveLength(0);
  });

  it("stops for the day when Google says the allowance is used up", async () => {
    const t = await setup();
    let left = 1;
    t.setAnswer(() => (left-- > 0 ? new Response("{}", { status: 200 }) : new Response("quota", { status: 429 })));
    expect(await runSearchIndexing(t.env, t.deps)).toEqual({ sent: 1, waiting: 2, stopped: "quota" });
    expect(t.notices()).toEqual([{ job_id: "j3", type: "URL_UPDATED" }]);
    t.calls.length = 0;
    expect((await runSearchIndexing(t.env, t.deps))?.stopped).toBe("quota");
    expect(t.calls).toHaveLength(0);
  });

  it("stops and records why when the account isn't an Owner in Search Console", async () => {
    const t = await setup();
    t.setAnswer(() => new Response("Permission denied. Failed to verify the URL ownership.", { status: 403 }));
    expect(await runSearchIndexing(t.env, t.deps)).toEqual({ sent: 0, waiting: 3, stopped: "forbidden" });
    expect(t.errors()).toBe(1);
    expect(t.notices()).toEqual([]);
  });

  it("stops and records why when Google refuses the key", async () => {
    const t = await setup();
    const refusing: IndexingDeps = {
      ...t.deps,
      fetch: async (url, init) => url.startsWith("https://oauth2.googleapis.com/")
        ? new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })
        : t.deps.fetch(url, init),
    };
    expect(await runSearchIndexing(t.env, refusing)).toEqual({ sent: 0, waiting: 3, stopped: "sign-in" });
    expect(t.errors()).toBe(1);
    expect(t.published()).toEqual([]);
  });

  it("leaves the page for the next run after any other failure", async () => {
    const t = await setup();
    t.setAnswer(() => new Response("busy", { status: 503 }));
    expect(await runSearchIndexing(t.env, t.deps)).toEqual({ sent: 0, waiting: 3, stopped: null });
    t.setAnswer(() => new Response("{}", { status: 200 }));
    expect((await runSearchIndexing(t.env, t.deps))?.sent).toBe(3);
  });
});
