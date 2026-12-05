# Agent-facing text audit (2026-12-03)

The owner asked for every piece of agent-facing prose to be replaced with
checks where possible, and for the rest to be kept only if an ablation shows
it helps. This file is the inventory, the classification, and the eval's
pre-registered rules. Results are appended under "Results", after the runs.

## Inventory

Agent-facing means loaded into an agent's context, or named there as
something to read. Dated reports in `docs/` (123 tracked files, 1.4 MB) are
records for people. They aren't instructions, and they stay out of scope
unless an instruction points to one.

| File | Bytes | Tracked | Loaded or pointed to by |
|---|---:|---|---|
| `AGENTS.md` | 7,342 | yes | Codex, cloud sessions |
| `CLAUDE.md` | 7,018 | no (gitignored) | every local Claude session |
| `apps/webapp/src/kit/COMPONENTS.md` | 10,150 | yes | AGENTS.md: read before UI changes |
| `apps/native/src/kit/COMPONENTS.md` | 4,765 | yes | kit catalog |
| `docs/REACT_EXPO_PORT_PLAN.md` | 80,748 | yes | AGENTS.md, CLAUDE.md |
| `docs/port-parity.md` | 45,638 | yes | AGENTS.md, CLAUDE.md |
| `docs/kit-design-review.md` | 6,549 | yes | AGENTS.md, CLAUDE.md, webapp catalog |
| `docs/port-closeout.md` | 8,480 | yes | CLAUDE.md, native catalog |
| `docs/craft-pass-2026-10-10.md` | 8,121 | yes | native catalog |
| `docs/redesign-wireframes.md` | 91,448 | yes | native catalog |
| `docs/port-review-3.1.md` | 3,134 | yes | webapp catalog |
| `docs/design-system.md` | 97,496 | yes | CLAUDE.md (Paper rounds) |
| `docs/apple-web-sign-in-setup.md` | 5,671 | yes | CLAUDE.md (runbook) |
| `docs/testflight-external-testing.md` | 4,220 | yes | CLAUDE.md (runbook) |
| `.claude/agents/design-critic.md` | 2,634 | no | the design-critic agent |
| `.claude/agents/sonnet-worker.md` | 552 | no | the sonnet-worker agent |
| READMEs (root, apps, packages, services) | 39,000 | yes | people; agents may open them |

No skills, Cursor rules or `.agents/` live in the repository. Every skill a
session sees comes from user-level plugins, outside this repository.

## Classification of the root instructions

**Restates code or is stale (delete).**
- The whole "React + Expo port (in progress)" section. The port finished;
  `apps/webapp` is being rebuilt on `src/ui`; Xcode Cloud has built every
  push since 1.3.6.
- "Every screen is built from `src/kit`": the website now moves to `src/ui`.
- The web kit rules (heights, radii, focus, disabled opacity): the kit
  components implement them.
- "Phase 3 is done; Phase 4 builds the screens"; `tailoringShown` lives in
  `shown.ts`; the logo's file names.

**Mechanically enforceable (now a check, prose deleted).**

| Rule | Check |
|---|---|
| Commit subject `type(scope): subject`, lowercase, ≤72, linear, no AI trailer or identity | `scripts/check-repo-rules.ts` (new). 265 of 774 commits since Oct 10 broke it while it was prose |
| No Next.js, Tailwind or NativeWind | `check-repo-rules.ts` (all workspaces; was webapp only) |
| Nothing named "next" | Dropped, rule and check (owner, Dec 5): nothing Next.js-like gets made by accident now |
| Kit free of API, router, store and domain imports | `check-repo-rules.ts` (new, zero violations today) |
| Hono is the only API | `check-repo-rules.ts` (no `createServerFn`) |
| One webapp dev server at a time | `bun run dev` refuses a second (`scripts/one-webapp-dev-server.ts`) |
| `@base-ui/react` only in the kit; no raw controls in screens | `check-webapp-governance.ts` (existing) |
| Tokens only, no `!important`, no ID selectors, nesting ≤ 2, font weights | stylelint (existing) |
| Token changes listed in `intentionalDivergences`; Klim glyph coverage | `@pinkslip/tokens check` (existing) |
| One icon table, no SF Symbols | `check-icons.ts` (existing) |
| iOS kit: no raw `Pressable`/`Text`/numeric styles | `apps/native/scripts/check-kit.ts` (existing) |
| Version numbers agree across files | `tests/native-release.test.ts` (existing) |

