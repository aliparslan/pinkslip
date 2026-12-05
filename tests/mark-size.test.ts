import { describe, expect, it } from "bun:test";
import { markSide } from "../apps/webapp/src/features/shell/mark-size";
import { checkBrandMark } from "../scripts/check-repo-rules";

describe("the on-screen mark", () => {
  it("never draws the small cut that the rail and the footer used", () => {
    expect(markSide(22)).toBe(24);
    expect(markSide(20)).toBe(24);
    expect(markSide(24)).toBe(24);
    expect(markSide(28)).toBe(28);
  });

  it("rejects the component that passed the size straight through", () => {
    const old = `export function BrandMark({ size = 32 }: { size?: number }) {\n  const src = size < 40 ? "/brand/mark-small.svg" : "/brand/mark.svg";\n  return <img width={size} height={size} src={src} />;\n}`;
    expect(checkBrandMark("apps/webapp/src/features/shell/BrandMark.tsx", old)[0]).toContain("markSide()");
  });
});
