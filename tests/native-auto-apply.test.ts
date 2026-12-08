import { describe, expect, test } from "bun:test";
import { createApiClient } from "../packages/core/src/api";
import type { ApplyPlan, FormControl } from "../shared/application-form";
import { runAutoApply, type ApplicationBrowserSession, type FillProgress } from "../apps/native/src/platform/autofill/auto-apply-loop";
import { NEXT_PAGE_BODY, READ_DROPDOWNS_BODY, READ_FORM_BODY, READ_WORKDAY_FORM_BODY, SNAPSHOT_MENU_FUNCTION, SUBMIT_FORM_BODY } from "../apps/native/src/platform/autofill/scripts.generated";
import { assistedStartUrl, makePassword, workdayHost } from "../apps/native/src/platform/autofill/workday";

const email = (): FormControl => ({ ref: "email", kind: "email", label: "Email", required: true, options: [], searchable: false, value: null });
const plan: ApplyPlan = { steps: [{ ref: "email", kind: "email", value: "avery@example.com" }], needs: [], inferred: [] };
const deferred = <T>() => Promise.withResolvers<T>();
const WORKDAY = "https://nvidia.wd5.myworkdayjobs.com/site/job/place/title/apply/applyManually";
async function until(condition: () => boolean) {
  const deadline = Date.now() + 12_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Application flow did not reach the expected state");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function harness(options: { autoSubmit?: boolean; countdown?: boolean[]; delayed?: boolean; planning?: () => Promise<ApplyPlan>; url?: string; step?: string; controls?: FormControl[]; workdayPages?: boolean; outcomes?: Record<string, string>; lag?: number } = {}) {
  let events: Parameters<ApplicationBrowserSession["open"]>[1];
  let controls = options.controls ?? (options.delayed ? [] : [email()]);
  let step = options.step ?? null;
  let peeks = 0;
  let submitted = false;
  let submittedCalls = 0;
  let fills = 0;
  let submits = 0;
  let plans = 0;
  let reads = 0;
  let nexts = 0;
  let cleaned = false;
  /** Filled refs the page shows only after this many more reads. */
  let late: { refs: string[]; reads: number } = { refs: [], reads: 0 };
  const shown = () => {
    if (late.refs.length === 0 || --late.reads > 0) return;
    controls = controls.map((control) => late.refs.includes(control.ref) ? { ...control, value: "avery@example.com" } : control);
    late = { refs: [], reads: 0 };
  };
  let submitStatus = "submitted";
  const statuses: string[] = [];
  const progress: Array<FillProgress | null> = [];
  const learned: unknown[] = [];
  const menus: Array<{ host: string; label: string; popup: string }> = [];
  let snapshots = 0;
  const countdowns: number[] = [];
  const api = createApiClient({ baseUrl: "https://pinkslip.test/api/v2", fetch: (async (input, init) => {
    const path = String(input);
    if (path.endsWith("/apply/plan")) { plans += 1; return Response.json(await (options.planning?.() ?? Promise.resolve(plan))); }
    if (path.endsWith("/apply/learn")) learned.push(JSON.parse(String(init?.body)));
    if (path.endsWith("/apply/menu")) menus.push(JSON.parse(String(init?.body)));
    return Response.json({});
  }) as typeof fetch });
  const browser: ApplicationBrowserSession = {
    open: async (_url, handlers) => { events = handlers; return () => { cleaned = true; }; },
    setStatus: async (status) => { statuses.push(status); },
    setProgress: async (update) => { progress.push(update); },
    ...(options.countdown ? { confirmSubmit: async (seconds: number) => { countdowns.push(seconds); return options.countdown!.shift() ?? true; } } : {}),
    run: async (body) => {
      if (body === READ_FORM_BODY) { reads += 1; return JSON.stringify({ submitted, controls, step: null }); }
      if (body === READ_WORKDAY_FORM_BODY) { reads += 1; shown(); return JSON.stringify({ submitted, controls, step }); }
      if (body === READ_DROPDOWNS_BODY) { peeks += 1; return ""; }
      if (body === NEXT_PAGE_BODY) { nexts += 1; return "pressed"; }
      if (body.includes(SNAPSHOT_MENU_FUNCTION)) { snapshots += 1; return JSON.stringify({ found: true, closed: "<div/>", field: "<div/>", popup: "<ul role=listbox></ul>", rows: 0 }); }
      if (body === SUBMIT_FORM_BODY) {
        submits += 1;
        submitted = submitStatus === "submitted";
        return JSON.stringify({ status: submitStatus, errors: [], url: "https://jobs.test/confirmation" });
      }
      fills += 1;
      if (options.lag) late = { refs: [...late.refs, ...controls.filter((control) => body.includes(`"ref":"${control.ref}"`)).map((control) => control.ref)], reads: options.lag };
      else controls = controls.map((control) => body.includes(`"ref":"${control.ref}"`) ? { ...control, value: "avery@example.com" } : control);
      return JSON.stringify({ outcomes: options.outcomes ?? { email: "filled" } });
    },
  };
  const result = runAutoApply(api, browser, { jobId: "job-1", url: options.url ?? "https://jobs.test/1", autoSubmit: options.autoSubmit ?? false, workdayPages: options.workdayPages,
    onSubmitted: () => { submittedCalls += 1; } }, async () => null);
  return {
    result, statuses, learned, progress, countdowns, menus,
    get snapshots() { return snapshots; },
    load: (url = "https://jobs.test/1") => events.onLoaded(url),
    navigating: () => events.onNavigating(),
    refill: () => events.onRefill(),
    close: () => events.onFinished(),
    revealForm: () => { controls = [email()]; },
    manualSubmit: () => { submitted = true; controls = []; },
    correctEmail: () => { controls = [{ ...email(), value: "corrected@example.com" }]; },
    setSubmitStatus: (status: string) => { submitStatus = status; },
    showStep: (next: string, shown: FormControl[] = [email()]) => { step = next; controls = shown; },
    setControls: (next: FormControl[]) => { controls = next; },
    get peeks() { return peeks; },
    get fills() { return fills; }, get plans() { return plans; }, get reads() { return reads; }, get nexts() { return nexts; },
    get submits() { return submits; }, get submittedCalls() { return submittedCalls; }, get cleaned() { return cleaned; },
  };
}

