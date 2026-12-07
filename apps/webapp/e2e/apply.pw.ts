import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { installApiMocks, mockJob, smokeJob, type MockJob } from "./api-mocks";

// Port plan 4.13: the application prep sheet and recruiter email, each
// behind its feature flag.

type Write = { method: string; path: string; body: unknown };

async function withFeatures(page: Page, features: Record<string, boolean>, admin = false) {
  await page.route("**/api/v2/me", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      user: { id: "u1", name: "Avery", role: "user", created_at: "2026-01-01" }, session: { state: "authenticated" },
      account: { authenticated: true, email: "avery@example.com", provider: "email", providers: ["email"] }, is_admin: admin,
      features: { access_required: false, tailoring_enabled: false, tailoring_provider: null, tailoring_model: "", ...features },
    }),
  }));
}

const field = (id: string, label: string, answer: string | null, extra: Record<string, unknown> = {}) => ({
  id, label, type: "text", required: false, options: [], section: "questions", key: id, answer, source: answer ? "saved" : null, ...extra,
});

test("with auto-apply, Apply opens the prep sheet; answers save and the application opens", async ({ page }) => {
  const writes: Write[] = [];
  // A form Pinkslip can't send (not Greenhouse or Ashby) keeps the prep sheet.
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: [mockJob(smokeJob.id, { source_type: "lever" } as unknown as Partial<MockJob>)] });
  await withFeatures(page, { auto_apply_enabled: true });
  const form = (sponsorship: string | null) => ({
    job_id: smokeJob.id, supported: true, ats: "greenhouse", apply_url: "https://boards.example.com/apply/1",
    missing_required: sponsorship ? 0 : 1,
    fields: [
      field("first_name", "First name", "Avery", { section: "about" }),
      field("sponsorship", "Will you need sponsorship?", sponsorship, {
        type: "select", required: true, options: [{ label: "Yes", value: "1" }, { label: "No", value: "0" }],
      }),
    ],
  });
  await page.route(`**/api/v2/apply/jobs/${smokeJob.id}`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(form(null)) }));
  await page.route(`**/api/v2/apply/jobs/${smokeJob.id}/answers`, (route) => {
    writes.push({ method: "POST", path: "/answers", body: route.request().postDataJSON() });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(form("No")) });
  });
  await page.addInitScript(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = ((url: string) => { (window as unknown as { opened: string[] }).opened.push(url); return null; }) as typeof window.open;
  });

  await page.goto(`/jobs/${smokeJob.id}`);
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Apply to Acme Corporation" });
  await expect(sheet.getByText("Needs you")).toBeVisible();
  await sheet.getByRole("button", { name: "No" }).click();
  await expect.poll(() => writes.find((write) => write.path === "/answers")?.body).toEqual({ answers: { sponsorship: "No" } });
  // Answering doesn't move the question out of "Needs you".
  await expect(sheet.getByRole("button", { name: "No" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Open application" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual(["https://boards.example.com/apply/1"]);
});

test("without auto-apply, Apply opens the posting directly", async ({ page }) => {
  await installApiMocks(page);
  await page.addInitScript(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = ((url: string) => { (window as unknown as { opened: string[] }).opened.push(url); return null; }) as typeof window.open;
  });
  await page.goto(`/jobs/${smokeJob.id}`);
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual([smokeJob.url]);
  await page.getByRole("button", { name: "More job actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Email recruiter" })).toHaveCount(0);
});

