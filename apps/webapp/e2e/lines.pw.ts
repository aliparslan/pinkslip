import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// The Jobs list in the app kit's look (`src/ui`; task 1, step 1 of
// docs/web-people-and-tasks-2026-11-12.md), on the /_kit-list fixtures. The
// clock is held at local noon so the dated headings and ages don't move.

const NOON = new Date(2026, 10, 13, 12, 0, 0);
const MARK = "Pinkslip can apply for you";
type Look = "As the app" | "One line";

async function open(page: Page, viewport: { width: number; height: number }, look: Look) {
  await page.clock.setFixedTime(NOON);
  await page.setViewportSize(viewport);
  await page.goto("/_kit-list");
  await page.getByRole("button", { name: look, exact: true }).click();
}

const rowHeight = async (page: Page, id: string) => (await page.locator(`[data-job-id="${id}"]`).boundingBox())?.height;

test("on a wide screen each job is one line, under what's new and then by date", async ({ page }) => {
  await open(page, { width: 1440, height: 900 }, "One line");
  const list = page.getByRole("list", { name: "Jobs" });

  // The demo's last look was five hours before noon. Each heading ends in its count.
  const headings = list.getByRole("heading", { level: 2 });
  await expect(headings.nth(0)).toHaveText(/^New since 7:00\sAM\s*1$/);
  await expect(headings.nth(1)).toHaveText(/^Earlier today\s*1$/);
  await expect(headings.nth(2)).toHaveText(/^Earlier this week\s*21$/);

  // The kit's list-row height.
  expect(await rowHeight(page, "demo-1")).toBe(44);
  const first = page.locator('[data-job-id="demo-1"]');
  await expect(first.getByText("2h", { exact: true })).toBeVisible();
  // The full timing stays for screen readers.
  await expect(first).toContainText("Posted 2h ago");

  // Greenhouse can be sent; Lever opens the employer's site.
  await expect(first.getByRole("img", { name: MARK })).toBeVisible();
  await expect(page.locator('[data-job-id="demo-2"]').getByRole("img", { name: MARK })).toHaveCount(0);

  // The list is still a list of jobs, numbered through the headings.
  await expect(list.getByRole("listitem").first()).toHaveAttribute("aria-posinset", "1");
});

test("columns line up: every age ends on the count's edge, and the bot marks stand in one column", async ({ page }) => {
  await open(page, { width: 1440, height: 900 }, "One line");
  const right = (selector: string) => page.locator(selector).evaluateAll((elements) => elements.map((element) => Math.round(element.getBoundingClientRect().right)));
  const left = (selector: string) => page.locator(selector).evaluateAll((elements) => elements.map((element) => Math.round(element.getBoundingClientRect().left)));
  const count = (await right('[role="list"] h2 > :last-child'))[0];
  expect(new Set(await right('[data-job-id] [data-row-end]'))).toEqual(new Set([count]));
  expect(new Set(await left(`[data-job-id] [role="img"][aria-label="${MARK}"]`)).size).toBe(1);

  // On hover the row's menu takes the age's place.
  const first = page.locator('[data-job-id="demo-1"]');
  await first.hover();
  await expect(first.locator("[data-row-end]")).toBeHidden();
  await expect(page.getByRole("button", { name: /^Actions for Frontend Engineer at Acme Corporation/ })).toBeVisible();
});

test("the app's two-line row, for comparison", async ({ page }) => {
  await open(page, { width: 1440, height: 900 }, "As the app");
  // A logo's height plus the padding, and the hairline under it: the app's Jobs row.
  expect(await rowHeight(page, "demo-1")).toBeGreaterThanOrEqual(64);
  expect(await rowHeight(page, "demo-1")).toBeLessThanOrEqual(65);
});

test("a narrow list gets the app's row whatever the density", async ({ page }) => {
  await open(page, { width: 390, height: 844 }, "One line");
  expect(await rowHeight(page, "demo-1")).toBeGreaterThanOrEqual(64);
  expect(await rowHeight(page, "demo-1")).toBeLessThanOrEqual(65);
  // The headings are the app's, so the phone has them too.
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(/^New since/);
  await expect(page.locator('[data-job-id="demo-1"]')).toContainText("Acme Corporation");
});

for (const theme of ["dark", "light"] as const) {
  test(`one-line list screenshot: ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await open(page, { width: 1440, height: 900 }, "One line");
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`lines-1440-${theme}.png`, { maxDiffPixelRatio: 0.002 });
  });
}
