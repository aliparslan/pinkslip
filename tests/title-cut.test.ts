import { describe, expect, it } from "bun:test";
import { titleCut } from "../apps/webapp/src/ui/title-cut";
import { checkTitleMeasure } from "../scripts/check-repo-rules";

describe("a cut job title", () => {
  it("fades only past a pixel, and only as far as the hidden width", () => {
    expect(titleCut(0)).toBeNull();
    expect(titleCut(1)).toBeNull();
    expect(titleCut(10)).toBe("0.25");
    expect(titleCut(40)).toBe("1");
    expect(titleCut(80)).toBe("1");
  });

  it("rejects the measure that ran only when the title string changed", () => {
    const old = `useLayoutEffect(() => {\n  node.style.setProperty("--_cut", String(Math.min(hidden / 40, 1)));\n}, [title]);`;
    const errors = checkTitleMeasure("apps/webapp/src/ui/JobRow.tsx", old);
    expect(errors.join("\n")).toContain("titleCut()");
    expect(errors.join("\n")).toContain("unread, density");
  });
});
