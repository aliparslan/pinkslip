# Pinkslip

The website is `apps/webapp`. The API is the Hono worker. The iOS app is `apps/native`.

Before changing UI, read that app's kit catalog and reuse what is there. If a screen needs something the kit lacks, add it to the kit.

Colors, type, space, radius, and motion come from `packages/tokens`. A raw value belongs in `packages/tokens/src/tokens.ts`.

Do not push, deploy, publish an over-the-air update, or run a remote migration unless the owner asked for that change.

A wrench icon or a "coming soon" row is a roadmap signal. Leave it.

Ask the owner before an architectural or visual plan. End a finished chunk with numbered flows the owner can run locally.