test("a follow-up reminder link opens the recruiter email; They replied stops follow-ups", async ({ page }) => {
  const writes: Write[] = [];
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await withFeatures(page, { outreach_enabled: true });
  const thread = (status: string) => ({
    id: "t1", status, job_id: smokeJob.id, job_title: smokeJob.title, company_id: "smoke-company", company_name: "Acme Corporation",
    contact: { name: "Jordan Lee", email: "jordan@example.com", title: "Recruiter", test: false },
    messages: [
      { id: "m0", step: 0, subject: "Frontend Engineer", body: "Hi Jordan", status: "sent", due_at: null, sent_at: "2026-10-06T15:00:00Z" },
      { id: "m1", step: 1, subject: "Re: Frontend Engineer", body: "Following up", status: status === "active" ? "scheduled" : "skipped", due_at: "2026-10-13T15:00:00Z", sent_at: null },
    ],
    created_at: "2026-10-06T15:00:00Z", updated_at: "2026-10-06T15:00:00Z",
  });
  await page.route("**/api/v2/outreach/threads/t1", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(thread("active")) }));
  await page.route("**/api/v2/outreach/threads/t1/replied", (route) => (writes.push({ method: "POST", path: "/outreach/threads/t1/replied", body: null }), route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(thread("replied")) })));

  await page.goto(`/jobs/${smokeJob.id}?outreach=t1`);
  const dialog = page.getByRole("dialog", { name: "Email Acme Corporation" });
  await expect(dialog.getByText("To Jordan Lee")).toBeVisible();
  await expect(dialog.getByLabel("Subject")).toHaveValue("Re: Frontend Engineer");
  await dialog.getByRole("button", { name: "They replied" }).click();
  await expect(dialog.getByText("They replied")).toBeVisible();
  expect(writes.some((write) => write.path === "/outreach/threads/t1/replied")).toBe(true);
});

// Task 2, part A (docs/web-people-and-tasks-2026-11-12.md): Apply for me from
// the job pane, ported from the app's send flow. The sends API is mocked;
// nothing here reaches a real form.

const aSend = (patch: Record<string, unknown> = {}) => ({
  id: "s1", job_id: smokeJob.id, company: "Acme Corporation", title: "Frontend Engineer", ats: "greenhouse",
  url: "https://boards.example.com/apply/1", dry_run: false, status: "running", detail: null, needs: [], sent: [],
  form_shot: false, proof_shot: false, confirmation_text: null, confirmation_url: null, progress: { filled: 4, of: 9 },
  created_at: "2026-11-29T12:00:00.000Z", finished_at: null, ...patch,
});

/** The sends API for one job, newest first; `onWrite` sees every POST. */
async function mockSends(page: Page, { sends = [], resume = true, writes }: { sends?: ReturnType<typeof aSend>[]; resume?: boolean; writes: Write[] }) {
  const list = [...sends];
  const json = (route: Parameters<Parameters<Page["route"]>[1]>[0], body: unknown, status = 200) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/v2/apply/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api\/v2/, "");
    const write = (body: unknown) => writes.push({ method: request.method(), path, body });
    if (path === "/apply/sends" && request.method() === "GET") return json(route, { sends: list });
    if (path === "/apply/resume") {
      return resume ? json(route, { name: "resume.pdf", size: 1000, uploaded_at: "2026-11-01T12:00:00.000Z" }) : json(route, { error: "none" }, 404);
    }
    if (path === "/apply/sends" && request.method() === "POST") {
      const body = request.postDataJSON() as { dry_run: boolean };
      write(body);
      const created = aSend({ id: `s${list.length + 1}`, dry_run: body.dry_run, status: "queued", progress: null });
      list.unshift(created);
      return json(route, created);
    }
    const answers = /^\/apply\/sends\/([^/]+)\/answers$/.exec(path);
    if (answers) {
      write(request.postDataJSON());
      const going = aSend({ id: answers[1], needs: [], progress: { filled: 6, of: 9 } });
      list.splice(0, list.length, going);
      return json(route, { saved: 2, send: going });
    }
    const one = /^\/apply\/sends\/([^/]+)$/.exec(path);
    if (one && request.method() === "GET") {
      const found = list.find((send) => send.id === one[1]);
      return found ? json(route, found) : json(route, { error: "none" }, 404);
    }
    const stop = /^\/apply\/sends\/([^/]+)\/stop$/.exec(path);
    if (stop) {
      write(null);
      const stopped = aSend({ id: stop[1], stopped: true });
      list.splice(0, list.length, stopped);
      return json(route, stopped);
    }
    return route.fallback();
  });
  return list;
}

const withSends = async (page: Page, writes: Write[]) => {
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true });
};

