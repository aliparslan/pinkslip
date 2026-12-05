import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The same step the workflow takes: start if it is your turn, or, when the
 * code falls through, once the checks are used up. */
function mayStart(turn: boolean, checks: number, maxChecks: number, fallThrough: boolean): boolean {
  return turn || (fallThrough && checks >= maxChecks);
}

describe("the send-turn model against the workflow", () => {
  const source = readFileSync(join(import.meta.dir, "../worker/apply/send-workflow.ts"), "utf8");

  it("still opens the form after the wait loop, which is the fall-through TLC finds", () => {
    const loopAt = source.indexOf("for (let check = 0; check < TURN_CHECKS");
    const openAt = source.indexOf('step.do("open, fill and submit"');
    expect(loopAt).toBeGreaterThan(0);
    expect(openAt).toBeGreaterThan(loopAt);
    const between = source.slice(loopAt, openAt);
    expect(between).not.toContain("return");
    expect(mayStart(false, 2, 2, true)).toBe(true);
    expect(mayStart(false, 2, 2, false)).toBe(false);
  });
});
