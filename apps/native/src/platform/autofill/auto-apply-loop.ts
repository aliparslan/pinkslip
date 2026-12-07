import type { ApiClient } from "@pinkslip/core/api";
import type { ApplyPlan, FillStep, FormControl } from "@pinkslip/domain/application-form";
import { ADD_ENTRIES_FUNCTION, FILL_FORM_FUNCTION, READ_DROPDOWNS_BODY, READ_FORM_BODY, READ_WORKDAY_FORM_BODY, SUBMIT_FORM_BODY } from "./scripts.generated";
import { isSignInProvider, isWorkdayUrl } from "./workday";

/** Seconds the person has to cancel before Submit is pressed for them. */
const SUBMIT_COUNTDOWN_SECONDS = 3;

/** The in-app browser as the loop sees it (ApplicationBrowser.tsx). */
export interface ApplicationBrowserSession {
  open(url: string, events: { onNavigating: () => void; onLoaded: (url: string) => void; onRefill: () => void; onFinished: () => void }): Promise<() => void>;
  /** Runs `body` as an async function in the form page; it returns a string. */
  run(body: string): Promise<string>;
  setStatus(text: string): Promise<void>;
  /** Shows "Sending in …" with Cancel before Submit is pressed for the person:
   * true once the count runs out, false if they cancelled. */
  confirmSubmit?(seconds: number): Promise<boolean>;
  /** The same moments as numbers, for the fill bar (Paper "2 · The in-app
   * browser and fill bar"): how far filling has got, then the form as it
   * stands, which fields Pinkslip filled and which still need you. */
  setProgress?(progress: FillProgress): Promise<void>;
}

/** A required field still empty: what the arrows and the answers strip (2.3) work with. */
export interface FormBlank { ref: string; label: string; kind: FormControl["kind"] }

export type FillProgress =
  | { phase: "filling"; done: number; of: number }
  | { phase: "form"; filled: number; total: number; open: string[]; byPinkslip: string[]; blanks: FormBlank[] }
  | { phase: "applied" };

interface PageRead { submitted: boolean; controls: FormControl[]; step?: string | null }
type FillOutcome = "filled" | "missing" | "no_match" | "failed";
interface FillReport { outcomes: Record<string, FillOutcome> }
interface SubmitReport { status: "submitted" | "captcha" | "invalid" | "no_button" | "code" | "unknown"; errors: string[]; url: string }

export type AutoApplyResult = "submitted" | "closed";
export interface AutoApplyOptions {
  jobId: string;
  url: string;
  autoSubmit: boolean;
  /** Read Workday's dropdowns and fill each of its pages (Kit, off by default). */
  workdayPages?: boolean;
  onSubmitted?: () => void;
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
    // Save and Continue, the Terms box and Submit stay the person's on Workday.
    const autoSubmit = options.autoSubmit && !isWorkdayUrl(options.url);
    const moreToCome = () => { const at = step?.match(/(\d+) of (\d+)/); return at ? Number(at[1]) < Number(at[2]) : false; };
    const tell = (fields: Record<string, unknown>) => void api.apply.report({ host, page: step ? `${step}: ${page}` : page, ...fields }).catch(() => undefined);

