import { describe, expect, test } from "bun:test";
import { createApiClient } from "../packages/core/src/api";
import type { ApplyPlan, FormControl } from "../shared/application-form";
import { runAutoApply, type ApplicationBrowserSession, type SavedWorkdayAccount, type WorkdayAccounts } from "../apps/native/src/platform/autofill/auto-apply-loop";
import { READ_DROPDOWNS_BODY, READ_WORKDAY_FORM_BODY, WORKDAY_ACCOUNT_FUNCTION } from "../apps/native/src/platform/autofill/scripts.generated";

const URL_ = "https://acme.wd5.myworkdayjobs.com/site/job/place/title/apply/applyManually";
const HOST = "acme.wd5.myworkdayjobs.com";
const field: FormControl = { ref: "p1", kind: "text", label: "First Name", required: true, options: [], searchable: false, value: null };
const plan: ApplyPlan = { steps: [], needs: [], inferred: [] };

async function until(condition: () => boolean) {
  const deadline = Date.now() + 8_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Account flow did not reach the expected state");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** `reset`: Forgot Password, off Sign In but not into the application. */
type Page = "create" | "signIn" | "choose" | "none" | "reset";
/** `stuckBox`: a box Pinkslip's tap doesn't tick, so it waits for the person. */
/** `typed`: what the person types into Sign In; `keep`: their answer to keeping it;
 * `refuse`: Workday turns down the password Pinkslip signs in with. */
function site(start: Page, store: Map<string, SavedWorkdayAccount>, options: { exists?: boolean; stuckBox?: boolean; typed?: string; keep?: "keep" | "later" | "never"; refuse?: boolean } = {}) {
  let page: Page = start;
  let agreed = false;
  let email = "";
  let error = "";
  const requests: Array<Record<string, unknown>> = [];
  const statuses: string[] = [];
  const asked: string[] = [];
  let events: Parameters<ApplicationBrowserSession["open"]>[1];
  let typed = options.typed ?? "";
  const shownPage = () => (page === "reset" ? "none" : page);
  const look = (pressed = false) => JSON.stringify({ page: shownPage(), applying: page === "none", agreed, email, error, pressed });
  const browser: ApplicationBrowserSession = {
    open: async (_url, handlers) => { events = handlers; return () => undefined; },
    setStatus: async (status) => { statuses.push(status); },
    run: async (body) => {
      if (body === READ_WORKDAY_FORM_BODY) return JSON.stringify({ submitted: false, controls: page === "none" ? [field] : [], step: "current step 2 of 5" });
      if (body === READ_DROPDOWNS_BODY) return "";
      if (!body.includes(WORKDAY_ACCOUNT_FUNCTION)) return JSON.stringify({ outcomes: {} });
      const request = JSON.parse(body.slice(body.lastIndexOf(")(") + 2, body.lastIndexOf("));"))) as Record<string, unknown>;
      requests.push(request);
      switch (request.do) {
        case "fill": email = String(request.email); return look();
        case "withEmail": if (page === "choose") page = "signIn"; return look(true);
        case "typed": return JSON.stringify({ page: shownPage(), applying: page === "none", agreed, email, error, pressed: false, typed: { email: typed ? "Avery@Example.com" : "", password: typed } });
        case "agree": if (!options.stuckBox) agreed = true; return look();
        case "toCreate": page = "create"; error = ""; return look(true);
        case "toSignIn": page = "signIn"; error = ""; return look(true);
        case "create":
          if (!agreed) return look();
          if (options.exists) error = "An account already exists for this email address.";
          else page = "none";
          return look(true);
        case "signIn":
          if (options.refuse) error = "Wrong email address or password.";
          else page = "none";
          return look(true);
        default: return look();
      }
    },
  };
  const accounts: WorkdayAccounts = {
    email: async () => "avery@example.com",
    newPassword: () => "Made-Password-1",
    get: async (host) => store.get(host) ?? null,
    save: async (host, account) => { store.set(host, account); },
    offerSave: async (company) => { asked.push(company); return options.keep ?? "later"; },
  };
  const api = createApiClient({ baseUrl: "https://pinkslip.test/api/v2", fetch: (async () => Response.json(plan)) as unknown as typeof fetch });
  const result = runAutoApply(api, browser, { jobId: "job-1", url: URL_, autoSubmit: false, workdayPages: true, workdayAccount: accounts }, async () => null);
  return {
    result, requests, statuses, asked,
    load: () => events.onLoaded(URL_),
    close: () => events.onFinished(),
    tick: () => { agreed = true; },
    signInByHand: () => { page = "none"; },
    forgotPassword: () => { page = "reset"; },
    type: (password: string) => { typed = password; },
    goToSignIn: () => { page = "signIn"; },
    get page() { return page; },
  };
}

describe("hands-free Workday accounts", () => {
  test("ticks the box and makes the account, the password kept first", async () => {
    const store = new Map<string, SavedWorkdayAccount>();
    const flow = site("signIn", store);
    try {
      flow.load();
      await until(() => store.get(HOST)?.created === true);
      expect(store.get(HOST)).toMatchObject({ email: "avery@example.com", password: "Made-Password-1" });
      const order = flow.requests.map((request) => request.do);
      expect(order.indexOf("fill")).toBeLessThan(order.indexOf("agree"));
      expect(order.indexOf("agree")).toBeLessThan(order.indexOf("create"));
      expect(flow.requests.filter((request) => request.do === "create")).toHaveLength(1);
    } finally { flow.close(); }
    await flow.result;

    // The next application here signs in with it.
    const again = site("signIn", store);
    try {
      again.load();
      await until(() => again.requests.some((request) => request.do === "signIn"));
      expect(again.requests).toContainEqual({ do: "fill", email: "avery@example.com", password: "Made-Password-1" });
      expect(again.requests.some((request) => request.do === "toCreate")).toBe(false);
    } finally { again.close(); }
    await again.result;
  }, 20_000);

  test("takes email over Google and LinkedIn, then makes the account (NVIDIA, 2026-12-08)", async () => {
    const store = new Map<string, SavedWorkdayAccount>();
    const flow = site("choose", store);
    try {
      flow.load();
      await until(() => store.get(HOST)?.created === true);
      const order = flow.requests.map((request) => request.do);
      expect(order.indexOf("withEmail")).toBeLessThan(order.indexOf("toCreate"));
      expect(order.filter((step) => step === "withEmail")).toHaveLength(1);
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("leaves Google, LinkedIn or email to the person when the account is their own", async () => {
    const store = new Map<string, SavedWorkdayAccount>([[HOST, { email: "avery@example.com", password: "", created: false, theirs: true, savedAt: "2026-12-08T00:00:00Z" }]]);
    const flow = site("choose", store);
    try {
      flow.load();
      await until(() => flow.statuses.includes("Sign in to start filling"));
      await new Promise((resolve) => setTimeout(resolve, 2_300));
      expect(flow.requests.some((request) => request.do !== "look")).toBe(false);
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("an email Workday already knows is theirs from then on", async () => {
    const store = new Map<string, SavedWorkdayAccount>();
    const flow = site("create", store, { exists: true });
    try {
      flow.load();
      await until(() => store.get(HOST)?.theirs === true);
      expect(store.get(HOST)?.password).toBe("");
      await until(() => flow.page === "signIn");
    } finally { flow.close(); }
    await flow.result;

    const again = site("signIn", store);
    try {
      again.load();
      await until(() => again.statuses.includes("Sign in to start filling"));
      await new Promise((resolve) => setTimeout(resolve, 2_300));
      expect(again.requests.some((request) => request.do === "toCreate" || request.do === "signIn")).toBe(false);
      expect(again.requests).toContainEqual({ do: "fill", email: "avery@example.com", password: "" });
    } finally { again.close(); }
    await again.result;
  }, 20_000);

  test("keeps a password they type, once they say so, and signs in with it next time", async () => {
    const store = new Map<string, SavedWorkdayAccount>([[HOST, { email: "avery@example.com", password: "", created: false, theirs: true, savedAt: "2026-12-01T00:00:00Z" }]]);
    const flow = site("signIn", store, { typed: "Their-Own-Pass-9", keep: "keep" });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Sign in to start filling"));
      flow.signInByHand();
      await until(() => store.get(HOST)?.password === "Their-Own-Pass-9");
      expect(flow.asked).toEqual(["acme"]);
      expect(store.get(HOST)).toMatchObject({ email: "avery@example.com", theirs: true, created: false });
    } finally { flow.close(); }
    await flow.result;

    const again = site("signIn", store);
    try {
      again.load();
      await until(() => again.requests.some((request) => request.do === "signIn"));
      expect(again.requests).toContainEqual({ do: "fill", email: "avery@example.com", password: "Their-Own-Pass-9" });
    } finally { again.close(); }
    await again.result;
  }, 20_000);

  test("Don't ask again keeps no password and isn't asked again", async () => {
    const store = new Map<string, SavedWorkdayAccount>();
    const flow = site("signIn", store, { typed: "Their-Own-Pass-9", keep: "never", stuckBox: true });
    try {
      flow.load();
      // Create Account first, then Sign In by hand.
      await until(() => flow.statuses.includes("Tick the box and Pinkslip makes your account"));
      flow.goToSignIn();
      await until(() => flow.statuses.includes("Sign in to start filling"));
      flow.signInByHand();
      await until(() => store.get(HOST)?.declined === true);
      expect(store.get(HOST)).toMatchObject({ password: "", theirs: true });
    } finally { flow.close(); }
    await flow.result;

    const again = site("signIn", store, { typed: "Their-Own-Pass-9", keep: "keep" });
    try {
      again.load();
      await until(() => again.statuses.includes("Sign in to start filling"));
      again.signInByHand();
      await new Promise((resolve) => setTimeout(resolve, 2_300));
      expect(again.asked).toEqual([]);
      expect(store.get(HOST)?.password).toBe("");
    } finally { again.close(); }
    await again.result;
  }, 20_000);

  test("going to Sign In by hand is respected, and remembered as their own account", async () => {
    const store = new Map<string, SavedWorkdayAccount>();
    const flow = site("create", store, { stuckBox: true });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Tick the box and Pinkslip makes your account"));
      flow.goToSignIn();
      await until(() => flow.statuses.includes("Sign in to start filling"));
      expect(flow.page).toBe("signIn");
      flow.signInByHand();
      await until(() => store.get(HOST)?.theirs === true);
      expect(store.get(HOST)).toMatchObject({ email: "avery@example.com", password: "", created: false });
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("Not now keeps no password and asks again next time", async () => {
    const store = new Map<string, SavedWorkdayAccount>([[HOST, { email: "avery@example.com", password: "", created: false, theirs: true, savedAt: "2026-12-01T00:00:00Z" }]]);
    const flow = site("signIn", store, { typed: "Their-Own-Pass-9", keep: "later" });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Sign in to start filling"));
      flow.signInByHand();
      await until(() => flow.asked.length === 1);
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(store.get(HOST)).toMatchObject({ password: "", theirs: true });
      expect(store.get(HOST)?.declined).toBeUndefined();
    } finally { flow.close(); }
    await flow.result;

    const again = site("signIn", store, { typed: "Their-Own-Pass-9", keep: "keep" });
    try {
      again.load();
      await until(() => again.statuses.includes("Sign in to start filling"));
      again.signInByHand();
      await until(() => store.get(HOST)?.password === "Their-Own-Pass-9");
      expect(again.asked).toEqual(["acme"]);
    } finally { again.close(); }
    await again.result;
  }, 20_000);

  test("a wrong password typed before Forgot Password isn't offered; the one that works is (NVIDIA, 2026-12-08)", async () => {
    const store = new Map<string, SavedWorkdayAccount>([[HOST, { email: "avery@example.com", password: "", created: false, theirs: true, savedAt: "2026-12-01T00:00:00Z" }]]);
    const flow = site("signIn", store, { typed: "Wrong-Guess-1", keep: "keep" });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Sign in to start filling"));
      flow.forgotPassword();
      await new Promise((resolve) => setTimeout(resolve, 2_300));
      expect(flow.asked).toEqual([]);
      flow.goToSignIn();
      flow.type("New-Pass-2");
      await new Promise((resolve) => setTimeout(resolve, 2_300));
      flow.signInByHand();
      await until(() => store.get(HOST)?.password === "New-Pass-2");
      expect(flow.asked).toEqual(["acme"]);
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("Pinkslip's own password that Workday turns down goes once they sign in by hand (Boston Dynamics, 2026-12-08)", async () => {
    const store = new Map<string, SavedWorkdayAccount>([[HOST, { email: "avery@example.com", password: "Made-Password-1", created: true, savedAt: "2026-12-01T00:00:00Z" }]]);
    const flow = site("signIn", store, { refuse: true, typed: "Their-Own-Pass-9", keep: "later" });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Sign in by hand"));
      expect(flow.requests.filter((request) => request.do === "signIn")).toHaveLength(1);
      await new Promise((resolve) => setTimeout(resolve, 2_300));
      expect(flow.requests.filter((request) => request.do === "signIn")).toHaveLength(1);
      flow.signInByHand();
      await until(() => store.get(HOST)?.password === "");
      expect(store.get(HOST)).toMatchObject({ created: false, theirs: true });
      expect(flow.asked).toEqual(["acme"]);
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);
});
