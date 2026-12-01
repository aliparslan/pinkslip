import { expect, test } from "./fixtures";
import { installApiMocks, mockJob } from "./api-mocks";

// The computer's split of You (owner, 2026-11-30): Companies and Profile in
// the rail, Settings at its foot, each with its own menu beside the page.

const rail = (page: import("@playwright/test").Page) => page.getByRole("navigation", { name: "Main navigation" });

test("the wide rail has Companies, Profile and Settings, and no You", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { jobs: [mockJob("job-one", { title: "Engineer 1" })] });
  await page.goto("/jobs");
  for (const name of ["Search", "Jobs", "Tracker", "Companies", "Profile", "Help and feedback", "Settings"]) {
    await expect(rail(page).getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(rail(page).getByRole("link", { name: "You", exact: true })).toHaveCount(0);
  await rail(page).getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/account$/);
  await expect(rail(page).getByRole("link", { name: "Settings", exact: true })).toHaveAttribute("aria-current", "page");
  // Settings' own menu, with the open page marked.
  const menu = page.getByRole("navigation", { name: "Settings" });
  await expect(menu.getByRole("link")).toHaveText(["Account", "Job preferences", "Alerts", "Appearance", "Shortcuts"]);
  await expect(menu.getByRole("link", { name: "Account" })).toHaveAttribute("aria-current", "page");
  await menu.getByRole("link", { name: "Alerts" }).click();
  await expect(page).toHaveURL(/\/settings\/alerts$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alerts");
  await rail(page).getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page).toHaveURL(/\/profile\/resume$/);
  await expect(page.getByRole("navigation", { name: "Profile" }).getByRole("link", { name: "Resume" })).toHaveAttribute("aria-current", "page");
  await rail(page).getByRole("link", { name: "Companies", exact: true }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Companies");
});

test("/settings/appearance changes the theme", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/settings/appearance");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Appearance");
  const theme = page.getByLabel("Theme", { exact: true });
  await theme.selectOption("dark");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.mode)).toBe("dark");
  await theme.selectOption("light");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.mode)).toBe("light");
});

test("Jobs' … menu opens Job preferences", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, { jobs: [mockJob("job-one", { title: "Engineer 1" })] });
  await page.goto("/jobs");
  await expect(page.locator('[data-job-id="job-one"]')).toBeVisible();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Edit your search…" }).click();
  await expect(page).toHaveURL(/\/settings\/preferences$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Job preferences");
});

test("phones keep the three tabs and You, and the new pages still open", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiMocks(page, { jobs: [mockJob("job-one", { title: "Engineer 1" })] });
  await page.goto("/jobs");
  const tabs = rail(page);
  for (const name of ["Jobs", "Tracker", "You"]) await expect(tabs.getByRole("link", { name, exact: true })).toBeVisible();
  for (const name of ["Search", "Companies", "Profile", "Settings", "Help and feedback"]) {
    await expect(tabs.getByRole("link", { name, exact: true })).toBeHidden();
  }
  await tabs.getByRole("link", { name: "You", exact: true }).click();
  await expect(page).toHaveURL(/\/you$/);
  await expect(page.getByRole("heading", { level: 1, name: "You" })).toBeVisible();
  // A new route works at phone width, with Back to You.
  await page.goto("/settings/appearance");
  await expect(page.getByRole("heading", { level: 1, name: "Appearance" })).toBeVisible();
  await page.getByRole("link", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/you$/);
});
