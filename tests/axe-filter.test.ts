import { describe, expect, it } from "bun:test";
import { keepAxeViolations } from "../apps/webapp/e2e/axe-filter";

const pink = { html: '<button type="submit" class="root" data-variant="primary">Save</button>', target: ['button[type="submit"]'] };

describe("axe on the pink primary button", () => {
  it("ignores its color contrast and keeps every other rule", () => {
    const kept = keepAxeViolations([
      { id: "color-contrast", nodes: [pink] },
      { id: "button-name", nodes: [pink] },
      { id: "color-contrast", nodes: [{ html: "<p>Low</p>", target: ["p"] }] },
    ]);
    expect(kept.map((violation) => violation.id)).toEqual(["button-name", "color-contrast"]);
    expect(kept[1]!.nodes[0]!.target).toEqual(["p"]);
  });

  it("knows the button by its markup, not by axe's selector", () => {
    const secondary = { html: '<button type="submit" data-variant="secondary">Go</button>', target: ['button[type="submit"]'] };
    expect(keepAxeViolations([{ id: "color-contrast", nodes: [pink, secondary] }])[0]!.nodes).toEqual([secondary]);
  });

  it("ignores text whose background is the pink button", () => {
    const label = {
      html: '<span class="_label_16pqx_119">Browse jobs</span>', target: ["._label_16pqx_119"],
      any: [{ relatedNodes: [{ html: '<a class="root" data-variant="primary" href="/jobs"><span>Browse jobs</span></a>' }] }],
    };
    const elsewhere = { html: "<span>Low</span>", target: ["span"], any: [{ relatedNodes: [{ html: "<div>Grey</div>" }] }] };
    expect(keepAxeViolations([{ id: "color-contrast", nodes: [label, elsewhere] }])[0]!.nodes).toEqual([elsewhere]);
  });
});
