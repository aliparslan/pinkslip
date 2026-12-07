import { describe, expect, it } from "bun:test";
import { stageDateField } from "../apps/webapp/src/features/applications/dates";

describe("an application's stage date in its field", () => {
  it("keeps an interview saved with only its day as that day, all day", () => {
    expect(stageDateField("interview", "2026-12-08")).toBe("2026-12-08");
  });

  it("gives an interview with a time its day and time", () => {
    const at = new Date(2026, 11, 8, 14, 30);
    expect(stageDateField("interview", at.toISOString())).toBe("2026-12-08T14:30");
  });

  it("gives other stages their day", () => {
    expect(stageDateField("assessment", "2026-12-08")).toBe("2026-12-08");
    expect(stageDateField("interview", null)).toBe("");
  });
});