test("a Greenhouse job says Apply for me; pressing it starts a send that fills the button", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  await mockSends(page, { writes });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByRole("button", { name: "Apply for me", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Saved. Remove from saved jobs" })).toBeVisible();
  await page.getByRole("button", { name: "Apply for me", exact: true }).click();
  await expect.poll(() => writes.find((write) => write.path === "/apply/sends")?.body).toEqual({ job_id: smokeJob.id, dry_run: false });
  await expect(page.getByRole("button", { name: /^(Opening the form|\d+ of \d+ filled)$/ })).toBeVisible();
  // Save goes once the job is in a send, as in the app.
  await expect(page.getByRole("button", { name: "Saved. Remove from saved jobs" })).toHaveCount(0);
  // The fill grows with the form.
  await expect(page.getByRole("button", { name: /^(Opening the form|\d+ of \d+ filled|Sending to )/ })).toBeDisabled();
});

test("a running send shows how much of the form is filled, and can be stopped from the menu", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  await mockSends(page, { sends: [aSend()], writes });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByRole("button", { name: "4 of 9 filled", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "More ways to apply" })).toHaveCount(0);
  await page.getByRole("button", { name: "More job actions" }).click();
  await page.getByRole("menuitem", { name: "Stop applying" }).click();
  await expect.poll(() => writes.some((write) => write.path === "/apply/sends/s1/stop")).toBe(true);
  await expect(page.getByRole("button", { name: "Apply for me", exact: true })).toBeVisible();
});

test("beside the list, an admin's toolbar button is a status row while it fills, and Save folds away", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  const list = await mockSends(page, { sends: [aSend()], writes });
  await page.goto(`/jobs/${smokeJob.id}`);
  const button = page.getByRole("button", { name: "Filling in the form, 4 of 9", exact: true });
  await expect(button).toBeVisible();
  await expect(page.getByRole("button", { name: "Save job" })).toHaveCount(0);
  list.splice(0, list.length, aSend({ status: "submitted", finished_at: "2026-11-29T12:05:00.000Z" }));
  await expect(page.getByRole("button", { name: /^Applied / })).toBeVisible({ timeout: 10_000 });
});

test("beside the list, an admin's sent but unconfirmed job says the day it went, never waiting", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  await mockSends(page, { sends: [aSend({ status: "unconfirmed", finished_at: "2026-11-29T18:05:00.000Z" })], writes });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByRole("button", { name: "Sent Nov 29", exact: true })).toBeVisible();
  await expect(page.getByText(/waiting for/)).toHaveCount(0);
});

test("a send that needs you asks its questions in the pane; answering posts them", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  await mockSends(page, {
    writes,
    sends: [aSend({
      status: "needs_you", progress: null,
      needs: [
        { ref: "q1", label: "Will you need sponsorship?", kind: "select", options: ["Yes", "No"], required: true },
        { ref: "q2", label: "Why Acme?", kind: "textarea", required: true },
      ],
    })],
  });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByRole("button", { name: "Answer 2 questions to finish", exact: true })).toBeVisible();
  const asks = page.getByRole("region", { name: "2 questions for Acme Corporation’s form" });
  const send = asks.getByRole("button", { name: "Send to Acme Corporation" });
  await expect(send).toBeDisabled();
  await asks.getByRole("radio", { name: "No" }).click();
  await asks.getByRole("textbox", { name: "Why Acme?" }).fill("I like the work.");
  await send.click();
  await expect.poll(() => writes.find((write) => write.path === "/apply/sends/s1/answers")?.body)
    .toEqual({ answers: { q1: "No", q2: "I like the work." }, resend: true });
  await expect(page.getByRole("button", { name: "6 of 9 filled", exact: true })).toBeVisible();
  await expect(asks).toHaveCount(0);
});

test("Check first, in the caret, starts a dry run", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  await mockSends(page, { writes });
  await page.goto(`/jobs/${smokeJob.id}`);
  await page.getByRole("button", { name: "More ways to apply" }).click();
  await expect(page.getByRole("menuitem", { name: "Apply for me" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Apply myself" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Check first" }).click();
  await expect.poll(() => writes.find((write) => write.path === "/apply/sends")?.body).toEqual({ job_id: smokeJob.id, dry_run: true });
});

test("Apply myself, in the caret, opens the employer's site", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  await mockSends(page, { writes });
  await page.addInitScript(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = ((url: string) => { (window as unknown as { opened: string[] }).opened.push(url); return null; }) as typeof window.open;
  });
  await page.goto(`/jobs/${smokeJob.id}`);
  await page.getByRole("button", { name: "More ways to apply" }).click();
  await page.getByRole("menuitem", { name: "Apply myself" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual([smokeJob.url]);
  expect(writes.some((write) => write.path === "/apply/sends")).toBe(false);
});

