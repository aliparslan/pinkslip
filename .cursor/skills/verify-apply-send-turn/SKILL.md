---
name: verify-apply-send-turn
description: "Model-check two Greenhouse auto-apply sends to one company. Use when a change touches ApplySendWorkflow, sendsTurn, or the code-email handoff, and before trusting that only one code is on its way."
---

# Verify the apply-send turn

Two Greenhouse applications to one company must not both have a code on the way. The code before `a3d0cefa` started them together (three Twitch sends, every code went to one). The workflow today waits, then starts the later send anyway.

This checks the order of those steps with TLA+ and TLC, through the `/statechart` skill. TLC 1.7.4 is the jar `/statechart` pins. TLC 1.8.0's SANY XML makes `/statechart` throw. Java 21 is enough. If `mise` is not installed, set `TLA2TOOLS` to a 1.7.4 `tla2tools.jar` and `JAVA` to a Java 11+ binary, which is the fallback `/statechart` prints.

## When a change touches this

Read the diff. Re-run the check when it edits any of:

- `worker/apply/send-workflow.ts` — `ApplySendWorkflow.run`
- `worker/apply/sends.ts` — `sendsTurn`

The model was last confirmed against commit `710227e05bfabaebf515016cc7a1b81690ea0a55`. If those files have changed since that commit, read them before trusting a pass, and move this commit forward only after the model still describes them.

## Run

Follow `/statechart`. Do not invent TLC flags. Point it at:

- spec: `verify/apply-send-turn/ApplySendTurn.tla`
- view: `verify/apply-send-turn/view.mjs`
- configs, one run each, each with its own empty output directory:
  - `verify/apply-send-turn/Current.cfg` — the workflow as written (`Wait`, `FallThrough`)
  - `verify/apply-send-turn/Past.cfg` — no waiting, the code before `a3d0cefa`
  - `verify/apply-send-turn/Held.cfg` — waiting that never gives up; not the code

`bun test tests/apply-send-turn-model.test.ts` checks that the workflow source still falls through into `runSend` after the wait loop. If that test fails because the loop now returns, the code changed: update the model, do not weaken `OneCodeOnItsWay`.

## How to read the result

`OneCodeOnItsWay` means a company has at most one send filling a form or waiting for a code.

- **Current.cfg** exits 1. `OneCodeOnItsWay` breaks. The shortest path is: the first send opens the form, the later send waits until its checks are used up, then it opens the form too. In the file that is the `for` loop over `TURN_CHECKS` in `ApplySendWorkflow.run`, which does not return, and the `open, fill and submit` step after it. `MaxChecks` is 2 here. The code uses 80 checks, 15 seconds apart. The shape is the same at 80.
- **Past.cfg** exits 1. `OneCodeOnItsWay` breaks in two steps: both sends open the form, and neither waits. That is the Twitch failure from `a3d0cefa`.
- **Held.cfg** exits 0. Both `OneCodeOnItsWay` and `NoDeadlock` hold. `FallThrough` is false in this config only. A pass here does not mean the workflow is safe.

`NoDeadlock` holds in all three because a finished pair can stutter (`Rest`). That stutter is not a product step.

A counterexample that is not one of those two paths is either a new bug or a model that no longer matches the code. Read `sendsTurn` and the workflow loop before editing the invariant.

## What this does not cover

- Sends to different companies, dry runs, and non-Greenhouse boards. `sendsTurn` returns true for those immediately.
- The 20-minute `updated_at` staleness in `sendsTurn`. The model never ages a send out, so it does not show a later send starting because the earlier one looks dead.
- `submitting` is folded into "filling the form". `done` folds every finished status.
- Code delivery (`sendForCodeEmail`) is not a step. The invariant is only that two sends are not in the window where a code can arrive.
- The check does not run the Worker. `tests/apply-sends.test.ts` covers `sendsTurn` on a database. This check covers the order the workflow allows around that function.

## Keeping it true

After a change you re-checked, set the sync commit in this file to that commit. Do not move it forward just because the check still fails the same way: confirm the loop and `sendsTurn` still match `Start`, `WaitATurn`, and `ItsTurn`.

`/maintain-formal-verification-skill` is how to bring this back in line when the covered files changed and nobody re-ran the check.
