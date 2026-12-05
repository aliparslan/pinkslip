---
name: verify-webapp
description: "Launch the Pinkslip website and drive it in a browser. Use when a change touches apps/webapp, before trusting a UI change, and when the dev server, session, or a public page looks wrong."
---

# Verify the website

The website is `apps/webapp` (TanStack Start). It listens on `http://127.0.0.1:3000`. The API is a separate Worker (`bun run dev:api`). The iOS app is `apps/native` and is not what this skill drives.

## Launch

From the repository root, with `bun` on `PATH`:

```bash
bun run dev
```

That applies local D1 migrations, then starts one Vite server. On a fresh checkout Wrangler asks before applying migrations. Answer `Y`. A second Vite in the same `apps/webapp` is refused (`scripts/one-webapp-dev-server.ts`) because both would share `node_modules/.vite`.

`bun install` once if `node_modules` is missing. Playwright's Chromium is `cd apps/webapp && bunx playwright install chromium`.

## Doctor

With the server up:

```bash
bun .cursor/skills/verify-webapp/doctor.mjs
```

It fails unless `/` returns 200 and contains "Everything for your next job.", and `/privacy` returns 200 and contains "Privacy policy".

## Drive

```bash
bun .cursor/skills/verify-webapp/drive.mjs
```

Opens `/`, checks the landing heading, opens Privacy from the footer, checks "Privacy policy", and writes `.cursor/skills/verify-webapp/evidence/landing-privacy.txt` plus a screenshot beside it. The text file is the record. Leave it in place when you stop the server.

## Cleanup

Stop the Vite process you started. Do not delete `.cursor/skills/verify-webapp/evidence/`. Do not start a second webapp dev server to "clean up" the first.

## What else exists

The feature map is `features/` next to this file. Landing and the legal pages render without the API. Jobs, a job, Today, and sign-in call `/api/v2` and need `bun run dev:api` (and a local D1 that migrations have applied). The Playwright suite under `apps/webapp/e2e` stubs that API; this skill does not.

## Keeping it true

`/maintain-verification-skill` is how to bring this back when the launch command, the port, or a mapped feature's path has drifted.
