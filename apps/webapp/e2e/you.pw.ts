import { expect, test } from "./fixtures";
import { installApiMocks } from "./api-mocks";

// Port plan 4.5–4.8: You, Account, Feedback, Preferences, Onboarding and
// Alerts against mocked API responses.

type Write = { method: string; path: string; body: unknown };
const guest = (page: import("@playwright/test").Page) => page.route("**/api/v2/me", (route) => route.fulfill({
  status: 200, contentType: "application/json",
  body: JSON.stringify({ user: { id: "guest", name: "", role: "user", created_at: "2026-01-01" }, session: { state: "guest" }, account: null, is_admin: false }),
}));

test("You summarizes each setting, and Appearance applies at once and sticks", async ({ page }) => {
  await installApiMocks(page);
  await page.goto("/you");
  // Each row is named by its label and described by where it stands.
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Job preferences", exact: true })).toHaveAccessibleDescription(/All career stages/);
  await expect(main.getByRole("link", { name: "Account", exact: true })).toHaveAccessibleDescription(/avery@example.com/);
  await expect(main.getByRole("link", { name: "Admin workspace", exact: true })).toBeVisible();

  await page.getByRole("combobox", { name: "Appearance" }).selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  await page.getByRole("combobox", { name: "Appearance" }).selectOption("dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await expect(page.getByRole("combobox", { name: "Appearance" })).toHaveValue("dark");
});

test("preferences autosave a moment after a change and can reset", async ({ page }) => {
  const writes: Write[] = [];
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await page.goto("/settings/preferences");
  await page.getByRole("button", { name: "Internships" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toHaveCount(1);
  const saved = writes.filter((write) => write.path === "/preferences").at(-1)?.body as { search_profile: { target_levels: string[] } };
  expect(saved.search_profile.target_levels).toEqual(["new_grad", "early_career", "mid_career"]);

  // Career stage keeps at least one.
  await page.getByRole("button", { name: "New grad" }).click();
  await page.getByRole("button", { name: /Mid-career/ }).click();
  await page.getByRole("button", { name: /Early/ }).click();
  await expect(page.getByRole("button", { name: /Early/ })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Reset to defaults" }).click();
  await expect(page.getByRole("button", { name: "Internships" })).toHaveAttribute("aria-pressed", "true");
});

test("quiet autosave still exposes a failed write and Retry preserves the change", async ({ page }) => {
  const writes: Write[] = [];
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  let fail = true;
  await page.route("**/api/v2/preferences", async (route) => {
    if (fail && route.request().method() === "PUT") {
      return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Try again" }) });
    }
    await route.fallback();
  });
  await page.goto("/settings/preferences");
  await page.getByRole("button", { name: "Internships" }).click();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Not saved" })).toHaveCount(1);
  fail = false;
  await page.getByRole("button", { name: /Retry saving/ }).click();
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
  await expect.poll(() => writes.filter((write) => write.path === "/preferences").at(-1)?.body)
    .toMatchObject({ search_profile: { target_levels: ["new_grad", "early_career", "mid_career"] } });
  await page.reload();
  await expect(page.getByRole("button", { name: "Internships" })).toHaveAttribute("aria-pressed", "false");
});

test("alerts: the account switch saves; the device row reflects the browser", async ({ page }) => {
  const writes: Write[] = [];
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await page.goto("/settings/alerts");
  await page.getByRole("switch", { name: "Job alerts" }).click();
  await expect.poll(() => writes.find((write) => write.path === "/push/settings")?.body).toEqual({ enabled: true, push_enabled: true });
  await expect(page.getByText("This device")).toBeVisible();
});

test("a guest signs in with an emailed code, with validation first", async ({ page }) => {
  const writes: Write[] = [];
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await guest(page);
  await page.goto("/settings/account");
  await expect(page.getByText("Browsing as a guest")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with Apple" })).toHaveCount(0);
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await page.getByLabel("Email").fill("avery@example.com");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText("Code sent to avery@example.com.", { exact: false })).toBeVisible();
  expect(writes.find((write) => write.path === "/auth/email/code/start")?.body).toEqual({ email: "avery@example.com" });
  await expect(page.getByRole("button", { name: "Resend code" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter the 6-digit code.")).toBeVisible();
  await page.route("**/api/v2/auth/email/code/verify", (route) => route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "That code isn't right", code: "wrong_code" }) }));
  await page.getByLabel("Code").fill("123456");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("That code isn't right")).toBeVisible();
});

test("configured Apple sign-in starts through a normal same-origin POST", async ({ page }) => {
  await installApiMocks(page);
  await page.route("**/api/v2/me", (route) => route.fulfill({ status: 200, contentType: "application/json",
    body: JSON.stringify({ user: { id: "guest", name: "", role: "user", created_at: "2026-01-01" }, session: { state: "guest" }, account: null,
      is_admin: false, features: { web_apple_sign_in_enabled: true } }) }));
  const starts: string[] = [];
  await page.route("**/api/v2/auth/apple/web/start", (route) => {
    starts.push(route.request().method());
    return route.fulfill({ status: 303, headers: { location: "/settings/account?apple=cancelled" } });
  });
  await page.goto("/settings/account");
  await page.getByRole("button", { name: "Sign in with Apple" }).click();
  await expect(page.getByText("Browsing as a guest")).toBeVisible();
  await expect.poll(() => starts).toEqual(["POST"]);
  await expect.poll(() => new URL(page.url()).searchParams.has("apple")).toBe(false);
});

test("Apple callback errors are announced once and retain unrelated query parameters", async ({ page }) => {
  await installApiMocks(page);
  await guest(page);
  await page.goto("/settings/account?apple=error&source=test");
  const message = page.getByLabel("Notifications").getByText("Apple sign-in didn't finish. Try again.", { exact: true });
  await expect(message).toBeVisible();
  await expect(message).toHaveCount(1);
  await expect.poll(() => new URL(page.url()).searchParams.has("apple")).toBe(false);
  expect(new URL(page.url()).searchParams.get("source")).toBe("test");
});

test("feedback needs a subject, sends, and returns to You", async ({ page }) => {
  const writes: Write[] = [];
  await installApiMocks(page, { onWrite: (write) => writes.push(write) });
  await page.goto("/you/feedback");
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByText("Add a short subject.")).toBeVisible();
  await page.getByLabel("Subject").fill("Dark mode for the resume preview");
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page).toHaveURL("/you");
  expect(writes.find((write) => write.path === "/interactions/feedback")?.body)
    .toMatchObject({ submission_type: "feature_request", title: "Dark mode for the resume preview" });
});

