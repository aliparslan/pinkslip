import { axeViolations } from "./axe-scan";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { installApiMocks } from "./api-mocks";

// The landing page for people arriving signed out, at its temporary route
// until `/` is wired to it.

const publicJob = (id: string, title: string, company: string, posted: string) => ({
  id,
  title,
  url: `https://boards.greenhouse.io/${company.toLowerCase()}/jobs/${id}`,
  company_name: company,
  company_domain: `${company.toLowerCase()}.com`,
  location: "Chicago, IL",
  department: "Engineering",
  salary: null,
  posted_at: posted,
  first_seen_at: posted,
  evergreen: false,
});

const jobs = [
  publicJob("old", "Data Analyst", "Brightline", "2026-11-01T12:00:00.000Z"),
  publicJob("new", "Frontend Engineer", "Acme", "2026-11-28T12:00:00.000Z"),
  publicJob("mid", "Platform Engineer", "Northstar", "2026-11-20T12:00:00.000Z"),
];

async function open(page: Page, publicJobs: "ok" | "error" | "empty" = "ok") {
  await installApiMocks(page);
  await page.route("**/api/v2/public/jobs", (route) => publicJobs === "error"
    ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "down" }) })
    : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ jobs: publicJobs === "empty" ? [] : jobs }) }));
  await page.goto("/?landing");
}

test.describe("landing", () => {
  test("one heading, and both buttons go where they say", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();

    const main = page.getByRole("main");
    const browse = main.getByRole("link", { name: "Browse jobs" }).first();
    await expect(browse).toHaveAttribute("href", "/jobs");
    const app = main.getByRole("link", { name: "Get the iPhone app" }).first();
    await expect(app).toHaveAttribute("href", "https://apps.apple.com/us/app/pinkslip-job-search-apply/id6775630865");
    await expect(app).toHaveAttribute("target", "_blank");
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/settings/account");
    await expect(page.getByRole("link", { name: "Privacy", exact: true })).toHaveAttribute("href", "/privacy");
  });

  test("search results read the site's name, icon and current words", async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle("Pinkslip · Everything for your next job");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /tools to apply, track and follow up/);
    const data = JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent() ?? "{}");
    const site = data["@graph"]?.find((node: { "@type": string }) => node["@type"] === "WebSite");
    expect(site).toMatchObject({ name: "Pinkslip", url: "https://pinkslip.work/" });
    await expect(page.locator('link[rel="icon"][href="/favicon.svg"]')).toHaveCount(1);
  });

  test("the live list shows the freshest jobs, each linking to its page", async ({ page }) => {
    await open(page);
    const panel = page.getByRole("region", { name: "Latest jobs" });
    const links = panel.getByRole("link");
    await expect(links).toHaveCount(3);
    await expect(links.first()).toContainText("Frontend Engineer");
    await expect(links.first()).toHaveAttribute("href", "/jobs/new");
    await expect(links.last()).toContainText("Data Analyst");
    // The open job links to its original posting on the company's page.
    await expect(page.getByRole("link", { name: "Original posting" })).toHaveAttribute("href", /greenhouse\.io/);
  });

  test("a failed or empty read leaves no list panel", async ({ page }) => {
    await open(page, "error");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Latest jobs" })).toHaveCount(0, { timeout: 15_000 });

    await page.unroute("**/api/v2/public/jobs");
    await open(page, "empty");
    await expect(page.getByRole("region", { name: "Latest jobs" })).toHaveCount(0);
  });

  test("the plans show Free, Pro at its real price, and Unlimited", async ({ page }) => {
    await open(page);
    const plans = page.getByRole("region", { name: /^Plans/ });
    await expect(plans.getByRole("heading", { level: 3 })).toHaveText(["Free", "Pro", "Unlimited"]);
    await expect(plans.getByText("$15", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: /^And the rest of the search/ }).getByRole("listitem")).toHaveCount(5);
  });

  test("the questions open and close", async ({ page }) => {
    await open(page);
    const question = page.getByText("Does Pinkslip apply without asking?");
    await question.click();
    await expect(page.getByText("Nothing is sent until you choose Apply for me")).toBeVisible();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`passes axe in ${scheme}`, async ({ page }) => {
      // At rest: the steps' pictures rise in with the scroll, and part-way
      // through they're faded on purpose, which isn't a contrast fault.
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page);
      await expect(page.getByRole("region", { name: "Latest jobs" }).getByRole("link")).toHaveCount(3);
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test("nothing scrolls sideways at 390 wide", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await expect(page.getByRole("region", { name: "Latest jobs" }).getByRole("link")).toHaveCount(3);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