    const progress = (update: FillProgress) => browser.setProgress?.(update).catch(() => undefined);
    const tally = (controls: FormControl[]): FillProgress => ({
      phase: "form",
      total: controls.length,
      filled: controls.filter((control) => !isEmpty(control)).length,
      open: controls.filter((control) => control.required && isEmpty(control)).map((control) => control.ref),
      byPinkslip: controls.filter((control) => byPinkslip.has(control.ref) && !isEmpty(control)).map((control) => control.ref),
      blanks: controls.filter((control) => control.required && isEmpty(control))
        .map((control) => ({ ref: control.ref, label: control.label, kind: control.kind })),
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
          const { submitted: done, controls, step: showing } = await read();
          if (!running && isCurrent(expected)) {
            if (done) { tell({ stage: "submitted", by: "user" }); await applied(expected); }
            else if (showing && showing !== step && controls.length > 0) {
              watched = new Map(); learned.clear(); byPinkslip = new Set();
              await pass();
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
        } catch {
          // Mid-navigation; the next look will do.
        }
      }
      if (!closed) watchTimer = setTimeout(() => void watch(), 2_000);
    };
    const pass = async () => {
      if (closed || !loaded || submitted) return;
      if (signingIn) { await browser.setStatus("Sign in to start filling").catch(() => undefined); return; }
      if (unprotected) { await browser.setStatus("This page isn't secure. Fill it by hand.").catch(() => undefined); return; }
      if (running) { again = true; return; }
      running = true;
      const expected = revision;
      let phase = "read";
      let filled: Awaited<ReturnType<typeof fill>> | null = null;
      let fillMs = 0;
      try {
        await browser.setStatus("Reading…");
        const first = await read();
        if (!isCurrent(expected)) return;
        if (first.submitted) { tell({ stage: "submitted", by: "user" }); await applied(expected); return; }
        step = first.step ?? step;
        let controls = first.controls;
        if (controls.length === 0) { tell({ stage: "empty" }); await browser.setStatus(readsWorkday ? "Sign in to start filling" : "Open the application form to fill it"); return; }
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
        await browser.setStatus("Filling…");
        let plan: ApplyPlan = await within(api.apply.plan(options.jobId, controls), 30_000);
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
            plan = await within(api.apply.plan(options.jobId, controls), 30_000);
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
        phase = "reread";
        const before = new Map(controls.map((control) => [control.ref, control]));
        controls = (await read()).controls;
        if (!isCurrent(expected)) return;
        const open = controls.filter((control) => control.required && isEmpty(control));
        await progress(tally(controls));
        tell({
          stage: "filled", controls: controls.length, steps: plan.steps.length, needs: plan.needs.length, resume: resume !== null, fill_ms: fillMs,
          outcomes: filled.outcomes, open_required: open.map((control) => `${control.kind}: ${control.label}`),
          failed: Object.entries(filled.outcomes).filter(([, outcome]) => outcome !== "filled")
            .map(([ref, outcome]) => `${before.get(ref)?.kind}: ${before.get(ref)?.label}: ${outcome}${filled?.errors[ref] ? ` (${filled.errors[ref]})` : ""}`),
        });
        phase = "submit";
        if (open.length > 0 || !autoSubmit) { await showOpen(open.length); return; }
        // A moment to look before it goes (owner, 2026-12-06); Cancel leaves Submit to them.
        if (browser.confirmSubmit && !(await browser.confirmSubmit(SUBMIT_COUNTDOWN_SECONDS))) { await showOpen(0); return; }
        if (!isCurrent(expected)) return;
        await browser.setStatus("Submitting…");
        const report = JSON.parse(await within(browser.run(SUBMIT_FORM_BODY), 30_000)) as SubmitReport;
        if (!isCurrent(expected)) return;
        if (report.status === "submitted") { tell({ stage: "submitted", by: "app" }); await applied(expected); }
        else if (report.status === "captcha") await browser.setStatus("Finish the check, then submit");
        else if (report.status === "invalid") await browser.setStatus(`${report.errors.length || "Some"} fields need you`);
        else if (report.status === "code") await browser.setStatus("Enter the code they emailed you");
        else await browser.setStatus("Check the form, then submit");
      } catch (error) {
        if (!isCurrent(expected)) return;
        tell({ stage: "error", phase, fill_ms: fillMs, outcomes: filled?.outcomes ?? {}, failed: [message(error)] });
        await browser.setStatus("Fill by hand, or tap Fill").catch(() => undefined);
      } finally {
        running = false;
        if (again) { again = false; if (!closed) void pass(); }
      }
    };

    browser.open(options.url, {
      onNavigating: () => { loaded = false; revision += 1; watched = new Map(); learned.clear(); byPinkslip = new Set(); formShown = false; },
      onLoaded: (url) => {
        if (closed) return;
        loaded = true; revision += 1; page = where(url); watched = new Map(); learned.clear(); byPinkslip = new Set(); formShown = false;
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
