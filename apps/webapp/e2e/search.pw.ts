import { expect, test } from "./fixtures";
import { installApiMocks, mockJob, type MockJob } from "./api-mocks";

// Jobs at /jobs, the landing page at /, and search as its own page.

const jobs: MockJob[] = [
  mockJob("job-a", { title: "Frontend Engineer", company_name: "Acme Corporation", company_id: "acme" }),
  mockJob("job-b", { title: "Platform Engineer", company_name: "Northstar Labs", company_id: "northstar" }),
  mockJob("job-c", { title: "Data Analyst", company_name: "Brightline", company_id: "brightline" }),
];

// The switch only renders once the page has hydrated and the session is in, so
// typing before it would be lost.
const ready = (page: import("@playwright/test").Page) => expect(page.getByRole("radio", { name: "All jobs" })).toBeVisible();

const field = (page: import("@playwright/test").Page) => page.getByRole("searchbox", { name: "Search jobs or companies" });

test("Jobs is at /jobs", async ({ page }) => {
  await installApiMocks(page, { jobs });
  await page.goto("/jobs");
  await expect(page.getByRole("heading", { level: 1, name: "Jobs" })).toBeVisible();
  await expect(page.locator('[data-job-id="job-b"]')).toBeVisible();
});

test("/ is the landing page for a visitor or guest and goes on to Jobs for an account", async ({ page }) => {
  await installApiMocks(page, { jobs });
  await page.route("**/api/v2/me", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ user: null, session: { state: "anonymous" }, account: null, is_admin: false }),
  }));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "One place for your whole job search." })).toBeVisible();
  await expect(page).toHaveURL("/");

  // A guest (a session but no account) still gets the landing page.
  const guest = await page.context().newPage();
  await installApiMocks(guest, { jobs });
  await guest.route("**/api/v2/me", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ user: null, session: { state: "guest" }, account: null, is_admin: false }),
  }));
  await guest.goto("/");
  await expect(guest.getByRole("heading", { level: 1, name: "One place for your whole job search." })).toBeVisible();
  await expect(guest).toHaveURL("/");

  // The default test session is signed in to an account.
  const signedIn = await page.context().newPage();
  await installApiMocks(signedIn, { jobs });
  await signedIn.goto("/");
  await expect(signedIn).toHaveURL(/\/jobs$/);
  await expect(signedIn.locator('[data-job-id="job-b"]')).toBeVisible();
});

test("the old search link opens the search", async ({ page }) => {
  await installApiMocks(page, { jobs });
  await page.goto("/jobs?q=engineer");
  await expect(page).toHaveURL(/\/search\?q=engineer/);
  await expect(field(page)).toHaveValue("engineer");
});

