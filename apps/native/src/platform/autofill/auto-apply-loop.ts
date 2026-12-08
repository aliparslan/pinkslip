import type { ApiClient } from "@pinkslip/core/api";
import { SELF_IDENTIFICATION, type ApplyPlan, type FillStep, type FormControl } from "@pinkslip/domain/application-form";
import { ADD_ENTRIES_FUNCTION, FILL_FORM_FUNCTION, READ_DROPDOWNS_BODY, READ_FORM_BODY, READ_WORKDAY_FORM_BODY, NEXT_PAGE_BODY, SNAPSHOT_MENU_FUNCTION, SUBMIT_FORM_BODY, WORKDAY_ACCOUNT_FUNCTION } from "./scripts.generated";
import { isSignInProvider, isWorkdayUrl, workdayHost } from "./workday";

/** Seconds the person has to cancel before Submit is pressed for them. */
const SUBMIT_COUNTDOWN_SECONDS = 3;

/** The in-app browser as the loop sees it (ApplicationBrowser.tsx). */
export interface ApplicationBrowserSession {
  open(url: string, events: { onNavigating: () => void; onLoaded: (url: string) => void; onRefill: () => void; onFinished: () => void }): Promise<() => void>;
  /** Runs `body` as an async function in the form page; it returns a string. */
  run(body: string): Promise<string>;
  setStatus(text: string): Promise<void>;
  /** Shows "Sending in …" (or "Next page in …" for Workday's Save and
   * Continue) with Cancel before it's pressed for the person: true once the
   * count runs out, false if they cancelled. */
  confirmSubmit?(seconds: number, what?: "submit" | "next"): Promise<boolean>;
  /** The same moments as numbers, for the fill bar (Paper "2 · The in-app
   * browser and fill bar"): how far filling has got, then the form as it
   * stands, which fields Pinkslip filled and which still need you. */
  setProgress?(progress: FillProgress | null): Promise<void>;
}

/** A required field still empty: what the arrows and the answers strip (2.3) work with. */
export interface FormBlank { ref: string; label: string; kind: FormControl["kind"] }

export type FillProgress =
  /** Working on its own: reading a page, signing in, moving on. */
  | { phase: "busy"; title: string }
  | { phase: "filling"; done: number; of: number }
  /** `next`: a page of a multi-page application with more after it. */
  | { phase: "form"; filled: number; total: number; open: string[]; byPinkslip: string[]; blanks: FormBlank[]; next?: boolean }
  | { phase: "applied" };

interface PageRead { submitted: boolean; controls: FormControl[]; step?: string | null }
type FillOutcome = "filled" | "missing" | "no_match" | "failed";
interface FillReport { outcomes: Record<string, FillOutcome> }
/** Workday's account pages as autofill/workday-account.ts reads them. */
interface AccountPage { page: "create" | "signIn" | "choose" | "verify" | "none"; applying?: boolean; agreed: boolean; email: string; error: string; pressed: boolean; typed?: { email: string; password: string } }
interface SubmitReport { status: "submitted" | "captcha" | "invalid" | "no_button" | "code" | "unknown"; errors: string[]; url: string }

export type AutoApplyResult = "submitted" | "closed";
export interface AutoApplyOptions {
  jobId: string;
  url: string;
  autoSubmit: boolean;
  /** Read Workday's dropdowns and fill each of its pages (Kit, off by default). */
  workdayPages?: boolean;
  /** Claude answers each page (Kit, off by default). */
  answerer?: "haiku";
  onSubmitted?: () => void;
  /** Makes and signs in to Workday accounts for the person (with workdayPages). */
  workdayAccount?: WorkdayAccounts;
  /** Whose application this is: "NVIDIA", for a kept sign-in's name. */
  company?: string;
  /** Its website, for the kept sign-in's logo. */
  companyDomain?: string;
}

