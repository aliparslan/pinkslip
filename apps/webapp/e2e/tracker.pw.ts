import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { installApiMocks } from "./api-mocks";

// Tracker as a table (owner, 2026-11-30): a wide window, signed in, four
// applications that last moved at different times.

type Write = { method: string; path: string; body: unknown };

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

function application(id: string, company: string, title: string, stage: string, movedDaysAgo: number, extra: Record<string, unknown> = {}) {
  return {
    id, job_id: `job-${id}`, company_name: company, title, url: "https://example.com/job", stage, notes: "",
    applied_at: stage === "saved" ? null : ago(movedDaysAgo + 5), stage_changed_at: ago(movedDaysAgo), stage_date: null,
    created_at: ago(30), updated_at: ago(movedDaysAgo), job: { location: "Remote", closed_at: null, company_domain: "example.com" },
    company_domain: "example.com", ...extra,
  };
}

const applications = () => [
  application("a-1", "Acme Corporation", "Frontend Engineer", "applied", 3),
  application("a-2", "Northstar Labs", "Backend Engineer", "interview", 1, { stage_date: "2026-12-03" }),
  application("a-3", "Orbit Works", "Data Engineer", "saved", 9),
  application("a-4", "Plaid", "Platform Engineer", "ghosted", 40),
];

async function open(page: Page, path = "/tracker", list = applications()) {
  const writes: Write[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page);
  const current = new Map(list.map((one) => [one.id, one]));
  await page.route("**/api/v2/applications**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const id = pathname.split("/").at(-1)!;
    // This route takes the requests before the shared mocks see them, so it records the writes.
    if (request.method() !== "GET") writes.push({ method: request.method(), path: pathname.replace(/^\/api\/v2/, ""), body: request.postDataJSON() });
    if (request.method() === "PATCH") {
      const changed = { ...current.get(id)!, ...(request.postDataJSON() as object), stage_changed_at: new Date().toISOString() };
      current.set(id, changed);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...changed, events: [] }) });
    }
    if (request.method() === "DELETE") {
      current.delete(id);
      return route.fulfill({ status: 204, body: "" });
    }
    // One application's page asks for it alone.
    if (current.has(id)) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...current.get(id)!, events: [] }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ applications: [...current.values()] }) });
  });
  await page.goto(path);
  return writes;
}

const companies = (page: Page) => page.locator("tbody tr td:nth-child(2) a");

test("lists the applications, the ones that moved last first", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("heading", { level: 1, name: "Tracker" })).toBeVisible();
  await expect(companies(page)).toHaveText(["Northstar Labs", "Acme Corporation", "Orbit Works", "Plaid"]);
  const first = page.locator("tbody tr").first();
  await expect(first).toContainText("Backend Engineer");
  await expect(first).toContainText("Interviewing");
  await expect(first).toContainText("Interview · Dec 3");
  await expect(first).toContainText("1d");
  // Closed says how it ended.
  await expect(page.locator("tbody tr").last()).toContainText("Ghosted");
  await expect(page).toHaveTitle("Tracker · Pinkslip");
});

test("a header sorts, and a second click reverses it", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Company" }).click();
  await expect(companies(page)).toHaveText(["Acme Corporation", "Northstar Labs", "Orbit Works", "Plaid"]);
  await expect(page.getByRole("columnheader", { name: "Company" })).toHaveAttribute("aria-sort", "ascending");
  await page.getByRole("button", { name: "Company" }).click();
  await expect(companies(page)).toHaveText(["Plaid", "Orbit Works", "Northstar Labs", "Acme Corporation"]);
  await expect(page.getByRole("columnheader", { name: "Company" })).toHaveAttribute("aria-sort", "descending");
});

test("the stage filter lives in the URL, and its menu counts each stage", async ({ page }) => {
  await open(page, "/tracker?stage=applied");
  await expect(companies(page)).toHaveText(["Acme Corporation"]);
  await page.getByRole("button", { name: "Stage: Applied" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: /^All\s*4$/ })).toBeVisible();
  await expect(page.getByRole("menuitemcheckbox", { name: /^Applied\s*1$/ })).toBeVisible();
  await expect(page.getByRole("menuitemcheckbox", { name: /^Closed\s*1$/ })).toBeVisible();
  await page.getByRole("menuitemcheckbox", { name: /^Closed/ }).click();
  await expect(page).toHaveURL(/\/tracker\?stage=closed$/);
  await expect(companies(page)).toHaveText(["Plaid"]);
  await page.getByRole("button", { name: "Stage: Closed" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^All/ }).click();
  await expect(page).toHaveURL(/\/tracker$/);
  await expect(companies(page)).toHaveCount(4);
});

test("pick two and move them to Ghosted", async ({ page }) => {
  const writes = await open(page);
  await page.getByRole("checkbox", { name: "Pick Acme Corporation" }).click();
  await page.getByRole("checkbox", { name: "Pick Orbit Works" }).click();
  await expect(page.getByText("2 picked")).toBeVisible();
  await page.getByRole("button", { name: "Move to…" }).click();
  await page.getByRole("menuitem", { name: "Ghosted" }).click();
  await expect.poll(() => writes.filter((write) => write.method === "PATCH")).toEqual([
    { method: "PATCH", path: "/applications/a-1", body: { stage: "ghosted" } },
    { method: "PATCH", path: "/applications/a-3", body: { stage: "ghosted" } },
  ]);
  await expect(page.getByText("2 applications moved to Ghosted")).toBeVisible();
  await expect(page.getByText("2 picked")).toHaveCount(0);
  await page.getByRole("button", { name: "Stage: All" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Closed\s*3$/ }).click();
  await expect(companies(page)).toHaveCount(3);
});

