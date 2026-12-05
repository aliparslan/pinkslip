# Landing

The public home. A visitor who is not signed in stays here. `/?landing` shows it even when signed in.

## Sub-features

- The pitch and the "Browse jobs" link to `/jobs`.
- "Get the iPhone app" and "Sign in" (`/you/account`).
- The legal footer: Privacy, Terms, Support.
- A "Latest jobs" region when the public jobs API answers. It is absent when that request fails. The rest of the page still renders.

## How to get to it

Open the site root. A signed-in person is sent to Today or Jobs unless the URL has `?landing`.

## Driving it with Playwright

`bun .cursor/skills/verify-webapp/drive.mjs` opens `/`, checks the level-1 heading "Everything for your next job.", clicks Privacy in the footer, and checks the level-1 heading "Privacy policy".

## Gotchas

- The session request to `/api/v2/me` can fail. The landing page still renders.
- One Vite server per checkout. A second `bun run dev` in `apps/webapp` exits.
- Latest jobs needs the API worker. The heading and the legal links do not.
