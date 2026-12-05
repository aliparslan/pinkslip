# Website features

The website is `apps/webapp` on port 3000. These are the surfaces a change is most likely to touch. Each file says how a person reaches it and how Playwright drives it.

- [Landing](landing.md) — public home. Proven by `drive.mjs`.
- [Jobs](jobs.md) — the feed at `/jobs`. Needs the API.
- [A job](job.md) — one posting at `/jobs/$jobId`. Needs the API.
- [Account](account.md) — sign-in at `/you/account`. Needs the API to finish.
- [Today](today.md) — signed-in desktop list at `/today`. Needs the API.