test("with no resume for sends, Apply for me says so and opens Resume", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  await mockSends(page, { writes, resume: false });
  await page.goto(`/jobs/${smokeJob.id}`);
  await page.getByRole("button", { name: "Apply for me", exact: true }).click();
  await expect(page.getByText("Add your resume to send applications")).toBeVisible();
  await expect(page).toHaveURL(/\/profile\/resume/);
  expect(writes.some((write) => write.path === "/apply/sends")).toBe(false);
});

test("an account without auto-apply still sees Apply on the employer's site", async ({ page }) => {
  await installApiMocks(page);
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByRole("button", { name: "Apply", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply for me" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More ways to apply" })).toHaveCount(0);
});

test("when the send goes out, the ticket's stub tears off (and just goes with reduced motion)", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  const list = await mockSends(page, { sends: [aSend()], writes });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByText("Posted Aug 25 · via Greenhouse")).toBeVisible();
  list.splice(0, list.length, aSend({ status: "submitted", finished_at: "2026-11-29T12:05:00.000Z" }));
  await expect(page.getByRole("button", { name: /^Applied / })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Posted Aug 25 · via Greenhouse")).toHaveCount(0);
  await expect(page.locator("[data-torn]")).toHaveCount(1);
});

test("beside the list, an admin's sent job keeps its stub and is stamped instead", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  const list = await mockSends(page, { sends: [aSend()], writes });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByText("Posted Aug 25 · via Greenhouse")).toBeVisible();
  await expect(page.getByText("Applied", { exact: true })).toHaveCount(0);
  list.splice(0, list.length, aSend({ status: "submitted", finished_at: "2026-11-29T12:05:00.000Z" }));
  await expect(page.getByRole("button", { name: /^Applied / })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Applied", { exact: true })).toBeVisible();
  await expect(page.getByText("Posted Aug 25 · via Greenhouse")).toBeVisible();
  await expect(page.locator("[data-torn]")).toHaveCount(0);
});

// Task 2, part B: several jobs at once, the live line, and what it sent.

const trio = () => ["one", "two", "three"].map((id, index) =>
  mockJob(`job-${id}`, { title: `Engineer ${index + 1}`, company_name: ["Acme Corporation", "Northstar Labs", "Orbit Works"][index]! }));

test("Shift+ArrowDown twice picks three jobs; Enter sends to each and clears the picks", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true });
  await mockSends(page, { writes });
  await page.goto("/jobs/job-one");
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(page.getByRole("heading", { name: "3 jobs", exact: true })).toBeVisible();
  await expect(page.getByText("3 jobs selected").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply for me to 3" })).toBeVisible();
  // Shift+ArrowUp shrinks, as in Mail.
  await page.keyboard.press("Shift+ArrowUp");
  await expect(page.getByRole("heading", { name: "2 jobs", exact: true })).toBeVisible();
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Enter");
  await expect.poll(() => writes.filter((write) => write.path === "/apply/sends").map((write) => write.body))
    .toEqual([{ job_id: "job-one", dry_run: false }, { job_id: "job-two", dry_run: false }, { job_id: "job-three", dry_run: false }]);
  await expect(page.getByRole("heading", { name: "3 jobs", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
});

test("a modified click adds a row without opening it; Escape clears the picks before the job", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true });
  await mockSends(page, { writes });
  await page.goto("/jobs/job-one");
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
  await page.locator('[data-job-id="job-three"]').click({ modifiers: ["ControlOrMeta"] });
  await expect(page.getByRole("heading", { name: "2 jobs", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/jobs\/job-one$/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "2 jobs", exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/\/jobs\/job-one$/);
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
});

test("the progress line says what's applying and opens that job", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true });
  await mockSends(page, { writes, sends: [aSend({ id: "s9", job_id: "job-two", company: "Northstar Labs", created_at: new Date().toISOString() })] });
  await page.goto("/jobs");
  const line = page.getByRole("button", { name: /^Applying to Northstar Labs · 4 of 9/ });
  await expect(line).toBeVisible();
  await line.click();
  await expect(page).toHaveURL(/\/jobs\/job-two$/);
});