test("/ opens the search page, with Search current in the rail", async ({ page }) => {
  await installApiMocks(page, { jobs });
  await page.goto("/jobs");
  await expect(page.locator('[data-job-id="job-b"]')).toBeVisible();
  const rail = page.getByRole("navigation", { name: "Main navigation" });
  await expect(rail.getByRole("link", { name: "Jobs", exact: true })).toHaveAttribute("aria-current", "page");

  await page.keyboard.press("/");
  await expect(page).toHaveURL(/\/search/);
  await expect(field(page)).toBeFocused();
  await expect(rail.getByRole("link", { name: "Search", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(rail.getByRole("link", { name: "Jobs", exact: true })).not.toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Search titles, companies and places")).toBeVisible();
});

test("typing lands in the URL and the request, and Esc goes back to Jobs", async ({ page }) => {
  const requests: URL[] = [];
  await installApiMocks(page, { jobs, onJobsRequest: (url) => requests.push(url) });
  await page.goto("/search");
  await ready(page);
  await field(page).fill("platform");
  await expect(page).toHaveURL(/[?&]q=platform/);
  await expect.poll(() => requests.at(-1)?.searchParams.get("q")).toBe("platform");
  await expect(page.getByRole("list", { name: "Search results" })).toBeVisible();
  await expect(page.locator('[data-job-id="job-b"]')).toBeVisible();

  await page.reload();
  await expect(field(page)).toHaveValue("platform");

  // A result opens beside the list, which stays the search.
  await page.locator('[data-job-id="job-b"]').click();
  await expect(page).toHaveURL(/\/jobs\/job-b\?from=search/);
  await expect(page.getByRole("heading", { level: 1, name: "Platform Engineer" })).toBeVisible();
  await expect(field(page)).toHaveValue("platform");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/search\?q=platform/);

  await field(page).press("Escape");
  await expect(page).toHaveURL(/\/jobs$/);
});

test("the switch to All jobs drops the saved search's refinements from the request", async ({ page }) => {
  const requests: URL[] = [];
  await installApiMocks(page, { jobs, onJobsRequest: (url) => requests.push(url) });
  await page.goto("/search?q=engineer&loc=remote&min=150");
  await expect.poll(() => requests.at(-1)?.searchParams.get("locations")).toBe("Remote");
  expect(requests.at(-1)?.searchParams.get("min_salary")).toBe("150000");

  await page.getByRole("radio", { name: "All jobs" }).click();
  await expect(page).toHaveURL(/[?&]in=all/);
  await expect.poll(() => requests.at(-1)?.searchParams.get("q")).toBe("engineer");
  expect(requests.at(-1)?.searchParams.get("locations")).toBeNull();
  expect(requests.at(-1)?.searchParams.get("min_salary")).toBeNull();

  // Switching back keeps what was in the URL (the answer may come from cache).
  await page.getByRole("radio", { name: "Matching your search" }).click();
  await expect(page).not.toHaveURL(/in=all/);
  await expect(page).toHaveURL(/loc=remote/);
  await expect(page.getByRole("radio", { name: "Matching your search" })).toBeChecked();
});

test("a search is remembered, shown with nothing typed, and can be removed", async ({ page }) => {
  await installApiMocks(page, { jobs });
  await page.goto("/search");
  await ready(page);
  await field(page).fill("platform");
  await field(page).press("Enter");
  await field(page).fill("");
  await expect(page).not.toHaveURL(/q=/);

  const recent = page.getByRole("list", { name: "Recent searches" });
  await expect(recent.getByRole("button", { name: "platform", exact: true })).toBeVisible();
  await page.reload();
  await expect(recent.getByRole("button", { name: "platform", exact: true })).toBeVisible();

  await recent.getByRole("button", { name: "platform", exact: true }).click();
  await expect(page).toHaveURL(/[?&]q=platform/);
  await field(page).fill("");

  await recent.getByRole("row").or(recent.getByRole("listitem")).first().hover();
  await recent.getByRole("button", { name: "Remove platform" }).click();
  await expect(page.getByRole("list", { name: "Recent searches" })).toHaveCount(0);
});

test("Jobs' sort is an icon with its own menu, and the \"…\" menu only edits the search", async ({ page }) => {
  const requests: URL[] = [];
  await installApiMocks(page, { jobs, onJobsRequest: (url) => requests.push(url) });
  await page.goto("/jobs");
  await expect(page.locator('[data-job-id="job-b"]')).toBeVisible();

  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Edit your search…" })).toBeVisible();
  await expect(page.getByRole("menuitemcheckbox", { name: "Newest" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Sort", exact: true }).focus();
  await expect(page.getByText("Sort", { exact: true }).last()).toBeVisible();
  await page.getByRole("button", { name: "Sort", exact: true }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Newest" })).toBeVisible();
  await page.getByRole("menuitemcheckbox", { name: "Highest pay" }).click();
  await expect(page).toHaveURL(/[?&]sort=pay/);
  await expect.poll(() => requests.at(-1)?.searchParams.get("sort")).toBe("pay");

  // The Search button goes to the search page, carrying the filters.
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/search/);
  await expect(page).toHaveURL(/sort=pay/);
});
