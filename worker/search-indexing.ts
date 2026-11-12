import type { Env } from "./types";
import { base64urlEncode } from "./crypto";
import { describeThrown, recordError } from "./errors";
import { listPublicJobs } from "./routes/public-jobs";

/**
 * Tells Google's Indexing API when a public job page opens and when it goes
 * away, so Google fetches job pages within hours instead of finding them in the
 * sitemap weeks later (docs/search-indexing-2026-11-11.md). Off until the
 * GOOGLE_INDEXING_KEY secret holds a service account that is an Owner of the
 * Search Console property.
 */

/** Google allows 200 notices a day by default; a little is left over for
 * checks by hand. */
export const INDEXING_DAILY_LIMIT = 180;
/** Spread across the day's 15-minute runs rather than spent in one. */
export const INDEXING_PER_RUN = 20;

const SCOPE = "https://www.googleapis.com/auth/indexing";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const PUBLISH_URL = "https://indexing.googleapis.com/v3/urlNotifications:publish";
const ORIGIN = "https://pinkslip.work";

export type NoticeType = "URL_UPDATED" | "URL_DELETED";

export interface ServiceAccountKey {
  client_email: string;
  private_key: string;
}

export interface IndexingDeps {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  now: () => number;
  /** The open public job pages, newest first. */
  listJobs: (db: D1Database) => Promise<Array<{ id: string }>>;
}

const defaultDeps: IndexingDeps = {
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  listJobs: listPublicJobs,
};

export function parseServiceAccountKey(raw: string | undefined): ServiceAccountKey | null {
  if (!raw?.trim()) return null;
  try {
    const key = JSON.parse(raw) as Partial<ServiceAccountKey>;
    return typeof key.client_email === "string" && typeof key.private_key === "string"
      ? { client_email: key.client_email, private_key: key.private_key }
      : null;
  } catch {
    return null;
  }
}

function pemToPkcs8(pem: string): ArrayBuffer {
  const binary = atob(pem.replace(/-----(?:BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** The signed assertion Google trades for an access token (RS256). */
export async function serviceAccountAssertion(key: ServiceAccountKey, nowMs: number): Promise<string> {
  const issuedAt = Math.floor(nowMs / 1000);
  const encode = (value: unknown) => base64urlEncode(new TextEncoder().encode(JSON.stringify(value)));
  const signingInput = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: key.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + 3600,
  })}`;
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs8(key.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64urlEncode(new Uint8Array(signature))}`;
}

/** Google's allowance resets at midnight Pacific. */
export function pacificDay(nowMs: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(nowMs));
}

/**
 * What to tell Google next: pages that opened (newest first), then pages it
 * was told about that have gone. Gone pages get at least a quarter of the room
 * while new ones are waiting, so they're never starved.
 */
export function planNotices(
  publicIds: readonly string[],
  told: ReadonlyMap<string, NoticeType>,
  room: number,
): Array<{ jobId: string; type: NoticeType }> {
  if (room <= 0) return [];
  const open = new Set(publicIds);
  const opened = publicIds.filter((id) => told.get(id) !== "URL_UPDATED");
  const gone = [...told].filter(([id, type]) => type === "URL_UPDATED" && !open.has(id)).map(([id]) => id);
  const goneRoom = Math.min(gone.length, Math.max(room - opened.length, Math.ceil(room / 4)));
  return [
    ...opened.slice(0, room - goneRoom).map((jobId) => ({ jobId, type: "URL_UPDATED" as const })),
    ...gone.slice(0, goneRoom).map((jobId) => ({ jobId, type: "URL_DELETED" as const })),
  ];
}

export const jobPageUrl = (jobId: string) => `${ORIGIN}/jobs/${encodeURIComponent(jobId)}`;

async function accessToken(key: ServiceAccountKey, deps: IndexingDeps): Promise<Response> {
  const assertion = await serviceAccountAssertion(key, deps.now());
  return deps.fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
  });
}

export interface IndexingRun {
  sent: number;
  /** Notices still waiting after this run. */
  waiting: number;
  /** Why sending stopped for the rest of the day, if it did. */
  stopped: string | null;
}

