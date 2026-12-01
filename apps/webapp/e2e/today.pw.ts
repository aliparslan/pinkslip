import type { Page } from "@playwright/test";
import type { Application, ApplicationDetail } from "../../../shared/application-stages";
import type { TodayEntry, TodayResponse } from "../../../shared/today";
import { expect, test } from "./fixtures";
import { installApiMocks, mockJob, type MockJob } from "./api-mocks";

// Today at /today: what needs you, what changed and what's coming up, with
// an application's page beside the list.

const NOW = Date.now();
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const HOUR = 3_600_000;

function application(id: string, overrides: Partial<Application> = {}): Application {
  return {
    id,
    job_id: null,
    company_name: "Mercury",
    title: "Software Engineer",
    url: "",
    stage: "applied",
    notes: "",
    applied_at: ago(5 * 24 * HOUR),
    stage_changed_at: ago(2 * HOUR),
    stage_date: null,
    created_at: ago(9 * 24 * HOUR),
    updated_at: ago(2 * HOUR),
    job: null,
    ...overrides,
  };
}

function detail(base: Application): ApplicationDetail {
  return {
    ...base,
    events: [{ id: `${base.id}-applied`, stage: "applied", source: "user", occurred_at: base.applied_at ?? base.created_at, inbound_email_id: null, email_subject: null }],
  };
}

const interview = application("app-interview", { company_name: "Ramp", title: "Backend Engineer", stage: "interview" });
const upcoming = application("app-upcoming", {
  company_name: "Glean", title: "New Grad Engineer", stage: "assessment",
  stage_date: new Date(NOW + 2 * 24 * HOUR).toISOString().slice(0, 10),
});
const news = application("app-news", { company_name: "Mercury", title: "Software Engineer", stage: "assessment" });

const entries: Record<"needs" | "changed" | "coming", TodayEntry[]> = {
  needs: [{ kind: "interview_date", key: "interview-date-app-interview", at: ago(HOUR), application: interview }],
  changed: [{ kind: "email_step", key: "step-1", at: ago(3 * HOUR), application: news, stage: "assessment", new: true }],
  coming: [{ kind: "upcoming_step", key: "upcoming-1", at: upcoming.stage_date!, application: upcoming }],
};

const busyDay: TodayResponse = {
  needs_you: entries.needs, changed: entries.changed, coming_up: entries.coming, badge: 1, seen_at: null, tracking: 3,
};

const applications = {
  [interview.id]: detail(interview),
  [upcoming.id]: detail(upcoming),
  [news.id]: detail(news),
};

const jobs: MockJob[] = [mockJob("job-a", { title: "Frontend Engineer", company_name: "Acme Corporation", company_id: "acme" })];

const wide = { width: 1440, height: 900 };

async function open(page: Page, today: TodayResponse = busyDay, onWrite?: (write: { method: string; path: string; body: unknown }) => void) {
  await page.setViewportSize(wide);
  await installApiMocks(page, { jobs, today, applications, onWrite });
}

test("Today lists what needs you, what changed and what's coming up", async ({ page }) => {
  await open(page);
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  for (const section of ["Needs you", "What changed", "Coming up"]) {
    await expect(page.getByRole("heading", { name: section })).toBeVisible();
  }
  const needs = page.getByRole("list", { name: "Needs you" });
  await expect(needs.getByText("Add the interview date")).toBeVisible();
  await expect(needs.getByText("Backend Engineer")).toBeVisible();
  await expect(page.getByRole("list", { name: "What changed" }).getByText("Assessment sent")).toBeVisible();
  await expect(page.getByRole("list", { name: "Coming up" }).getByText("Glean assessment due")).toBeVisible();
  await expect(page.getByText("Pick something to see it here.")).toBeVisible();
});

