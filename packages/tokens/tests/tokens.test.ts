import { describe, expect, test } from "bun:test";
import { checkOutputs } from "../scripts/generate";
import { oklchToNative, parseOklch } from "../src/oklch";
import { chrome, ui } from "../src/native";
import type { SpaceToken, ThemeName, UiColorToken, UiTypeRole } from "../src/types";

describe("generated token files", () => {
  test("are current with the source of truth", () => {
    expect(checkOutputs()).toEqual([]);
  });
});

describe("oklch conversion", () => {
  test("converts opaque colors to hex", () => {
    expect(oklchToNative("oklch(1 0 0)")).toBe("#ffffff");
    expect(oklchToNative("oklch(0 0 0)")).toBe("#000000");
  });

  test("keeps alpha as rgba", () => {
    expect(oklchToNative("oklch(1 0 0 / 0.1)")).toBe("rgba(255, 255, 255, 0.1)");
  });

  test("rejects colors outside sRGB instead of gamut-mapping them", () => {
    expect(() => oklchToNative("oklch(0.7 0.4 30)")).toThrow(/outside sRGB/);
  });

  test("accepts only the plain oklch() form", () => {
    expect(parseOklch("oklch(0.5 0.1 200)")).toEqual({ l: 0.5, c: 0.1, h: 200, alpha: 1 });
    expect(() => parseOklch("rgb(0 0 0)")).toThrow();
  });
});

describe("native values", () => {
  test("every mode defines every color and shadow", () => {
    for (const group of [ui.color, ui.shadow, chrome]) {
      const dark = Object.keys(group.dark).sort();
      for (const mode of Object.keys(group) as ThemeName[]) {
        expect(Object.keys(group[mode]).sort()).toEqual(dark);
      }
    }
  });

  test("a mode keeps what it does not override", () => {
    expect(ui.color.contrast.bg).toBe(ui.color.dark.bg);
    expect(ui.color.lightContrast.bg).toBe(ui.color.light.bg);
    expect(ui.color.light.bg).not.toBe(ui.color.dark.bg);
  });

  test("shadows keep their geometry and get converted colors", () => {
    for (const mode of Object.keys(ui.shadow) as ThemeName[]) {
      for (const value of Object.values(ui.shadow[mode])) {
        expect(value).not.toContain("oklch");
        expect(value).toMatch(/\dpx/);
      }
    }
  });

  test("union types stay aligned with runtime keys", () => {
    const tone: UiColorToken = "ink-3";
    const gap: SpaceToken = "4";
    const role: UiTypeRole = "footnote";
    expect(ui.color.dark[tone]).toBeString();
    expect(ui.space[gap]).toBe(16);
    expect(ui.type[role].size).toBeNumber();
  });
});