/** One run, from the 15-minute cycle. Null while the key isn't set. */
export async function runSearchIndexing(env: Env, deps: IndexingDeps = defaultDeps): Promise<IndexingRun | null> {
  const key = parseServiceAccountKey(env.GOOGLE_INDEXING_KEY);
  if (!key) return null;
  const db = env.DB;
  const nowMs = deps.now();
  const day = pacificDay(nowMs);
  const usage = await db.prepare("SELECT sent, stopped FROM search_index_usage WHERE day = ?")
    .bind(day).first<{ sent: number; stopped: string | null }>();
  let sent = usage?.sent ?? 0;
  if (usage?.stopped) return { sent: 0, waiting: 0, stopped: usage.stopped };

  const [publicJobs, toldRows] = await Promise.all([
    deps.listJobs(db),
    db.prepare("SELECT job_id, type FROM search_index_notices").all<{ job_id: string; type: NoticeType }>(),
  ]);
  const told = new Map((toldRows.results ?? []).map((row) => [row.job_id, row.type]));
  const ids = publicJobs.map((job) => job.id);
  const waiting = planNotices(ids, told, Number.MAX_SAFE_INTEGER).length;
  const plan = planNotices(ids, told, Math.min(INDEXING_PER_RUN, INDEXING_DAILY_LIMIT - sent));
  if (plan.length === 0) return { sent: 0, waiting, stopped: null };
  const sentBefore = sent;

  const stopFor = async (reason: string, detail: string) => {
    await recordError(db, { source: "cron", route: "search-indexing", name: "IndexingApiError", message: `${reason}: ${detail}` });
    return reason;
  };

  let stopped: string | null = null;
  const writes: D1PreparedStatement[] = [];
  const tokenResponse = await accessToken(key, deps);
  if (!tokenResponse.ok) {
    stopped = await stopFor("sign-in", `Google refused the service account (${tokenResponse.status}) ${(await tokenResponse.text()).slice(0, 200)}`);
  } else {
    const { access_token: token } = await tokenResponse.json() as { access_token: string };
    for (const notice of plan) {
      const response = await deps.fetch(PUBLISH_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ url: jobPageUrl(notice.jobId), type: notice.type }),
      });
      if (response.ok) {
        sent += 1;
        writes.push(db.prepare(
          `INSERT INTO search_index_notices (job_id, type, notified_at) VALUES (?, ?, ?)
           ON CONFLICT(job_id) DO UPDATE SET type = excluded.type, notified_at = excluded.notified_at`
        ).bind(notice.jobId, notice.type, new Date(nowMs).toISOString()));
        continue;
      }
      const body = (await response.text()).slice(0, 200);
      if (response.status === 429) stopped = "quota";
      else if (response.status === 403) stopped = await stopFor("forbidden", `the service account isn't an Owner of the Search Console property: ${body}`);
      else await recordError(db, { source: "cron", route: "search-indexing", name: "IndexingApiError", message: `${response.status} for a ${notice.type} notice: ${body}` });
      // Anything else waits for the next run.
      break;
    }
  }
  writes.push(db.prepare(
    `INSERT INTO search_index_usage (day, sent, stopped) VALUES (?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET sent = excluded.sent, stopped = excluded.stopped`
  ).bind(day, sent, stopped));
  await db.batch(writes);
  return { sent: sent - sentBefore, waiting: waiting - (sent - sentBefore), stopped };
}

/** The cycle's step: never lets a Google failure stop the alerts around it. */
export async function runSearchIndexingStep(env: Env): Promise<void> {
  try {
    const run = await runSearchIndexing(env);
    if (run && (run.sent > 0 || run.stopped)) {
      console.log(`Search indexing: ${run.sent} job pages sent to Google, ${run.waiting} waiting${run.stopped ? `, stopped for today (${run.stopped})` : ""}`);
    }
  } catch (error) {
    await recordError(env.DB, { source: "cron", route: "search-indexing", ...describeThrown(error) });
  }
}
