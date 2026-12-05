import { describe, expect, it } from "bun:test";
import { keepAxeViolations } from "../apps/webapp/e2e/axe-filter";

describe("axe on the pink primary button", () => {
  it("ignores its color contrast and keeps every other rule", () => {
    const kept = keepAxeViolations([
      { id: "color-contrast", nodes: [{ target: ['button[data-variant="primary"]'] }] },
      { id: "button-name", nodes: [{ target: ['button[data-variant="primary"]'] }] },
      { id: "color-contrast", nodes: [{ target: ["p"] }] },
    ]);
    expect(kept.map((violation) => violation.id)).toEqual(["button-name", "color-contrast"]);
    expect(kept[1]!.nodes[0]!.target).toEqual(["p"]);
  });
});