test("the feed offers setup until it's done; finishing saves the search and returns", async ({ page }) => {
  const writes: Write[] = [];
  await installApiMocks(page, { searchProfile: { onboarding_completed_at: null, onboarding_version: 0 }, onWrite: (write) => writes.push(write) });
  await page.goto("/jobs");
  await page.getByRole("link", { name: "Set up" }).click();
  await expect(page).toHaveURL("/welcome");
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);

  await expect(page.getByRole("heading", { name: "What are you looking for?" })).toBeVisible();
  await page.getByRole("button", { name: "Internships" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Where can you work?" })).toBeFocused();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Add your resume" })).toBeVisible();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("heading", { name: "Hear about new jobs first" })).toBeVisible();
  await page.getByRole("button", { name: "Show my jobs" }).click();
  await expect(page).toHaveURL("/jobs");

  const last = writes.filter((write) => write.path === "/preferences").at(-1)?.body as { search_profile: Record<string, unknown> };
  expect(last.search_profile.onboarding_version).toBe(3);
  expect(last.search_profile.onboarding_completed_at).toEqual(expect.any(String));
  expect(last.search_profile.target_levels).toEqual(["new_grad", "early_career", "mid_career"]);
  await expect(page.getByRole("link", { name: "Set up" })).toHaveCount(0);
});
