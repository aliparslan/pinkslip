import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.pw.ts",
  outputDir: "../../.playwright-results/react",
  // Every test fakes the API in its own page, so tests share nothing and
  // run side by side, within a file too. Workers default to half the cores.
  fullyParallel: true,
  reporter: process.env.CI ? [["line"], ["github"]] : "line",
  // The screenshot baselines are drawn on macOS and can't match Linux's
  // font rendering; CI runs those tests for their behaviour only.
  ignoreSnapshots: Boolean(process.env.CI),
  // The dev server serves ~500 module files one by one; a 2-core CI runner
  // takes about 5s before a page's first API call, so waits get more room.
  ...(process.env.CI ? { timeout: 60_000, expect: { timeout: 15_000 } } : {}),
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "bun run dev",
    // The tests fake the API in the browser only, so the server draws pages
    // signed out, as before server-side sessions (src/platform/request-hints.ts).
    env: { VITE_SERVER_RENDERS_SIGNED_OUT: "1" },
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI,
    // A cold CI runner bundles every dependency before the first page.
    timeout: process.env.CI ? 180_000 : 60_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
