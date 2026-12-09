import { describe, expect, test } from "bun:test";
import { createSessionController } from "../apps/native/src/platform/session-controller";
import { appPathFor } from "../apps/native/src/platform/links";

const baseUrl = "https://api.example.test/api/v2";
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
};
const until = async (condition: () => boolean) => { for (let i = 0; !condition() && i < 100; i++) await Bun.sleep(1); expect(condition()).toBe(true); };

describe("native session lifecycle", () => {
  test("a failed first launch retries guest creation and concurrent starts share one mint", async () => {
    let calls = 0;
    let stored: string | null = null;
    const controller = createSessionController({ baseUrl, readToken: async () => null, writeToken: async (token) => { stored = token; },
      fetch: async () => { if (++calls === 1) throw new Error("Offline"); await Bun.sleep(10); return Response.json({ token: "guest" }); } });
    await expect(controller.initialize()).rejects.toThrow("Offline");
    const [a, b] = await Promise.all([controller.initialize(), controller.initialize()]);
    expect(a).toBe(b); expect(calls).toBe(2); expect<string | null>(stored).toBe("guest");
  });
  test("cold launch keeps a stored account token without minting a guest", async () => {
    const controller = createSessionController({ baseUrl, readToken: async () => "account", writeToken: async () => { throw new Error("No write needed"); },
      fetch: async (_url, init) => Response.json({ bearer: new Headers(init?.headers).get("authorization") }) });
    const api = await controller.initialize();
    expect(await api.me.get()).toMatchObject({ bearer: "Bearer account" });
  });
  test("a fresh install forgets an account token the Keychain kept and starts as a guest", async () => {
    const writes: Array<string | null> = [];
    let reads = 0;
    const controller = createSessionController({ baseUrl, freshInstall: true,
      readToken: async () => { reads += 1; return "account"; },
      writeToken: async (token) => { writes.push(token); },
      fetch: async (url, init) => String(url).endsWith("/native/session")
        ? Response.json({ token: "guest" })
        : Response.json({ bearer: new Headers(init?.headers).get("authorization") }) });
    const api = await controller.initialize();
    expect(reads).toBe(0);
    expect(writes).toEqual([null, "guest"]);
    expect(await api.me.get()).toMatchObject({ bearer: "Bearer guest" });
  });
  test("a fresh install still starts when the Keychain refuses the delete", async () => {
    const controller = createSessionController({ baseUrl, freshInstall: true, readToken: async () => "account",
      writeToken: async (token) => { if (token === null) throw new Error("Keychain unavailable"); },
      fetch: async () => Response.json({ token: "guest" }) });
    await controller.initialize();
    expect(controller.currentToken()).toBe("guest");
  });
  test("keychain failure is reported and Retry persists the same token", async () => {
    let writes = 0;
    const controller = createSessionController({ baseUrl, readToken: async () => null,
      writeToken: async () => { if (++writes === 1) throw new Error("Keychain unavailable"); }, fetch: async () => Response.json({ token: "guest" }) });
    await expect(controller.initialize()).rejects.toThrow("Keychain unavailable");
    await controller.initialize();
    expect(writes).toBe(2); expect(controller.currentToken()).toBe("guest");
  });
  test("concurrent invalid-token responses share recovery, and a later sign-in wins", async () => {
    const guest = deferred<Response>();
    let mintCalls = 0;
    const stored: Array<string | null> = [];
    let rejections = 0;
    const controller = createSessionController({ baseUrl, readToken: async () => "expired", writeToken: async (token) => { stored.push(token); },
      onRejected: () => { rejections++; },
      fetch: async (input, init) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/native/session")) { mintCalls++; return guest.promise; }
        if (path.endsWith("/auth/email/code/verify")) return Response.json({ native_token: "signed-in" });
        const token = new Headers(init?.headers).get("authorization");
        return token === "Bearer expired" ? Response.json({ code: "invalid_token" }, { status: 401 }) : Response.json({ bearer: token });
      } });
    const api = await controller.initialize();
    const reads = Promise.all([api.me.get(), api.me.get()]);
    await until(() => mintCalls > 0);
    await api.auth.verifyEmailCode({ email: "person@example.com", code: "123456" });
    guest.resolve(Response.json({ token: "obsolete-guest" }));
    expect<unknown>(await reads).toEqual([{ bearer: "Bearer signed-in" }, { bearer: "Bearer signed-in" }]);
    expect(mintCalls).toBe(1); expect(stored).toEqual([null, "signed-in"]);
    expect(rejections).toBe(0);
  });
  test("a session the server ended is reported once, after a guest one replaces it", async () => {
    let rejections = 0;
    const controller = createSessionController({ baseUrl, readToken: async () => "ended", writeToken: async () => undefined,
      onRejected: () => { rejections++; },
      fetch: async (input, init) => {
        if (new URL(String(input)).pathname.endsWith("/native/session")) return Response.json({ token: "guest" });
        const token = new Headers(init?.headers).get("authorization");
        return token === "Bearer ended" ? Response.json({ code: "invalid_token" }, { status: 401 }) : Response.json({ bearer: token });
      } });
    const api = await controller.initialize();
    expect(rejections).toBe(0);
    expect<unknown>(await Promise.all([api.me.get(), api.me.get(), api.me.get()])).toEqual(Array(3).fill({ bearer: "Bearer guest" }));
    expect(rejections).toBe(1);
    await api.me.get();
    expect(rejections).toBe(1);
  });
});

test("universal links and app links map only supported trusted URLs", () => {
  for (const url of ["https://pinkslip.work/jobs/abc", "pinkslip://jobs/abc", "pinkslip:///jobs/abc"]) expect(appPathFor(url)).toBe("/jobs/abc");
  // Sign-in links are gone; an old one opens nothing in the app.
  expect(appPathFor("https://pinkslip.work/auth/email/verify?token=abc")).toBeNull();
  expect(appPathFor("/library?view=applied")).toBe("/library?view=applied");
  expect(appPathFor("/events/ev-1")).toBe("/events/ev-1");
  // A company push carries the id the app's page needs; a bare website link stays on the web.
  expect(appPathFor("/companies/stripe?id=co-42")).toBe("/companies/co-42");
  expect(appPathFor("https://pinkslip.work/companies/stripe")).toBeNull();
  for (const url of ["https://evil.example/jobs/abc", "ftp://pinkslip.work/jobs/abc", "javascript:alert(1)", "/library-evil"]) expect(appPathFor(url)).toBeNull();
});

test("admin alert links open the in-app admin", () => {
  expect(appPathFor("/admin")).toBe("/you/admin");
  expect(appPathFor("/admin/runs")).toBe("/you/admin/runs");
  expect(appPathFor("https://pinkslip.work/admin/inbox")).toBe("/you/admin/inbox");
  expect(appPathFor("/admin/unknown")).toBeNull();
});

test("notification links open Today and an application's page", () => {
  expect(appPathFor("/today")).toBe("/today");
  expect(appPathFor("/today?answer=sends")).toBe("/today?answer=sends");
  expect(appPathFor("/applications/app-123")).toBe("/applications/app-123");
  expect(appPathFor("https://pinkslip.work/applications/app-123")).toBe("/applications/app-123");
  expect(appPathFor("/applications/app-123/extra")).toBeNull();
});