test("a row's stage changes in place, and its right-click menu moves it too", async ({ page }) => {
  const writes = await open(page);
  await page.getByRole("button", { name: "Change stage for Acme Corporation, now Applied" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Interviewing" }).click();
  await expect.poll(() => writes.filter((write) => write.method === "PATCH")).toEqual([
    { method: "PATCH", path: "/applications/a-1", body: { stage: "interview" } },
  ]);
  // Choosing doesn't open the application.
  await expect(page).toHaveURL(/\/tracker$/);
  await page.getByRole("cell", { name: "Data Engineer" }).click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "Open" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Move to" }).hover();
  await page.getByRole("menuitemcheckbox", { name: "Offer" }).click();
  await expect.poll(() => writes.filter((write) => write.method === "PATCH").at(-1)).toEqual(
    { method: "PATCH", path: "/applications/a-3", body: { stage: "offer" } },
  );
  await expect(page).toHaveURL(/\/tracker$/);
});

test("a column resizes from its header's edge, and keeps its width", async ({ page }) => {
  await open(page);
  const header = page.getByRole("columnheader", { name: /^Company/ });
  const before = (await header.boundingBox())!.width;
  const handle = page.getByRole("separator", { name: "Resize Company" });
  await handle.focus();
  for (let step = 0; step < 4; step += 1) await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Math.round((await header.boundingBox())!.width)).toBe(Math.round(before) + 64);
  await page.reload();
  await expect.poll(async () => Math.round((await header.boundingBox())!.width)).toBe(Math.round(before) + 64);
  await handle.dblclick();
  await expect.poll(async () => Math.round((await header.boundingBox())!.width)).toBe(Math.round(before));
});

test("Shift picks a range, ⌘A picks all, Esc clears, Remove asks first", async ({ page }) => {
  const writes = await open(page);
  await page.getByRole("checkbox", { name: "Pick Northstar Labs" }).click();
  await page.getByRole("checkbox", { name: "Pick Orbit Works" }).click({ modifiers: ["Shift"] });
  await expect(page.getByText("3 picked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("3 picked")).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.getByText("4 picked")).toBeVisible();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Pick Plaid" }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Remove this application?" });
  await expect(dialog).toBeVisible();
  expect(writes.some((write) => write.method === "DELETE")).toBe(false);
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect.poll(() => writes.filter((write) => write.method === "DELETE")).toEqual([
    { method: "DELETE", path: "/applications/a-4", body: null },
  ]);
  await expect(companies(page)).toHaveCount(3);
});

test("J and K step the rows, X picks one, Enter opens it", async ({ page }) => {
  await open(page);
  await expect(companies(page)).toHaveCount(4);
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await expect(page.locator("tbody tr[data-current]")).toContainText("Acme Corporation");
  await page.keyboard.press("k");
  await page.keyboard.press("x");
  await expect(page.getByRole("checkbox", { name: "Pick Northstar Labs", checked: true })).toBeVisible();
  const visited: string[] = [];
  page.on("framenavigated", (frame) => visited.push(frame.url()));
  await page.keyboard.press("Enter");
  await expect.poll(() => visited.some((url) => url.includes("/tracker/a-2"))).toBe(true);
});

test("a row opens its application in the Tracker, which J steps and Escape leaves", async ({ page }) => {
  await open(page);
  await page.locator("tbody tr", { hasText: "Orbit Works" }).locator("td:nth-child(3)").click();
  await expect(page).toHaveURL(/\/tracker\/a-3$/);
  // The rail keeps Tracker, not Today (live check, 2026-12-03).
  await expect(page.getByRole("navigation", { name: "Main navigation" }).locator('[aria-current="page"]')).toHaveAttribute("href", "/tracker");
  await expect(page.getByRole("button", { name: "Back to Tracker" })).toBeVisible();
  await page.keyboard.press("j");
  await expect(page).not.toHaveURL(/\/tracker\/a-3$/);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/tracker$/);
});

test("G then T opens Tracker, and the palette moves the picked", async ({ page }) => {
  const writes = await open(page, "/jobs");
  await expect(page.locator('[data-job-id="smoke-job"]')).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("t");
  await expect(page).toHaveURL(/\/tracker$/);
  await page.getByRole("checkbox", { name: "Pick Plaid" }).click();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("option", { name: /Clear the picks/ })).toBeVisible();
  await page.getByRole("option", { name: /Move 1 to…/ }).click();
  await page.getByRole("option", { name: "Applied" }).click();
  await expect.poll(() => writes.filter((write) => write.method === "PATCH")).toEqual([
    { method: "PATCH", path: "/applications/a-4", body: { stage: "applied" } },
  ]);
});

test("nothing tracked yet: a note and the way to Jobs", async ({ page }) => {
  await open(page, "/tracker", []);
  await expect(page.getByText("Nothing here yet")).toBeVisible();
  await expect(page.getByText("Save a job or apply to one.")).toBeVisible();
  await page.getByRole("link", { name: "Browse jobs" }).click();
  await expect(page).toHaveURL(/\/jobs/);
});
