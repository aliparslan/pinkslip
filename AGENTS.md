# Pinkslip

Job discovery, alerts and applying for new grads and early-career people.
`worker/` is the Hono API on Cloudflare Workers + D1 (crons, queues),
`apps/webapp` the website (TanStack Start), `apps/native` the Expo iOS app;
`shared/` and `packages/` hold code they share.

`bun run check`, `bun test` and `bun run build` enforce this repository's
mechanical rules (commit messages, kit boundaries, tokens, styling, icons).
When one fails, its message says the fix.

- Ask the owner before pushing, deploying, publishing an over-the-air update
  or applying a remote migration. Commit to `main` (no pull requests) under
  the owner's configured git identity.
- Screens are built from the kits: `apps/webapp/src/ui` on the web
  (`src/kit` is retiring) and `apps/native/src/ui` on iOS. Add a missing
  part to the kit instead of a one-off variant in a screen.
- Raw values live only in `packages/tokens/src/tokens.ts`.
- Wrench icons and "coming soon" rows are roadmap signals, not dead code.