test("for an admin, one send is a pill at the foot of every page, and the Jobs line leaves it be", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  const list = await mockSends(page, { writes, sends: [aSend({ id: "s9", job_id: "job-two", company: "Northstar Labs", created_at: new Date().toISOString() })] });
  await page.goto("/tracker");
  const pill = page.getByRole("button", { name: "Applying to Northstar Labs, 4 of 9. Open the job." });
  await expect(pill).toBeVisible();
  // It opens the job, so its words underline under the pointer, as a link's do.
  await pill.hover();
  await expect(pill.getByText("Applying to Northstar Labs")).toHaveCSS("text-decoration-line", "underline");
  await page.goto("/jobs");
  await expect(pill).toBeVisible();
  await expect(page.getByRole("button", { name: /^Applying to Northstar Labs · / })).toHaveCount(0);
  // On the job's own page its button says it, so the pill steps aside.
  await pill.click();
  await expect(page).toHaveURL(/\/jobs\/job-two$/);
  await expect(pill).toHaveCount(0);

  await page.goto("/tracker");
  list.splice(0, list.length, aSend({ id: "s9", job_id: "job-two", company: "Northstar Labs", status: "needs_you", progress: { filled: 6, of: 9 },
    needs: [{ ref: "visa", label: "Will you need sponsorship?", kind: "text" }], created_at: new Date().toISOString(), finished_at: new Date().toISOString() }));
  await expect(page.getByRole("button", { name: "Northstar Labs needs 1 answer. Open the job." })).toBeVisible();
  await expect(page.getByText("Will you need sponsorship?", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Answer", exact: true })).toBeVisible();

  list.splice(0, list.length, aSend({ id: "s9", job_id: "job-two", company: "Northstar Labs", created_at: new Date().toISOString() }));
  await page.reload();
  await expect(pill).toBeVisible();
  list.splice(0, list.length, aSend({ id: "s9", job_id: "job-two", company: "Northstar Labs", status: "submitted", progress: { filled: 9, of: 9 },
    created_at: new Date().toISOString(), finished_at: new Date().toISOString() }));
  const done = page.getByRole("button", { name: "Applied to Northstar Labs. Open the job." });
  await expect(done).toBeVisible();
  await expect(done).toHaveCount(0, { timeout: 8_000 });
});

/** Sends asked together, oldest first, a second apart. */
const runOf = (patches: Array<Record<string, unknown>>) => patches.map((patch, index) =>
  aSend({ id: `r${index}`, created_at: new Date(Date.now() - (60 - index) * 1000).toISOString(), progress: null, status: "queued", ...patch }));
const trioRun = (one: Record<string, unknown>, two: Record<string, unknown>, three: Record<string, unknown>) => runOf([
  { job_id: "job-one", company: "Acme Corporation", ...one },
  { job_id: "job-two", company: "Northstar Labs", ...two },
  { job_id: "job-three", company: "Orbit Works", ...three },
]);

test("for an admin, several sends share the pill: a ring each, a tray, a stop that waits, then one ask", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  const list = await mockSends(page, { writes, sends: trioRun({ status: "running", progress: { filled: 4, of: 9 } }, {}, {}) });
  await page.goto("/tracker");
  const pill = page.getByRole("button", { name: "Applying to Acme Corporation. Show each application." });
  await expect(pill).toBeVisible();
  await expect(pill).toHaveAttribute("aria-expanded", "false");
  await pill.click();
  const tray = page.getByRole("list", { name: "Applications in this run" });
  await expect(tray.getByRole("listitem")).toHaveCount(3);
  await expect(tray.getByRole("button", { name: "Acme Corporation, 4 of 9 filled. Open the job." })).toBeVisible();
  await expect(tray.getByRole("button", { name: "Orbit Works, queued. Open the job." })).toBeVisible();
  // Pressing it opens the tray, so its words don't underline as a link's would.
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Hide/ }).getByText("Applying to Acme Corporation")).toHaveCSS("text-decoration-line", "none");
  // Tab goes from the pill into its rows, first row first.
  await page.keyboard.press("Tab");
  await expect(tray.getByRole("button", { name: "Acme Corporation, 4 of 9 filled. Open the job." })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ })).toHaveAttribute("aria-expanded", "false");
  // Reached by keyboard, the focus ring is the pill's own outline, not a box inside it.
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ })).toBeFocused();
  await expect(page.locator("[data-several]")).toHaveCSS("outline-style", "solid");
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ })).toHaveCSS("outline-style", "none");
  // A click anywhere else closes the tray; one on the tray's own rows doesn't.
  await page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ }).click();
  await tray.getByText("Orbit Works").hover();
  await page.mouse.down();
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Hide/ })).toHaveAttribute("aria-expanded", "true");
  await page.mouse.move(8, 8);
  await page.mouse.up();
  await page.mouse.click(8, 8);
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ })).toHaveAttribute("aria-expanded", "false");

  // On the running job's own page it stays: it's the overview.
  await page.goto("/jobs/job-one");
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ })).toBeVisible();
  // Escape closes the tray and leaves the job open under it.
  await page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ }).click();
  await expect(tray.getByRole("listitem")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ })).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(/\/jobs\/job-one$/);
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();

  // Northstar stops on a question: its ring turns pink and the run goes on.
  list.splice(0, list.length, ...trioRun({ status: "running", progress: { filled: 7, of: 9 } },
    { status: "needs_you", progress: { filled: 3, of: 8 }, needs: [{ ref: "visa", label: "Will you need sponsorship?", kind: "text" }], finished_at: new Date().toISOString() },
    {}));
  await expect(page.getByRole("button", { name: /^Applying to Acme Corporation\. Show/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Answer", exact: true })).toHaveCount(0);

  // Nothing left going: it asks, once.
  const at = new Date().toISOString();
  list.splice(0, list.length, ...trioRun({ status: "submitted", progress: { filled: 9, of: 9 }, finished_at: at },
    { status: "needs_you", progress: { filled: 3, of: 8 }, needs: [{ ref: "visa", label: "Will you need sponsorship?", kind: "text" }], finished_at: at },
    { status: "unconfirmed", finished_at: at }));
  await expect(page.getByRole("button", { name: /^Northstar Labs has a question\. Show/ })).toBeVisible({ timeout: 8_000 });
  // In the pill; the closed tray holds it too.
  await expect(page.getByText("Will you need sponsorship?", { exact: true }).last()).toBeVisible();
  await page.getByRole("button", { name: "Answer", exact: true }).click();
  await expect(page).toHaveURL(/\/jobs\/job-two$/);
});

test("for an admin, a run of several ends on one line, then goes", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  const list = await mockSends(page, { writes, sends: trioRun({ status: "submitted", finished_at: new Date().toISOString() }, { status: "running" }, {}) });
  await page.goto("/tracker");
  await expect(page.getByRole("button", { name: /^Opening Northstar Labs's form\. Show/ })).toBeVisible();
  const at = new Date().toISOString();
  list.splice(0, list.length, ...trioRun({ status: "submitted", finished_at: at }, { status: "submitted", finished_at: at }, { status: "unconfirmed", finished_at: at }));
  const done = page.getByRole("button", { name: "Applied to 3 jobs. Show each application." });
  await expect(done).toBeVisible({ timeout: 8_000 });
  await expect(done).toHaveCount(0, { timeout: 8_000 });
});

test("for an admin, twelve queued hold one width: the logos move past and the tray scrolls", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  const names = ["Acme", "Brex", "Coda", "Deel", "Etsy", "Figma", "Gusto", "Hims", "Intuit", "Jasper", "Kayak", "Lyft"];
  const twelve = (running: number, code?: number, stops: number[] = []) => runOf(names.map((name, index) => ({
    job_id: `job-${index}`, company: name,
    ...(index === code ? { status: "code_needed" }
      : stops.includes(index) ? { status: "needs_you", progress: { filled: 3, of: 8 }, needs: [{ ref: "visa", label: "Will you need sponsorship?", kind: "text" }], finished_at: new Date().toISOString() }
      : index < running ? { status: "submitted", finished_at: new Date().toISOString() } : index === running ? { status: "running", progress: { filled: 2, of: 9 } } : {}),
  })));
  const logo = (index: number) => page.locator(`[data-several] button[aria-expanded] [data-send="r${index}"]`);
  const list = await mockSends(page, { writes, sends: twelve(2) });
  await page.goto("/tracker");
  await expect(page.getByRole("button", { name: "Applying to Coda, 3 of 12. Show each application." })).toBeVisible();
  const box = page.locator("[data-several]");
  const before = await box.boundingBox();
  list.splice(0, list.length, ...twelve(5));
  await expect(page.getByRole("button", { name: "Applying to Figma, 6 of 12. Show each application." })).toBeVisible({ timeout: 8_000 });
  expect((await box.boundingBox())?.width).toBe(before?.width);
  await page.getByRole("button", { name: /^Applying to Figma/ }).click();
  const tray = page.getByRole("list", { name: "Applications in this run" });
  await expect(tray.getByRole("listitem")).toHaveCount(12);
  expect(await tray.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
  await page.keyboard.press("Escape");

  // A question waits while the ninth applies: the tray opens on the question,
  // at its top, not scrolled down to the one running.
  list.splice(0, list.length, ...twelve(8, undefined, [1]));
  const ninth = page.getByRole("button", { name: "Applying to Intuit, 9 of 12, 1 question. Show each application." });
  await expect(ninth).toBeVisible({ timeout: 8_000 });
  await ninth.click();
  await expect(tray.getByRole("listitem").first()).toContainText("Brex");
  await expect(tray.getByRole("button", { name: /^Brex, has a question/ })).toBeInViewport();
  await page.keyboard.press("Escape");

  // A code interrupts, and the pill shows the logo of the send it's for.
  list.splice(0, list.length, ...twelve(11, 7));
  await expect(page.getByRole("button", { name: "Hims needs Greenhouse's code. Show each application." })).toBeVisible({ timeout: 8_000 });
  await expect(page.getByRole("button", { name: "Enter", exact: true })).toBeVisible();
  await expect(logo(7)).toBeInViewport();
  await expect(page.locator("[data-several] button[aria-expanded] [data-send]")).toHaveCount(1);

  // The run ends on its last logos; they don't slide back to the first.
  list.splice(0, list.length, ...twelve(11));
  await expect(page.getByRole("button", { name: /^Applying to Lyft/ })).toBeVisible({ timeout: 8_000 });
  await expect(logo(11)).toBeInViewport();
  list.splice(0, list.length, ...twelve(12));
  await expect(page.getByRole("button", { name: "Applied to 12 jobs. Show each application." })).toBeVisible({ timeout: 8_000 });
  await expect(logo(11)).toBeInViewport();
  await expect(logo(0)).not.toBeInViewport();
});

test("for an admin, four sends keep the words whole: three logos show and the fourth waits its turn", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  await mockSends(page, { writes, sends: runOf(["Acme", "Brex", "Coda", "Deel"].map((name, index) => ({
    job_id: `job-${index}`, company: name, ...(index === 0 ? { status: "running", progress: { filled: 2, of: 9 } } : {}),
  }))) });
  await page.goto("/tracker");
  const pill = page.getByRole("button", { name: "Applying to Acme, 1 of 4. Show each application." });
  await expect(pill).toBeVisible();
  const words = pill.getByText("Applying to Acme", { exact: true });
  expect(await words.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await expect(pill.locator('[data-send="r2"]')).toBeInViewport();
  await expect(pill.locator('[data-send="r3"]')).not.toBeInViewport();
});

test("for an admin, a long run that stopped twice asks once and says which is first", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write), jobs: trio() });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  const at = new Date().toISOString();
  await mockSends(page, { writes, sends: runOf(["Acme", "Brex", "Coda", "Deel", "Etsy"].map((name, index) => ({
    job_id: `job-${index}`, company: name,
    ...(index === 1 || index === 3 ? { status: "needs_you", progress: { filled: 3, of: 8 }, needs: [{ ref: "visa", label: "Will you need sponsorship?", kind: "text" }], finished_at: at }
      : { status: "submitted", finished_at: at }),
  }))) });
  await page.goto("/tracker");
  const pill = page.getByRole("button", { name: "2 have questions. Show each application." });
  await expect(pill).toBeVisible();
  // Answer opens Brex's job, and the pill says so.
  await expect(pill.getByText("Brex is first.", { exact: true })).toBeVisible();
  await expect(pill.locator("[data-send]")).toHaveCount(2);
  await page.getByRole("button", { name: "Answer", exact: true }).click();
  await expect(page).toHaveURL(/\/jobs\/job-1$/);
});