/** A Workday account on one site, kept in the phone's Keychain. */
export interface SavedWorkdayAccount {
  email: string;
  /** Pinkslip's own, or theirs once they chose to keep it; "" when neither. */
  password: string;
  /** Workday took it; until then it's the password being offered. */
  created: boolean;
  /** An account they made themselves, so Create Account isn't offered
   * again. Signing in is theirs unless they kept its password. */
  theirs?: boolean;
  /** They said Don't ask again to keeping its password. */
  declined?: boolean;
  /** The company it's for, as the application named it. */
  company?: string;
  /** Its website, for the logo. */
  domain?: string;
  savedAt: string;
}
export interface WorkdayAccounts {
  /** The email accounts are made with: the resume's. */
  email(): Promise<string | null>;
  newPassword(): string;
  get(host: string): Promise<SavedWorkdayAccount | null>;
  save(host: string, account: SavedWorkdayAccount): Promise<void>;
  /** Workday's "verify your email" link, once forwarded mail brought it. */
  verifyLink?(host: string): Promise<string | null>;
  /** Asks whether to keep a password they typed for this company: now,
   * another time, or never. */
  offerSave?(company: string): Promise<"keep" | "later" | "never">;
}
export interface ResumeUpload { name: string; base64: string }

const isEmpty = (control: FormControl) =>
  control.value === null || (Array.isArray(control.value) ? control.value.length === 0 : control.value.trim() === "");
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${ms / 1000}s`)), ms);
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (error: unknown) => { clearTimeout(timer); reject(error); });
  });
}

/**
 * The ported auto-apply loop: after a page loads or its form appears, it reads
 * the form, asks the API how to answer it, fills one field at a time, rereads
 * what's still required, and (when allowed) submits. Navigation and dismissal
 * invalidate pending work. Questions
 * it can't answer stay for the person, and what they choose or correct is
 * saved for next time. The page never sees the Pinkslip session: the app
 * talks to the API and only hands the page fill instructions.
 */
export function runAutoApply(api: Pick<ApiClient, "apply">, browser: ApplicationBrowserSession, options: AutoApplyOptions,
  resumeForUpload: () => Promise<ResumeUpload | null>): Promise<AutoApplyResult> {
  return new Promise((resolve, reject) => {
    let running = false;
    let again = false;
    let submitted = false;
    let closed = false;
    let loaded = false;
    let revision = 0;
    let stop: (() => void) | null = null;
    let watchTimer: ReturnType<typeof setTimeout> | null = null;
    let shownOpen = -1;
    let formShown = false;
    let watched = new Map<string, string>();
    const learned = new Map<string, string>();
    /** Fields Pinkslip filled on this page, for the soft pink they're shown in. */
    let byPinkslip = new Set<string>();
    // Neither a stuck resume read nor a stuck plan may hold a pass open:
    // Fill again only queues behind a running one.
    const resumeFile = within(resumeForUpload(), 15_000).catch(() => null);
    const isCurrent = (expected: number) => !closed && loaded && revision === expected;
    const readsWorkday = options.workdayPages === true && isWorkdayUrl(options.url);
    const read = async () => JSON.parse(await within(browser.run(readsWorkday ? READ_WORKDAY_FORM_BODY : READ_FORM_BODY), 20_000)) as PageRead;
    const where = (url: string) => { try { const parsed = new URL(url); return `${parsed.host}${parsed.pathname}`; } catch { return ""; } };
    const host = where(options.url).split("/")[0];
    let page = "";
    /** The page of a multi-page application that's showing (Workday's). */
    let step: string | null = null;
    /** Workday pages whose missing job and school entries were added. */
    const entriesAdded = new Set<string>();
    /** On Google's or LinkedIn's own sign-in page, which is never filled. */
    let signingIn = false;
    /** On a plain http page, where what's typed can be read on its way.
     * Nothing is filled there, on its own or from Fill again. */
    let unprotected = false;
    // Submit stays the person's on Workday; Save and
    // Continue is pressed once a page has nothing left for them (owner,
    // 2026-12-07: not moving through the pages was the biggest flaw).
    const autoSubmit = options.autoSubmit && !isWorkdayUrl(options.url);
    /** Workday menus already kept as markup, by label, once each per run. */
    const snapped = new Set<string>();
    /** Workday pages Save and Continue was pressed on, once each. */
    const advanced = new Set<string>();
    const moreToCome = () => {
      if (!step || / · last$/.test(step)) return false;
      const at = step.match(/(\d+) of (\d+)/);
      return at ? Number(at[1]) < Number(at[2]) : isWorkdayUrl(options.url);
    };
    /** The fields the last pass saw: none of them left means a new page. */
    let passRefs = new Set<string>();
    /** A new page as last seen: it's filled once it looks the same twice, since
     * Workday draws a page after its step changes (CrowdStrike, 2026-12-07:
     * pages filled nothing until Fill again). */
    let settling = "";
    const tell = (fields: Record<string, unknown>) => void api.apply.report({ host, page: step ? `${step}: ${page}` : page, ...fields }).catch(() => undefined);

    // Hands-free Workday accounts, the "I agree" box included.
    const accounts = readsWorkday ? options.workdayAccount : undefined;
    const tenant = workdayHost(options.url);
    /** Each account step once per page load. */
    let accountSteps = { revision: -1, filled: false, pressed: false, chose: false };
    let toCreateTried = false;
    /** Filled into Create Account; kept as made once Workday moves on. */
    let offered: SavedWorkdayAccount | null = null;
    let creating: SavedWorkdayAccount | null = null;
    let verifyAskedAt = 0;
    /** Left to sign in by hand, with the email last seen in the box. */
    let byHand: string | null = null;
    /** What they typed into Sign In, offered for keeping once it worked. */
    let typed: { email: string; password: string } | null = null;
    /** A kept password Workday turned down here: not tried again. */
    let refused: string | null = null;
    const company = options.company?.trim() || (tenant?.split(".")[0] ?? "");
    const domain = options.companyDomain?.trim() || undefined;
    let accountSaid = "";
    const accountRun = async (request: Record<string, unknown>) =>
      JSON.parse(await within(browser.run(`return JSON.stringify(await (${WORKDAY_ACCOUNT_FUNCTION})(${JSON.stringify(request)}));`), 20_000)) as AccountPage;
    const say = async (text: string, busy = false) => { if (text !== accountSaid) { accountSaid = text; await note(text, busy); } };
    const keepTyped = async () => {
      const seen = await accountRun({ do: "typed" }).catch(() => null);
      if (seen?.typed?.password) typed = seen.typed;
    };
    /** Signs in by itself: a password Pinkslip made, or theirs they kept. */
    const signsIn = (saved: SavedWorkdayAccount) => Boolean(saved.password && (saved.created || saved.theirs));

    const verify = async (expected: number) => {
      await say("Open Workday's email to verify your account");
      if (!accounts?.verifyLink || !tenant || Date.now() - verifyAskedAt < 5_000) return true;
      verifyAskedAt = Date.now();
      const link = await accounts.verifyLink(tenant).catch(() => null);
      if (!link || !isCurrent(expected) || workdayHost(link) !== tenant) return true;
      tell({ stage: "account", step: "verify_link" });
      await browser.run(`location.href = ${JSON.stringify(link)}; return "";`);
      return true;
    };
    /** Workday's Create Account and Sign In pages: true while one is showing. */
    const account = async (expected: number): Promise<boolean> => {
      if (!accounts || !tenant) return false;
      let at = await accountRun({ do: "look" });
      if (!isCurrent(expected)) return true;
      if (accountSteps.revision !== revision) accountSteps = { revision, filled: false, pressed: false, chose: false };
      // Workday took the account once Create Account is gone without a complaint.
      if (creating && at.page !== "create") {
        await accounts.save(tenant, { ...creating, created: true });
        tell({ stage: "account", step: "created" });
        creating = null;
      }
      const theirs = (email: string) => accounts.save(tenant, { email, password: "", created: false, theirs: true, company, domain, savedAt: new Date().toISOString() });
      // Signed in by hand: an account of their own, remembered so the next
      // application here goes straight to Sign In, and its password kept
      // when they say so. Only once the application shows: Forgot Password
      // leaves Sign In too, with a wrong password typed (NVIDIA, 2026-12-08).
      if (byHand !== null && at.page === "none" && at.applying) {
        const email = byHand;
        byHand = null;
        await keepTyped();
        const entered = typed;
        typed = null;
        // A password only offered to Create Account belongs to no account.
        const stored = await accounts.get(tenant);
        const kept = stored?.created || stored?.theirs ? stored : null;
        // Workday turned the kept password down and another one got them in:
        // it's wrong, so it goes whatever they answer, and the account is
        // theirs (Boston Dynamics, 2026-12-08: Not now left Pinkslip's own).
        const wrong = Boolean(kept && refused && kept.password === refused && entered?.password && entered.password !== kept.password);
        refused = null;
        const login = entered?.email.trim().toLowerCase() || kept?.email || email;
        const asking = Boolean(entered?.password && login && entered.password !== kept?.password && !kept?.declined && accounts.offerSave);
        const answer = asking ? await accounts.offerSave!(company) : null;
        const now = new Date().toISOString();
        const never = answer === "never" ? { declined: true } : {};
        if (answer === "keep" && entered) {
          const made = Boolean(kept?.created) && !wrong;
          await accounts.save(tenant, { email: login, password: entered.password, created: made, theirs: !made, company: kept?.company ?? company, domain: kept?.domain ?? domain, savedAt: now });
          tell({ stage: "account", step: "kept" });
        } else if (kept) {
          if (wrong || answer === "never") await accounts.save(tenant, { ...kept, ...(wrong ? { password: "", created: false, theirs: true } : {}), ...never });
        } else if (login) {
          await accounts.save(tenant, { email: login, password: "", created: false, theirs: true, company, domain, savedAt: now, ...never });
          tell({ stage: "account", step: "theirs" });
        }
      }
      // Off Sign In or Create Account: what's next is read, not "Signing in…".
      if (at.page === "none") { if (accountSaid) { accountSaid = ""; await note("Reading…", true); } return false; }
      if (at.page === "verify") return verify(expected);
      const saved = await accounts.get(tenant);
      if (!isCurrent(expected)) return true;

      // Google, LinkedIn or email (NVIDIA): email leads to Workday's own
      // forms. An account of their own may be Google's, so that's theirs.
      if (at.page === "choose") {
        if ((saved?.theirs && !saved.password) || accountSteps.chose) { await say("Sign in to start filling"); return true; }
        accountSteps.chose = true;
        at = await accountRun({ do: "withEmail" });
        if (!isCurrent(expected) || (at.page !== "signIn" && at.page !== "create")) return true;
      }

      if (at.page === "signIn") {
        if (saved && signsIn(saved) && saved.password !== refused) {
          // A password changed since: theirs to type, and to keep again.
          if (accountSteps.pressed) {
            if (at.error) { refused = saved.password; byHand = at.email || saved.email; await keepTyped(); await say("Sign in by hand"); }
            return true;
          }
          accountSteps.pressed = true;
          await say("Signing in…", true);
          await accountRun({ do: "fill", email: saved.email, password: saved.password });
          if (!isCurrent(expected)) return true;
          await accountRun({ do: "signIn" });
          tell({ stage: "account", step: "sign_in" });
          return true;
        }
        if (saved?.theirs || saved?.created || toCreateTried) {
          // An account of their own here, or a kept password Workday turned
          // down: the email is filled, the password is theirs.
          const email = saved?.email || await accounts.email();
          if (email && !accountSteps.filled && !at.email && isCurrent(expected)) {
            accountSteps.filled = true;
            at = await accountRun({ do: "fill", email, password: "" });
          }
          byHand = at.email || email || "";
          await keepTyped();
          await say(refused ? "Sign in by hand" : "Sign in to start filling");
          return true;
        }
        toCreateTried = true;
        at = await accountRun({ do: "toCreate" });
        if (!isCurrent(expected) || at.page !== "create") return true;
      }

      // Create Account. Seen once, a later Sign In is theirs to choose.
      toCreateTried = true;
      if (saved?.created || saved?.theirs) {
        await accountRun({ do: "toSignIn" });
        return true;
      }
      if (at.error) {
        creating = null;
        toCreateTried = true;
        if (!/already|exist|in use|registered/i.test(at.error)) { await say("Check the page, then Create Account"); return true; }
        // Workday already knows this email: theirs from now on, and on to Sign In.
        if (offered) await theirs(offered.email);
        tell({ stage: "account", step: "exists" });
        await say("You have an account here. Sign in.");
        await accountRun({ do: "toSignIn" });
        return true;
      }
      if (!accountSteps.filled) {
        const email = saved?.email ?? await accounts.email();
        if (!isCurrent(expected)) return true;
        if (!email) { await say("Add your email to your resume, or fill this in"); return true; }
        offered = saved ?? { email, password: accounts.newPassword(), created: false, company, domain, savedAt: new Date().toISOString() };
        // In the Keychain before Workday sees it, so no account is made without its password.
        if (offered !== saved) await accounts.save(tenant, offered);
        at = await accountRun({ do: "fill", email: offered.email, password: offered.password });
        if (!isCurrent(expected)) return true;
        accountSteps.filled = true;
      }
      if (!at.agreed) at = await accountRun({ do: "agree" });
      if (!isCurrent(expected)) return true;
      if (!at.agreed) { await say("Tick the box and Pinkslip makes your account"); return true; }
      if (accountSteps.pressed || !offered) return true;
      accountSteps.pressed = true;
      creating = offered;
      await say("Making your account…", true);
      at = await accountRun({ do: "create" });
      if (!at.pressed) { creating = null; accountSteps.pressed = false; }
      tell({ stage: "account", step: "create" });
      return true;
    };

    const progress = (update: FillProgress | null) => browser.setProgress?.(update).catch(() => undefined);
    /** Says something in place of the last page's tally, with a spinner while
     * Pinkslip works on its own. */
    async function note(text: string, busy = false) {
      await progress(busy ? { phase: "busy", title: text } : null);
      await browser.setStatus(text);
    }
    // Counted: what's required and what holds an answer. An optional box
    // left empty (Phone Extension, Twitter) isn't a question to answer.
    const tally = (controls: FormControl[]): FillProgress => ({
      phase: "form",
      total: controls.filter((control) => control.required || !isEmpty(control)).length,
      filled: controls.filter((control) => !isEmpty(control)).length,
      open: controls.filter((control) => control.required && isEmpty(control)).map((control) => control.ref),
      byPinkslip: controls.filter((control) => byPinkslip.has(control.ref) && !isEmpty(control)).map((control) => control.ref),
      blanks: controls.filter((control) => control.required && isEmpty(control))
        .map((control) => ({ ref: control.ref, label: control.label, kind: control.kind })),
      ...(moreToCome() ? { next: true } : {}),
    });

    const fill = async (steps: FillStep[], resume: Awaited<typeof resumeFile>, expected: number) => {
      const outcomes: FillReport["outcomes"] = {};
      const errors: Record<string, string> = {};
      for (const [index, step] of steps.entries()) {
        if (!isCurrent(expected)) break;
        await progress({ phase: "filling", done: index, of: steps.length });
        try {
          const request = { steps: [step], resume: step.kind === "file" ? resume : null };
          const report = JSON.parse(await within(browser.run(`return JSON.stringify(await (${FILL_FORM_FUNCTION})(${JSON.stringify(request)}));`), 30_000)) as FillReport;
          Object.assign(outcomes, report.outcomes);
          for (const [ref, outcome] of Object.entries(report.outcomes)) if (outcome === "filled") byPinkslip.add(ref);
        } catch (error) {
          outcomes[step.ref] = "failed";
          errors[step.ref] = message(error);
        }
      }
      return { outcomes, errors };
    };
    const learnFrom = async (controls: FormControl[]) => {
      const fresh: FormControl[] = [];
      for (const control of controls) {
        const expected = watched.get(control.ref);
        // A date belongs to its own row or application, so it isn't kept.
        if (expected === undefined || isEmpty(control) || control.kind === "date") continue;
        const value = JSON.stringify(control.value);
        if (value === expected || value === learned.get(control.ref)) continue;
        learned.set(control.ref, value);
        fresh.push(control);
      }
      if (fresh.length > 0) await api.apply.learn(fresh).catch(() => undefined);
    };
    const applied = async (expected: number) => {
      if (!isCurrent(expected) || submitted) return;
      submitted = true;
      await progress({ phase: "applied" });
      await browser.setStatus("Applied");
      if (isCurrent(expected)) options.onSubmitted?.();
    };
    const showOpen = async (open: number) => {
      if (open === shownOpen) return;
      shownOpen = open;
      await browser.setStatus(open === 0 ? (moreToCome() ? "Ready for the next page" : "Ready to submit") : open === 1 ? "1 question needs you" : `${open} questions need you`);
    };
    const watch = async () => {
      if (closed) return;
      if (!running && !submitted && loaded && !signingIn && !unprotected) {
        const expected = revision;
        try {
          running = true;
          let onAccount = false;
          try { onAccount = await account(expected); } finally {
            running = false;
            if (again) { again = false; if (!closed) void pass(); }
          }
          if (!onAccount) {
            const { submitted: done, controls, step: showing } = await read();
            if (!running && isCurrent(expected)) {
              if (done) { tell({ stage: "submitted", by: "user" }); await applied(expected); }
              else if ((showing && showing !== step) || (formShown && controls.length === 0)
                || (passRefs.size > 0 && !controls.some((control) => passRefs.has(control.ref)))) {
                const seen = `${showing}|${controls.map((control) => control.ref).join(",")}`;
                // Gone from the page the tally was for, Workday's loading
                // screen included: say so while the new page settles.
                if (seen !== settling) { settling = seen; await note("Reading…", true); }
                else if (controls.length > 0 || (showing && showing !== step) || !readsWorkday) {
                  settling = "";
                  watched = new Map(); learned.clear(); byPinkslip = new Set();
                  await pass();
                }
              }
              else if (!formShown && controls.length > 0) await pass();
              else if (formShown) {
                await learnFrom(controls);
                if (isCurrent(expected)) {
                  await progress(tally(controls));
                  await showOpen(controls.filter((control) => control.required && isEmpty(control)).length);
                }
              }
            }
          }
        } catch {
          // Mid-navigation; the next look will do.
        }
      }
      if (!closed) watchTimer = setTimeout(() => void watch(), 2_000);
    };
    const pass = async () => {
      if (closed || !loaded || submitted) return;
      if (signingIn) { await note("Sign in to start filling").catch(() => undefined); return; }
      if (unprotected) { await note("This page isn't secure. Fill it by hand.").catch(() => undefined); return; }
      if (running) { again = true; return; }
      running = true;
      const expected = revision;
      let phase = "read";
      let filled: Awaited<ReturnType<typeof fill>> | null = null;
      let fillMs = 0;
      try {
        phase = "account";
        if (await account(expected)) return;
        phase = "read";
        accountSaid = "";
        await note("Reading…", true);
        const first = await read();
        if (!isCurrent(expected)) return;
        if (first.submitted) { tell({ stage: "submitted", by: "user" }); await applied(expected); return; }
        step = first.step ?? step;
        let controls = first.controls;
        // A Workday page with nothing to answer is its Review page.
        if (controls.length === 0) {
          formShown = false;
          passRefs = new Set();
          tell({ stage: "empty" });
          await note(readsWorkday && step ? (moreToCome() ? "Check the page, then Save and Continue" : "Check your application, then Submit")
            : readsWorkday ? "Sign in to start filling" : "Open the application form to fill it");
          return;
        }
        formShown = true;
        await learnFrom(controls);
        if (!isCurrent(expected)) return;
        // Workday's lists exist only while open, menus with levels included.
        if (readsWorkday && controls.some((control) => (control.kind === "select" || control.kind === "combobox") && control.options.length === 0 && isEmpty(control))) {
          await within(browser.run(READ_DROPDOWNS_BODY), 25_000).catch(() => undefined);
          if (!isCurrent(expected)) return;
          controls = (await read()).controls;
          if (!isCurrent(expected)) return;
        }
        phase = "plan";
        shownOpen = -1;
        await note("Filling…", true);
        const answering = options.answerer ? { answerer: options.answerer } : {};
        let plan: ApplyPlan = await within(api.apply.plan(options.jobId, controls, answering), 30_000);
        if (!isCurrent(expected)) return;
        // One Workday entry per job and degree on the resume: add the rest
        // once per page, then read and plan it again.
        if (readsWorkday && plan.entries?.length && !entriesAdded.has(step ?? "")) {
          entriesAdded.add(step ?? "");
          const added = Number(await within(browser.run(`return String(await (${ADD_ENTRIES_FUNCTION})(${JSON.stringify(plan.entries)}));`), 25_000).catch(() => "0"));
          if (!isCurrent(expected)) return;
          if (added > 0) {
            // A read stamps the new dropdowns, so their options can be learned.
            await read();
            if (!isCurrent(expected)) return;
            await within(browser.run(READ_DROPDOWNS_BODY), 25_000).catch(() => undefined);
            if (!isCurrent(expected)) return;
            controls = (await read()).controls;
            if (!isCurrent(expected)) return;
            plan = await within(api.apply.plan(options.jobId, controls, answering), 30_000);
            if (!isCurrent(expected)) return;
          }
        }
        const byRef = new Map(controls.map((control) => [control.ref, control]));
        watched = new Map([
          ...plan.needs.map((need) => [need.ref, ""] as const),
          ...plan.inferred.filter((guess) => !["checkbox", "checkboxes"].includes(byRef.get(guess.ref)?.kind ?? ""))
            .map((guess) => [guess.ref, JSON.stringify(guess.answer)] as const),
        ]);
        phase = "fill";
        const resume = await resumeFile;
        if (!isCurrent(expected)) return;
        const started = Date.now();
        filled = await fill(plan.steps, resume, expected);
        if (!isCurrent(expected)) return;
        fillMs = Date.now() - started;
        // A Workday menu that didn't fill is kept as markup to build against
        // (Blue Origin's School search, 2026-12-07); only an admin's is kept.
        if (readsWorkday) {
          for (const [ref, outcome] of Object.entries(filled.outcomes)) {
            const control = byRef.get(ref);
            const label = control?.label.replace(/\d+/, "#") ?? "";
            if (outcome === "filled" || control?.kind !== "combobox" || snapped.has(label)) continue;
            snapped.add(label);
            const raw = await within(browser.run(`return await (${SNAPSHOT_MENU_FUNCTION})(${JSON.stringify(ref)});`), 8_000).catch(() => "");
            if (!isCurrent(expected)) return;
            const shot = (() => { try { return JSON.parse(raw) as { found?: boolean; closed?: string; field?: string; popup?: string; rows?: number }; } catch { return null; } })();
            if (shot?.found) {
              void api.apply.menu({ host, label: control.label, closed: shot.closed ?? "", field: shot.field ?? "", popup: shot.popup ?? "", rows: shot.rows ?? 0 })
                .catch(() => undefined);
            }
          }
        }
        phase = "reread";
        const before = new Map(controls.map((control) => [control.ref, control]));
        let after = await read();
        if (!isCurrent(expected)) return;
        // Workday shows a pick from its search a moment later (Blue Origin's
        // School, 2026-12-08): one just filled isn't open until it settles.
        const showingLate = () => after.controls.some((control) => control.required && isEmpty(control) && filled?.outcomes[control.ref] === "filled");
        for (let waited = 0; waited < 3_000 && showingLate(); waited += 500) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          if (!isCurrent(expected)) return;
          after = await read();
          if (!isCurrent(expected)) return;
        }
        controls = after.controls;
        step = after.step ?? step;
        passRefs = new Set(controls.map((control) => control.ref));
        // Optional, so never asked for, but what the person picks for these
        // is kept: next time the form answers them.
        for (const control of controls) {
          if (SELF_IDENTIFICATION.test(control.label) && isEmpty(control) && !watched.has(control.ref)) watched.set(control.ref, "");
        }
        const open = controls.filter((control) => control.required && isEmpty(control));
        await progress(tally(controls));
        tell({
          stage: "filled", controls: controls.length, steps: plan.steps.length, needs: plan.needs.length, resume: resume !== null, fill_ms: fillMs,
          outcomes: filled.outcomes, open_required: open.map((control) => `${control.kind}: ${control.label}`),
          failed: Object.entries(filled.outcomes).filter(([, outcome]) => outcome !== "filled")
            .map(([ref, outcome]) => `${before.get(ref)?.kind}: ${before.get(ref)?.label}: ${outcome}${filled?.errors[ref] ? ` (${filled.errors[ref]})` : ""}`),
        });
        phase = "submit";
        if (open.length === 0 && readsWorkday && moreToCome() && step && !advanced.has(step)) {
          advanced.add(step);
          if (browser.confirmSubmit && !(await browser.confirmSubmit(SUBMIT_COUNTDOWN_SECONDS, "next"))) { await showOpen(0); return; }
          if (!isCurrent(expected)) return;
          await note("Next page…", true);
          const pressed = await within(browser.run(NEXT_PAGE_BODY), 10_000);
          tell({ stage: "next_page", pressed });
          if (pressed !== "pressed") { await showOpen(0); return; }
          // Gone as Workday loads the next page; still here after a few
          // seconds, Workday wants something on this one.
          for (let waited = 0; waited < 4_000; waited += 500) {
            await new Promise((resolve) => setTimeout(resolve, 500));
            if (!isCurrent(expected)) return;
            const now = await read().catch(() => null);
            if (!isCurrent(expected)) return;
            if (!now || now.submitted || now.step !== step || now.controls.length === 0) { await note("Reading…", true); return; }
          }
          shownOpen = 0;
          await note("Check the page, then Save and Continue");
          return;
        }
        if (open.length > 0 || !autoSubmit) { await showOpen(open.length); return; }
        // A moment to look before it goes (owner, 2026-12-06); Cancel leaves Submit to them.
        if (browser.confirmSubmit && !(await browser.confirmSubmit(SUBMIT_COUNTDOWN_SECONDS))) { await showOpen(0); return; }
        if (!isCurrent(expected)) return;
        await note("Submitting…", true);
        const report = JSON.parse(await within(browser.run(SUBMIT_FORM_BODY), 30_000)) as SubmitReport;
        if (!isCurrent(expected)) return;
        if (report.status === "submitted") { tell({ stage: "submitted", by: "app" }); await applied(expected); }
        else if (report.status === "captcha") await note("Finish the check, then submit");
        else if (report.status === "invalid") await note(`${report.errors.length || "Some"} fields need you`);
        else if (report.status === "code") await note("Enter the code they emailed you");
        else await note("Check the form, then submit");
      } catch (error) {
        if (!isCurrent(expected)) return;
        tell({ stage: "error", phase, fill_ms: fillMs, outcomes: filled?.outcomes ?? {}, failed: [message(error)] });
        await note("Fill by hand, or tap Fill").catch(() => undefined);
      } finally {
        running = false;
        if (again) { again = false; if (!closed) void pass(); }
      }
    };

    browser.open(options.url, {
      onNavigating: () => { loaded = false; revision += 1; watched = new Map(); learned.clear(); byPinkslip = new Set(); formShown = false; },
      onLoaded: (url) => {
        if (closed) return;
        loaded = true; revision += 1; page = where(url); watched = new Map(); learned.clear(); byPinkslip = new Set(); formShown = false; passRefs = new Set(); settling = "";
        signingIn = isSignInProvider(url);
        unprotected = /^http:\/\//i.test(url);
        void pass();
      },
      // Fill again (owner, 2026-11-04: it did nothing). The form is on
      // screen, so a load that never said it finished (a cancelled
      // navigation) doesn't stop it.
      onRefill: () => {
        if (closed) return;
        if (!loaded) { loaded = true; revision += 1; }
        void pass();
      },
      onFinished: () => {
        if (closed) return;
        closed = true;
        revision += 1;
        if (watchTimer) clearTimeout(watchTimer);
        stop?.();
        resolve(submitted ? "submitted" : "closed");
      },
    }).then((cleanup) => { if (closed) cleanup(); else { stop = cleanup; void watch(); } }, reject);
  });
}