describe("native application session", () => {
  test("keeps a self-identification answer the person picks, though it's optional (Blue Origin, 2026-12-07)", async () => {
    const veteran: FormControl = { ref: "vet", kind: "select", label: "Please select the veteran status which most accurately describes your status.",
      required: false, options: ["I am not a Veteran", "I do not wish to Self-Identify"], searchable: false, value: null };
    const twitter: FormControl = { ref: "tw", kind: "text", label: "Twitter", required: false, options: [], searchable: false, value: null };
    const flow = harness({ controls: [email(), veteran, twitter] });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready to submit"));
      flow.setControls([{ ...email(), value: "avery@example.com" }, { ...veteran, value: "I am not a Veteran" }, { ...twitter, value: "@avery" }]);
      await until(() => flow.learned.length > 0);
      const kept = (flow.learned[0] as { controls: FormControl[] }).controls;
      expect(kept.map((control) => control.ref)).toEqual(["vet"]);
    } finally { flow.close(); }
    await flow.result;
  });

  test("keeps a Workday menu it couldn't fill as markup, once (Blue Origin's School, 2026-12-07)", async () => {
    const school = (n: number): FormControl => ({ ref: `s${n}`, kind: "combobox", label: `Education ${n}: School or University`, required: true, options: [], searchable: true, value: null });
    const flow = harness({ url: WORKDAY, workdayPages: true, step: "current step 2 of 4", controls: [school(1), school(2)], outcomes: { s1: "no_match", s2: "no_match" },
      planning: async () => ({ steps: [1, 2].map((n) => ({ ref: `s${n}`, kind: "combobox" as const, value: "University of Virginia", pick: true })), needs: [], inferred: [] }) });
    try {
      flow.load();
      await until(() => flow.menus.length > 0 && flow.statuses.includes("Next page…"));
      expect(flow.snapshots).toBe(1);
      expect(flow.menus).toEqual([expect.objectContaining({ host: "nvidia.wd5.myworkdayjobs.com", label: "Education 1: School or University", popup: "<ul role=listbox></ul>" })]);
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("counts what's required and what's answered, not an optional box left empty", async () => {
    const extension: FormControl = { ref: "ext", kind: "text", label: "Phone Extension", required: false, options: [], searchable: false, value: null };
    const flow = harness({ controls: [email(), extension] });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready to submit"));
      expect(flow.progress.find((update) => update?.phase === "form")).toMatchObject({ filled: 1, total: 1 });
    } finally { flow.close(); }
    await flow.result;
  });

  test("a new Workday page takes the last page's tally down at once and reads", async () => {
    const flow = harness({ url: WORKDAY, workdayPages: true, step: "current step 1 of 3", countdown: [false] });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready for the next page"));
      const firstTally = flow.progress.length;
      // The person pressed Save and Continue themselves.
      flow.showStep("current step 2 of 3");
      await until(() => flow.progress.length > firstTally);
      expect(flow.progress[firstTally]).toEqual({ phase: "busy", title: "Reading…" });
    } finally { flow.close(); }
    await flow.result;
  });

  test("Workday's loading screen and a Review page with no questions aren't counted", async () => {
    const flow = harness({ url: WORKDAY, workdayPages: true, step: "current step 1 of 2", countdown: [false] });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready for the next page"));
      const firstTally = flow.progress.length;
      // The person pressed Save and Continue; Workday shows only its spinner.
      flow.showStep(null as unknown as string, []);
      await until(() => flow.progress.length > firstTally);
      expect(flow.progress[firstTally]).toEqual({ phase: "busy", title: "Reading…" });
      flow.showStep("current step 2 of 2", []);
      await until(() => flow.statuses.includes("Check your application, then Submit"));
      expect(flow.progress.at(-1)).toBeNull();
      expect(flow.progress.slice(firstTally).some((update) => update?.phase === "form")).toBe(false);
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("reports the fill bar's numbers: filling, then the form with what Pinkslip filled", async () => {
    const flow = harness();
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready to submit"));
      expect(flow.progress.slice(0, 3)).toEqual([
        { phase: "busy", title: "Reading…" },
        { phase: "busy", title: "Filling…" },
        { phase: "filling", done: 0, of: 1 },
      ]);
      expect(flow.progress.find((update) => update?.phase === "form")).toEqual({ phase: "form", filled: 1, total: 1, open: [], byPinkslip: ["email"], blanks: [] });
    } finally { flow.close(); }
    await flow.result;
  });

  test("fills each page of a multi-page form as it appears, with no navigation", async () => {
    const flow = harness({ url: WORKDAY, workdayPages: true, step: "current step 1 of 2", countdown: [true] });
    try {
      flow.load();
      // A page with nothing left for the person goes on, after the count.
      await until(() => flow.nexts === 1);
      expect(flow.countdowns).toEqual([3]);
      expect(flow.plans).toBe(1);
      // Workday kept the page: once only, and it says so.
      await until(() => flow.statuses.includes("Check the page, then Save and Continue"));
      flow.showStep("current step 2 of 2");
      await until(() => flow.fills === 2);
      expect(flow.plans).toBe(2);
      // The last page's Submit stays the person's.
      await until(() => flow.statuses.includes("Ready to submit"));
      expect(flow.nexts).toBe(1);
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("waits for a pick Workday shows late before counting it open (Blue Origin's School, 2026-12-08)", async () => {
    const flow = harness({ url: WORKDAY, workdayPages: true, step: "current step 1 of 2", countdown: [true], lag: 3 });
    try {
      flow.load();
      await until(() => flow.nexts === 1);
      expect(flow.progress.filter((update) => update?.phase === "form")[0]).toMatchObject({ filled: 1, total: 1 });
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("a cancelled count leaves Save and Continue to the person", async () => {
    const flow = harness({ url: WORKDAY, workdayPages: true, step: "current step 1 of 2", countdown: [false] });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready for the next page"));
      expect(flow.nexts).toBe(0);
    } finally { flow.close(); }
    await flow.result;
  });

  test("knows a Workday page by its new fields when the progress bar says nothing (CrowdStrike, 2026-12-07)", async () => {
    const flow = harness({ url: WORKDAY, workdayPages: true, step: "Save and Continue" });
    try {
      flow.load();
      await until(() => flow.nexts === 1);
      expect(flow.progress.filter((update) => update?.phase === "form").at(-1)).toMatchObject({ next: true });
      flow.setControls([{ ...email(), ref: "p9" }]);
      await until(() => flow.plans === 2);
      flow.showStep("Review · last");
      await until(() => flow.statuses.includes("Ready to submit"));
    } finally { flow.close(); }
    await flow.result;
  }, 20_000);

  test("leaves a sign-in provider's page alone", async () => {
    const flow = harness({ url: WORKDAY, workdayPages: true });
    try {
      flow.load("https://accounts.google.com/v3/signin/identifier");
      await until(() => flow.statuses.includes("Sign in to start filling"));
      await new Promise((resolve) => setTimeout(resolve, 2_300));
      expect(flow.reads).toBe(0);
      expect(flow.plans).toBe(0);
      flow.load(WORKDAY);
      await until(() => flow.plans === 1);
    } finally { flow.close(); }
    await flow.result;
  });

  test("fills nothing on a plain http page, even from Fill again", async () => {
    const flow = harness();
    try {
      flow.load("http://jobs.test/1");
      await until(() => flow.statuses.includes("This page isn't secure. Fill it by hand."));
      flow.refill();
      await new Promise((resolve) => setTimeout(resolve, 2_300));
      expect([flow.reads, flow.plans, flow.fills]).toEqual([0, 0, 0]);
      flow.load("https://jobs.test/1");
      await until(() => flow.fills === 1);
    } finally { flow.close(); }
    await flow.result;
  });

  test("stays on the first page until Workday's pages are switched on", async () => {
    const flow = harness({ url: WORKDAY, step: "current step 1 of 2" });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready to submit"));
      flow.showStep("current step 2 of 2");
      const reads = flow.reads;
      await until(() => flow.reads > reads + 1);
      expect(flow.plans).toBe(1);
    } finally { flow.close(); }
    await flow.result;
  });

  test("never submits on Workday, even with submitting on", async () => {
    const flow = harness({ autoSubmit: true, url: WORKDAY });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready to submit"));
      expect(flow.fills).toBe(1);
      expect(flow.submits).toBe(0);
    } finally { flow.close(); }
    await flow.result;
  });

  test("opens dropdowns for their options before asking for a plan", async () => {
    const dropdown: FormControl = { ref: "state", kind: "select", label: "State", required: false, options: [], searchable: false, value: null };
    let peeksAtPlan = -1;
    const flow: ReturnType<typeof harness> = harness({ url: WORKDAY, workdayPages: true, controls: [dropdown], planning: async () => { peeksAtPlan = flow.peeks; return { steps: [], needs: [], inferred: [] }; } });
    try {
      flow.load();
      await until(() => flow.plans === 1);
      expect(peeksAtPlan).toBe(1);
    } finally { flow.close(); }
    await flow.result;
  });

  test("doesn't keep a date someone typed as an answer", async () => {
    const date: FormControl = { ref: "from", kind: "date", label: "Work experience: start date month", required: true, options: [], searchable: false, value: null };
    const flow = harness({ controls: [date], planning: async () => ({ steps: [], needs: [{ ref: "from", label: date.label, kind: "date", options: [], required: true }], inferred: [] }) });
    try {
      flow.load();
      await until(() => flow.plans === 1);
      flow.setControls([{ ...date, value: "06" }]);
      const reads = flow.reads;
      await until(() => flow.reads > reads + 1);
      expect(flow.learned).toEqual([]);
    } finally { flow.close(); }
    await flow.result;
  });

  test("fills without submitting when the separate submit gate is off", async () => {
    const flow = harness();
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready to submit"));
      expect(flow.fills).toBe(1);
      expect(flow.submits).toBe(0);
      expect(flow.submittedCalls).toBe(0);
    } finally { flow.close(); }
    expect(await flow.result).toBe("closed");
  });

  test("finds a form that mounts after the initial page read", async () => {
    const flow = harness({ delayed: true });
    try {
      flow.load();
      await until(() => flow.statuses.includes("Open the application form to fill it"));
      flow.revealForm();
      await until(() => flow.fills === 1);
      expect(flow.plans).toBe(1);
      expect(flow.submits).toBe(0);
    } finally { flow.close(); }
    await flow.result;
  });

  test("ignores a plan that returns after the person closes the sheet", async () => {
    const planning = deferred<ApplyPlan>();
    const flow = harness({ autoSubmit: true, planning: () => planning.promise });
    flow.load();
    await until(() => flow.plans === 1);
    flow.close();
    expect(await flow.result).toBe("closed");
    planning.resolve(plan);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(flow.fills).toBe(0);
    expect(flow.submits).toBe(0);
    expect(flow.submittedCalls).toBe(0);
    expect(flow.cleaned).toBe(true);
  });

  test("Fill again fills a form whose load never said it finished", async () => {
    const flow = harness();
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready to submit"));
      // A navigation starts and is cancelled: no load end follows.
      flow.navigating();
      flow.correctEmail();
      flow.refill();
      await until(() => flow.reads >= 3);
      expect(flow.plans).toBe(2);
    } finally { flow.close(); }
    await flow.result;
  });

  test("does not fill or submit a new page using the previous page's plan", async () => {
    const planning = deferred<ApplyPlan>();
    const flow = harness({ autoSubmit: true, planning: () => planning.promise });
    try {
      flow.load();
      await until(() => flow.plans === 1);
      flow.navigating();
      planning.resolve(plan);
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(flow.fills).toBe(0);
      expect(flow.submits).toBe(0);
    } finally { flow.close(); }
    await flow.result;
  });

  test("marks applied once only after confirmed submission", async () => {
    const flow = harness({ autoSubmit: true });
    try {
      flow.load();
      await until(() => flow.submittedCalls === 1);
      flow.refill();
      flow.load();
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(flow.submits).toBe(1);
      expect(flow.submittedCalls).toBe(1);
    } finally { flow.close(); }
    expect(await flow.result).toBe("submitted");
  });

  test("a CAPTCHA or unknown outcome leaves completion with the person", async () => {
    for (const status of ["captcha", "unknown", "invalid"]) {
      const flow = harness({ autoSubmit: true });
      flow.setSubmitStatus(status);
      try {
        flow.load();
        await until(() => flow.statuses.some((value) => /then submit|fields need you/.test(value)));
        expect(flow.submittedCalls).toBe(0);
      } finally { flow.close(); }
      expect(await flow.result).toBe("closed");
    }
  });

  test("counts down before pressing Submit, and Cancel leaves it to the person", async () => {
    const cancelled = harness({ autoSubmit: true, countdown: [false] });
    try {
      cancelled.load();
      await until(() => cancelled.countdowns.length === 1);
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(cancelled.submits).toBe(0);
    } finally { cancelled.close(); }

    const sent = harness({ autoSubmit: true, countdown: [true] });
    try {
      sent.load();
      await until(() => sent.submittedCalls === 1);
      expect(sent.countdowns).toEqual([3]);
      expect(sent.submits).toBe(1);
    } finally { sent.close(); }
  });

  test("recognizes manual completion without an enabled auto-submit gate", async () => {
    const flow = harness();
    try {
      flow.load();
      await until(() => flow.statuses.includes("Ready to submit"));
      flow.manualSubmit();
      await until(() => flow.submittedCalls === 1);
      expect(flow.submits).toBe(0);
    } finally { flow.close(); }
    expect(await flow.result).toBe("submitted");
  });
});

describe("a Workday account Pinkslip makes", () => {
  const random = () => crypto.getRandomValues(new Uint8Array(96));
  test("has the password every Workday site asks for", () => {
    for (let run = 0; run < 500; run += 1) {
      const password = makePassword(random());
      expect(password).toHaveLength(20);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toMatch(/[^A-Za-z0-9]/);
    }
    expect(makePassword(random())).not.toBe(makePassword(random()));
  });
  test("refuses to make one from too little randomness", () => {
    expect(() => makePassword(new Uint8Array(4))).toThrow();
  });
  test("is one per Workday site", () => {
    expect(workdayHost("https://CrowdStrike.wd5.myworkdayjobs.com/crowdstrikecareers/job/x/apply")).toBe("crowdstrike.wd5.myworkdayjobs.com");
    expect(workdayHost("https://evil.test/?u=https://a.wd5.myworkdayjobs.com/")).toBeNull();
  });
});

describe("where assisted apply starts", () => {
  const posting = "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite/job/US-CA-Santa-Clara/Engineer_JR1";
  test("goes straight to Workday's sign-in", () => {
    expect(assistedStartUrl(posting)).toBe(`${posting}/apply/applyManually`);
    expect(assistedStartUrl(`${posting}/?source=x`)).toBe(`${posting}/apply/applyManually?source=x`);
  });
  test("leaves anything else alone", () => {
    expect(assistedStartUrl(`${posting}/apply`)).toBe(`${posting}/apply`);
    expect(assistedStartUrl(`${posting}/apply/autofillWithResume`)).toBe(`${posting}/apply/autofillWithResume`);
    expect(assistedStartUrl("https://boards.greenhouse.io/acme/jobs/1")).toBe("https://boards.greenhouse.io/acme/jobs/1");
  });
  test("isn't fooled by a careers site named apply", () => {
    const ebay = "https://ebay.wd5.myworkdayjobs.com/apply/job/Austin/Engineer_R1";
    expect(assistedStartUrl(ebay)).toBe(`${ebay}/apply/applyManually`);
  });
  test("isn't fooled by a title that starts with Apply", () => {
    const title = "https://kla.wd1.myworkdayjobs.com/Search/job/Milpitas-CA/Applications-Engineer_1";
    expect(assistedStartUrl(title)).toBe(`${title}/apply/applyManually`);
  });
});