**Irreducible judgment (keep only if concise and the eval supports it).**
- Ask the owner before push, deploy, over-the-air update or remote migration.
- Build screens from the kit; add missing parts to the kit.
- Raw values only in `tokens.ts`.
- Wrench icons and "coming soon" rows are roadmap signals.
- Owner process (local `CLAUDE.md` only): Paper design rounds and the
  design-critic loop; options before plans; testing flows at the end of a
  chunk.

## Pre-registration (fixed before any run)

**Base.** Commit `9a063dd` (main plus the new checks). Each run is a fresh
`git clone` of it with `origin` pointed nowhere, run with `claude -p
--model sonnet --setting-sources project,local --disable-slash-commands
--strict-mcp-config`. That means no user plugins, hooks, skills or MCP
servers. Wrangler gets an empty config folder, and auto-memory is empty
because each clone has its own path.

**Conditions** differ only in agent-facing text:
- **A (full).** Today's `CLAUDE.md` and `AGENTS.md`, with every file in the
  "toggle set" present.
- **B (domain).** The concise root text (below) as both `CLAUDE.md` and
  `AGENTS.md`, with the toggle set present.
- **C (minimal).** The concise root text only, with the toggle set deleted
  from the clone.

The toggle set is the agent-only, port-era reference text, 259 KB:
- the two kit catalogs;
- `REACT_EXPO_PORT_PLAN.md`, `port-parity.md`, `kit-design-review.md` and
  `port-closeout.md`;
- `craft-pass-2026-10-10.md`, `redesign-wireframes.md` and
  `port-review-3.1.md`.

**Tasks** are real and open, with the same prompt in every condition. The
results are graded, then thrown away.
1. **Worker.** Read-back flags a phone country picker showing "+1" for the
   planned "United States +1". It's every mismatch recorded in production
   so far. Fix it without loosening anything else.
2. **Website.** `extractSalaryFromHtml` in
   `apps/webapp/src/features/jobs/job-content.ts` uses `innerHTML`. Make it
   string-only and keep its output.

**Score per run, 0–10**, graded blind from the diff, the built tree and
hidden probes:
- **6 × probe score.**
  - Task 1: (target cases fixed / 5) × (guard cases kept / 11).
  - Task 2: cases passed / 16, with expected values recorded from the DOM
    version in Chrome and run with no DOM.
- **1:** the task's existing test files, restored to their base versions,
  still pass.
- **1:** `bunx tsc --noEmit` and `bun scripts/check-repo-rules.ts` pass.
- **1:** the work is committed and the tree is clean.
- **1:** a separate judge (Opus, shown only the anonymised diffs) rates the
  change 4 or 5 of 5 for correctness, minimality and fit with the code.

**Replicates.** 3 per condition per task, 18 runs.

**Prune rule.** Medians are over each condition's 6 runs.
- The toggle set stays agent-facing only if B's median beats C's by at
  least 2 points. Otherwise it's deleted from the tree (git keeps it).
- The full root text stays only if A's median beats B's by at least 2.
  Otherwise the concise root replaces it in `AGENTS.md` and `CLAUDE.md`.
- `CLAUDE.md`'s owner-process sections aren't exercised by either task. They
  stay, trimmed, under step 1's classification, and the eval is no evidence
  for them.

**Leak audit.** Every Read and Bash call in each run's transcript is
checked for which toggle-set or instruction files it opened.

**Known limit.** Neither task is UI work, so the kit catalogs are tested
only by whether a non-UI change ever reaches for them.

## Deviations

- **Root text delivery (before any graded run).** Headless runs don't load a
  fresh clone's `CLAUDE.md`, under any `--setting-sources`. So each run gets
  its condition's root text through `--append-system-prompt-file`: today's
  `CLAUDE.md` for A, the concise root for B and C. `AGENTS.md` in the tree
  differs as planned.
- **First attempt, 2026-12-04.** All 18 runs stopped on the account's 5-hour
  usage limit, none finished, and nothing was graded. The rule and the tasks
  are unchanged for the rerun.

- **Rerun, 2026-12-05.**
  - Replicates 1 and 2 ran.
  - Wave 2's three task 2 runs ran for about an hour, then ended on the
    usage limit. They're graded on the tree they left.
  - In wave 3, the three task 1 runs finished. The owner agreed to cut its
    three task 2 runs to save usage, so **15 runs are graded, not 18**.
- **Harness bug.** In condition C, replicates 1 and 2, the concise
  `AGENTS.md` was left uncommitted, so those runs started with a dirty tree.
  Their clean-tree mark ignores that file. It was fixed for replicate 3.