test("Check first's result shows what it would send; Send posts a real send", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  await mockSends(page, {
    writes,
    sends: [aSend({
      status: "ready", dry_run: true, progress: null, finished_at: "2026-11-29T12:02:00.000Z",
      sent: [
        { label: "Resume", value: "resume.pdf", by: "pinkslip" },
        { label: "First name", value: "Avery", by: "pinkslip" },
        { label: "Will you need sponsorship?", value: "No", by: "jev" },
      ],
    })],
  });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByRole("heading", { name: "Ready to send" })).toBeVisible();
  await expect(page.getByText("Will you need sponsorship?", { exact: true })).toBeVisible();
  await expect(page.getByText("Guessed from your resume")).toBeVisible();
  await page.getByRole("button", { name: "Send to Acme Corporation" }).click();
  await expect.poll(() => writes.find((write) => write.path === "/apply/sends")?.body).toEqual({ job_id: smokeJob.id, dry_run: false });
});

test("beside the list, an admin's Check first opens a dialog from the button; Not now, Review and send, then Send", async ({ page }) => {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await withFeatures(page, { auto_apply_enabled: true, auto_apply_send_enabled: true }, true);
  const list = await mockSends(page, { writes, sends: [aSend({ dry_run: true })] });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByRole("button", { name: "Filling in the form, 4 of 9", exact: true })).toBeVisible();
  list.splice(0, list.length, aSend({
    status: "ready", dry_run: true, progress: null, finished_at: "2026-11-29T12:02:00.000Z",
    sent: [
      { label: "Resume", value: "resume.pdf", by: "pinkslip" },
      { label: "First name", value: "Avery", by: "pinkslip" },
      { label: "Will you need sponsorship?", value: "No", by: "jev" },
    ],
  }));
  const dialog = page.getByRole("dialog", { name: "Ready to send" });
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await expect(dialog.getByRole("heading", { name: /Drafted by Pinkslip/ })).toBeVisible();
  await expect(dialog.getByText("Will you need sponsorship?")).toBeVisible();
  await expect(dialog.getByText("resume.pdf")).toBeVisible();
  // What came from the profile is folded.
  await expect(dialog.getByText("Avery")).toBeHidden();
  await dialog.getByRole("button", { name: /From your profile/ }).click();
  await expect(dialog.getByText("Avery")).toBeVisible();
  await dialog.getByRole("button", { name: "Not now" }).click();
  await expect(dialog).toBeHidden();
  // Nothing in the page repeats it.
  await expect(page.locator("#what-it-sent")).toHaveCount(0);
  await page.getByRole("button", { name: "Review and send" }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Meta+Enter");
  await expect.poll(() => writes.find((write) => write.path === "/apply/sends")?.body).toEqual({ job_id: smokeJob.id, dry_run: false });
  await expect(dialog).toBeHidden();
});

test("a send that went out shows what Pinkslip sent, with proof", async ({ page }) => {
  const writes: Write[] = [];
  await withSends(page, writes);
  await mockSends(page, {
    writes,
    sends: [aSend({
      status: "submitted", form_shot: true, proof_shot: true, finished_at: "2026-11-29T12:05:00.000Z",
      sent: [
        { label: "Resume", value: "resume.pdf", by: "pinkslip" },
        ...["A", "B", "C", "D", "E"].map((letter) => ({ label: `Question ${letter}`, value: `Answer ${letter}`, by: "pinkslip" })),
      ],
    })],
  });
  await page.goto(`/jobs/${smokeJob.id}`);
  await expect(page.getByRole("heading", { name: "What Pinkslip sent" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Thank-you page/ })).toHaveAttribute("href", /\/shots\/confirmation$/);
  await expect(page.getByText("resume.pdf")).toBeVisible();
  await expect(page.getByText("Answer D")).toBeVisible();
  await expect(page.getByText("Answer E")).toHaveCount(0);
  await page.getByRole("button", { name: "All 5 answers" }).click();
  await expect(page.getByText("Answer E")).toBeVisible();
});