test("an application opens beside Today's list and its stage can be changed", async ({ page }) => {
  const writes: { method: string; path: string; body: unknown }[] = [];
  await open(page, busyDay, (write) => writes.push(write));
  await page.goto("/today");
  await page.getByRole("link", { name: /Add the interview date/ }).click();

  await expect(page).toHaveURL(/\/applications\/app-interview\?from=today/);
  // The list stays Today's.
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Backend Engineer" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Add the interview date/ })).toHaveAttribute("aria-current", "page");

  const stage = page.getByRole("button", { name: "Stage: Interviewing" });
  await expect(stage).toBeVisible();
  await stage.click();
  await page.getByRole("menuitemcheckbox", { name: "Offer" }).click();
  await expect.poll(() => writes.find((write) => write.method === "PATCH" && write.path === "/applications/app-interview")?.body).toEqual({ stage: "offer" });
  await expect(page.getByRole("button", { name: "Stage: Offer" })).toBeVisible();
});

test("the next step's date is saved from its field", async ({ page }) => {
  const writes: { method: string; path: string; body: unknown }[] = [];
  await open(page, busyDay, (write) => writes.push(write));
  await page.goto("/applications/app-upcoming?from=today");
  await expect(page.getByRole("heading", { level: 1, name: "New Grad Engineer" })).toBeVisible();
  // The date reads as words on its button; the browser's picker sets the
  // input underneath, so the test sets it the same way.
  await expect(page.getByRole("button", { name: /^Assessment due date: / })).toBeVisible();
  await page.getByRole("button", { name: /^Assessment due date: / }).locator("xpath=following-sibling::input").fill("2026-12-15");
  await expect.poll(() => writes.find((write) => write.path === "/applications/app-upcoming")?.body).toEqual({ stage_date: "2026-12-15" });
});

test("no applications yet is the first day's note", async ({ page }) => {
  await open(page, { needs_you: [], changed: [], coming_up: [], badge: 0, seen_at: null, tracking: 0 });
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Nothing yet" })).toBeVisible();
  await expect(page.getByText("Save a job or apply to one, and your day shows up here.")).toBeVisible();
  await page.getByRole("link", { name: "Browse jobs" }).click();
  await expect(page).toHaveURL(/\/jobs/);
});

test("tracking something with nothing to say is the all-clear", async ({ page }) => {
  await open(page, { needs_you: [], changed: [], coming_up: [], badge: 0, seen_at: null, tracking: 4 });
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: /You.re all caught up/ })).toBeVisible();
  await expect(page.getByText("Go do something fun!")).toBeVisible();
});

test("the rail's Today carries the count of what needs you", async ({ page }) => {
  await open(page);
  await page.goto("/jobs");
  const link = page.getByRole("link", { name: "Today, 1 need you" });
  await expect(link).toBeVisible();
  await expect(link).toContainText("1");

  const many = await page.context().newPage();
  await many.setViewportSize(wide);
  const needsYou = Array.from({ length: 12 }, (_, index): TodayEntry => ({
    kind: "interview_date", key: `many-${index}`, at: ago(index * HOUR), application: application(`many-${index}`, { stage: "interview" }),
  }));
  await installApiMocks(many, { jobs, today: { ...busyDay, needs_you: needsYou, badge: 12 } });
  await many.goto("/jobs");
  await expect(many.getByRole("link", { name: "Today, 12 need you" })).toContainText("9+");
});

test("/ goes to Today when something needs you and to Jobs when nothing does", async ({ page }) => {
  await open(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/today$/);

  const quiet = await page.context().newPage();
  await quiet.setViewportSize(wide);
  await installApiMocks(quiet, { jobs, today: { needs_you: [], changed: [], coming_up: [], badge: 0, seen_at: null, tracking: 2 } });
  await quiet.goto("/");
  await expect(quiet).toHaveURL(/\/jobs$/);
});

test("a stopped send opens its job", async ({ page }) => {
  const waiting: TodayEntry = {
    kind: "sends_waiting", key: "waiting", at: ago(HOUR), questions: 2, until: new Date(NOW + 5 * HOUR).toISOString(),
    sends: [{ id: "send-1", job_id: "job-a", company: "Acme Corporation", domain: "example.com", title: "Frontend Engineer" }],
  };
  await open(page, { ...busyDay, needs_you: [waiting] });
  await page.goto("/today");
  await page.getByRole("link", { name: /Answer 2 questions to finish/ }).click();
  await expect(page).toHaveURL(/\/jobs\/job-a\?from=today/);
});