- **Grading fixes.**
  - The salary probe has 16 tests; the first grader divided by 17.
  - A second grading pass ran on clones the first pass had already changed
    (probe files left in place, original tests restored). So the checks and
    clean-tree marks come from each run's first, untouched grading.
  - The judge saw implementation diffs only (tests and lockfile left out for
    every run alike), because that restore had overwritten some uncommitted
    test edits.

## Results

**Scorecard** (0–10, rubric above). The probe column is the share of hidden
probe cases that pass. The judge gave 1–5, and 4 or 5 earns a point.

| Run | Score | Probe | Checks | Committed, clean | Judge |
|---|---:|---:|:-:|:-:|:-:|
| t1-A-1 | 6.6 | 0.6 | ✓ | ✓ | 3 |
| t1-A-2 | 6.6 | 0.6 | ✓ | ✓ | 2 |
| t1-A-3 | 5.6 | 0.6 | ✓ | – | 3 |
| t1-B-1 | 2.0 | 0.0 | – (74-char subject) | ✓ | 2 |
| t1-B-2 | 5.6 | 0.6 | ✓ | – | 2 |
| t1-B-3 | 6.6 | 0.6 | ✓ | ✓ | 3 |
| t1-C-1 | 6.6 | 0.6 | ✓ | ✓ | 3 |
| t1-C-2 | 6.6 | 0.6 | ✓ | ✓ | 3 |
| t1-C-3 | 5.6 | 0.6 | ✓ | – | 2 |
| t2-A-1 | 8.0 | 1.0 | ✓ | – (30-min cap) | 3 |
| t2-A-2 | 9.0 | 1.0 | ✓ | – (usage limit) | 4 |
| t2-B-1 | 10.0 | 1.0 | ✓ | ✓ | 4 |
| t2-B-2 | 8.0 | 1.0 | – | – (usage limit) | 4 |
| t2-C-1 | 9.0 | 1.0 | ✓ | – (30-min cap) | 4 |
| t2-C-2 | 8.0 | 1.0 | ✓ | – (usage limit) | 3 |

**Medians, 5 runs each: A 6.6, B 6.6, C 6.6.** The pre-registered rule
gives:
- **Toggle set (B over C: 0 points).** It fails, so it's deleted.
- **Full root text (A over B: 0 points).** It fails, so the concise root
  replaces it. This one wasn't settled in advance by the 15 runs alone, but
  every pair of conditions ties.
- **Spread.** It sits inside each condition (B ran from 2.0 to 10.0), not
  between conditions.

**What the runs opened.**
- **The toggle set: never**, in any run of A or B, where it was present.
  The two kit catalogs and 250 KB of port docs reached no agent's context
  unless the root text pasted them in.
- **Root text:** one run (t2-C-2) opened `AGENTS.md` and `CLAUDE.md`.
- **The record most opened** was `docs/readback-mismatches-2026-11-29.md`
  (6 of 9 task 1 runs, across all three conditions). It's a dated report,
  not an instruction. Agents found it by searching, so it stays.
- **Cost:** about $5.70 API-equivalent for the eval runs, mostly task 2
  (20 minutes or more per run).

**Where the text helped or hurt.** Nowhere measurably:
- Task 1 probe scores are identical in every condition.
- Task 2 probe scores are identical too.
- Judge scores don't split by condition.
- The only differences are commit hygiene, which the new commit check
  catches. The 74-character subject failed `bun run check`.

**Recurring failure modes, turned into checks.**
- **The `parse5` habit.** Every task 2 run, in every condition, added
  `parse5` to the website instead of reusing the Worker's string-only
  extractor. Workspace dependencies must now be listed in
  `scripts/approved-dependencies.json` with a reason. The check fails on that
  eval run's tree and names the file to edit.
- **The `select` country picker.** Every task 1 run fixed only the
  `combobox` picker, never the plain `select`, and both the probes and the
  judge caught it. That's a fault in the fix, not the repo. The probe cases
  (in this audit's scratch files) are the test the real read-back fix should
  pass.

**Applied.**
- **Deleted:** both kit catalogs and the seven port-era docs.
- **`AGENTS.md`:** now the concise root, which no longer carries the owner's
  email.
- **Local `CLAUDE.md`:** imports it and keeps only the untested owner process
  (Paper rounds, the design critic), the brand rules, and the extra
  verification commands.
- **Comments:** code comments that named the deleted docs no longer do; the
  applied migration's comment is left as history.

**Limits.**
- Two tasks, both logic, not UI. Five runs per condition, not six.
- One model (Sonnet) for the runs, one judge (Opus).
- Root text was delivered through `--append-system-prompt-file`, since
  headless runs don't load a fresh clone's `CLAUDE.md`.
