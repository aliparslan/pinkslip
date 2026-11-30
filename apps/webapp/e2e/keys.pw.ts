import { expect, test } from "./fixtures";
import { installApiMocks, mockJob } from "./api-mocks";

// The site's keys and the ⌘K palette (owner, 2026-11-30): a wide window with
// three jobs, as a guest.

const trio = () => ["one", "two", "three"].map((id, index) =>
  mockJob(`job-${id}`, { title: `Engineer ${index + 1}`, company_name: ["Acme Corporation", "Northstar Labs", "Orbit Works"][index]! }));

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { jobs: trio() });
});

test("⌘K opens the palette, typing narrows it, Enter runs the command", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-job-id="job-two"]')).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  const field = page.getByRole("combobox", { name: "Type a command or search" });
  await expect(field).toBeFocused();
  await expect(page.getByRole("option", { name: /Go to Tracker/ })).toBeVisible();
  await field.fill("profile");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/profile\/resume$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("arrows move through the palette and Escape closes it", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-job-id="job-two"]')).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the palette offers the open job's commands first", async ({ page }) => {
  await page.goto("/jobs/job-one");
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("dialog").getByText("Acme Corporation", { exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: /Open the posting/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /Share/ })).toBeVisible();
});

test("G then P goes to Profile, G then C to Companies, G then J and T to Jobs and Tracker", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-job-id="job-two"]')).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("p");
  await expect(page).toHaveURL(/\/profile\/resume$/);
  await page.keyboard.press("g");
  await page.keyboard.press("c");
  await expect(page).toHaveURL(/\/companies$/);
  await page.keyboard.press("g");
  await page.keyboard.press("t");
  await expect(page).toHaveURL(/\/library\/saved/);
  await page.keyboard.press("g");
  await page.keyboard.press("j");
  await expect(page).toHaveURL(/localhost:\d+\/(\?.*)?$|127\.0\.0\.1:\d+\/(\?.*)?$/);
});

test("⌘, opens Settings", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-job-id="job-two"]')).toBeVisible();
  await page.keyboard.press("ControlOrMeta+,");
  await expect(page).toHaveURL(/\/settings\/account$/);
  await expect(page.getByRole("navigation", { name: "Settings" })).toBeVisible();
});

test("O opens the original posting in a new tab", async ({ page, context }) => {
  await page.goto("/jobs/job-one");
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
  const opened = context.waitForEvent("page");
  await page.keyboard.press("o");
  const tab = await opened;
  expect(tab.url()).toContain("example.com/jobs/");
});

test("X marks the open job, then Shift+ArrowDown picks the next", async ({ page }) => {
  await page.goto("/jobs/job-one");
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
  await page.keyboard.press("x");
  await expect(page.getByRole("heading", { name: "2 jobs", exact: true })).toHaveCount(0);
  await page.keyboard.press("Shift+ArrowDown");
  await expect(page.getByRole("heading", { name: "2 jobs", exact: true })).toBeVisible();
  // With several picked, X lets go of them.
  await page.keyboard.press("x");
  await expect(page.getByRole("heading", { name: "2 jobs", exact: true })).toHaveCount(0);
});

test("⌘A picks every loaded job, and ⌘K then acts on them", async ({ page }) => {
  await page.goto("/jobs/job-one");
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.getByRole("heading", { name: "3 jobs", exact: true })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("dialog").getByText("3 jobs", { exact: true })).toBeVisible();
  await page.getByRole("option", { name: /Clear the selection/ }).click();
  await expect(page.getByRole("heading", { name: "3 jobs", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Engineer 1" })).toBeVisible();
});

test("? opens the Shortcuts page, which the palette also links", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-job-id="job-two"]')).toBeVisible();
  await page.keyboard.press("?");
  await expect(page).toHaveURL(/\/settings\/shortcuts$/);
  await expect(page.getByRole("heading", { name: "Keyboard shortcuts" })).toBeVisible();
  await expect(page.getByText("Keys with ⌘ always work.")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox").fill("shortcuts");
  await expect(page.getByRole("option", { name: /Keyboard shortcuts/ })).toBeVisible();
});

test("single keys wait while a field has focus", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-job-id="job-two"]')).toBeVisible();
  await page.keyboard.press("/");
  const search = page.getByRole("searchbox", { name: "Search jobs or companies" });
  await search.fill("g");
  await page.keyboard.press("p");
  await expect(page).not.toHaveURL(/\/profile/);
});
