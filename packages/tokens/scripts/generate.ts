/**
 * Generates the web stylesheet, native token values and kit prop unions from
 * `src/tokens.ts`. Run `bun run generate` after changing the source, or
 * `bun run generate --check` to verify the committed files are current.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { oklchToNative } from "../src/oklch";
import {
  breakpoints,
  colorScheme,
  deskDark,
  deskLayer,
  deskLight,
  deskMotion,
  deskSize,
  deskSpaceAliases,
  deskTypeAliases,
  uiContrast,
  uiContrastLight,
  uiDark,
  uiFont,
  uiLight,
  uiMotion,
  radiusAliases,
  uiRadius,
  uiSize,
  uiSpace,
  uiSpaceHalf,
  uiType,
  uiWeight,
} from "../src/tokens";

const packageRoot = join(import.meta.dir, "..");
const REM_BASE = 16;

type TokenMap = Record<string, string>;
type NativeValue = string | number | NativeValue[] | { [key: string]: NativeValue };

/** Dark is the base set; the others override it, as the stylesheet cascades. */
function cascade(dark: TokenMap, light: TokenMap, contrast: TokenMap, contrastLight: TokenMap) {
  return {
    dark: { ...dark },
    light: { ...dark, ...light },
    contrast: { ...dark, ...contrast },
    lightContrast: { ...dark, ...light, ...contrastLight },
  } satisfies Record<string, TokenMap>;
}

const uiModes = cascade(uiDark, uiLight, uiContrast, uiContrastLight);
const modeNames = Object.keys(uiModes) as (keyof typeof uiModes)[];

const UI_PREFIX = "--ui-";
const UI_SHADOW_PREFIX = "--ui-shadow-";
const uiColorNames = Object.keys(uiDark).filter((name) => !name.startsWith(UI_SHADOW_PREFIX));
const uiShadowNames = Object.keys(uiDark).filter((name) => name.startsWith(UI_SHADOW_PREFIX));

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/([a-z])(\d)/g, "$1-$2");
const rem = (points: number) => `${Math.round((points / REM_BASE) * 10000) / 10000}rem`;

/**
 * The kit's sizes for the web (`uiType`, `uiSpace`, `uiRadius`, `uiSize`).
 * A point is a CSS pixel. Type is in rem, so it follows the browser's text
 * size as the app follows the iPhone's; tracking is in em. `system` is the
 * tab label's face and has no use on the web.
 */
function uiScalars(): TokenMap {
  const map: TokenMap = { "--ui-font-display": uiFont.display, "--ui-font-text": uiFont.text };
  for (const [name, weight] of Object.entries(uiWeight)) map[`--ui-weight-${name}`] = String(weight);
  const roles = uiType as Record<string, TypeRole>;
  for (const [role, type] of Object.entries(roles)) {
    if (type.desk) Object.assign(map, typeScalars(`--ui-type-${kebab(role)}`, type.desk));
    if (type.touch && type.face !== "system") Object.assign(map, typeScalars(`--ui-type-touch-${kebab(role)}`, type.touch));
  }
  for (const [name, { role, density }] of Object.entries(deskTypeAliases)) {
    const { size, line } = roles[role][density]!;
    Object.assign(map, typeScalars(`--ui-desk-type-${kebab(name)}`, { size, line }));
  }
  for (const [step, points] of Object.entries(uiSpace)) map[`--ui-space-${step}`] = `${points}px`;
  for (const [step, points] of Object.entries(uiSpaceHalf)) map[`--ui-space-${step.replace(".", "-")}`] = `${points}px`;
  for (const [name, at] of Object.entries(uiRadius) as [string, { touch?: number; desk?: number }][]) {
    if (name === "full") { map["--ui-radius-full"] = `${at.desk}px`; continue; }
    if (at.desk !== undefined) map[`--ui-radius-${name}`] = `${at.desk}px`;
    if (at.touch !== undefined) map[`--ui-radius-touch-${name}`] = `${at.touch}px`;
  }
  for (const [name, role] of Object.entries(radiusAliases)) map[`--ui-radius-${name}`] = `${uiRadius[role].touch}px`;
  for (const [name, points] of Object.entries(uiSize)) map[`--ui-size-${kebab(name)}`] = `${points}px`;
  return map;
}

interface TypeSize { size: number; line: number; tracking?: number }
interface TypeRole { face: string; touch?: TypeSize; desk?: TypeSize }

/** One role at one density: size and line in rem, tracking (when it has
 * one) in em. */
function typeScalars(name: string, { size, line, tracking }: TypeSize): TokenMap {
  const map: TokenMap = { [`${name}-size`]: rem(size), [`${name}-line`]: rem(line) };
  if (tracking !== undefined) map[`${name}-tracking`] = tracking === 0 ? "0" : `${round(tracking / size)}em`;
  return map;
}

/** iOS reads each role at the phone's size. */
function nativeType(): NativeValue {
  return Object.fromEntries(Object.entries(uiType as Record<string, TypeRole>)
    .filter(([, type]) => type.touch)
    .map(([role, type]) => [role, { face: type.face, size: type.touch!.size, line: type.touch!.line, tracking: type.touch!.tracking ?? 0 }]));
}

/** The website's desktop sizes (`desk*` in tokens.ts), as `--ui-desk-*`. */
function deskScalars(): TokenMap {
  const map: TokenMap = {};
  for (const [name, points] of Object.entries(deskSize)) map[`--ui-desk-size-${kebab(name)}`] = `${points}px`;
  for (const [name, step] of Object.entries(deskSpaceAliases)) map[`--ui-desk-space-${name}`] = `${uiSpaceHalf[step]}px`;
  for (const [name, at] of Object.entries(uiRadius) as [string, { desk?: number }][]) {
    if (name !== "full" && at.desk !== undefined) map[`--ui-desk-radius-${name}`] = `${at.desk}px`;
  }
  for (const [name, order] of Object.entries(deskLayer)) map[`--ui-desk-layer-${kebab(name)}`] = `${order}`;
  for (const [name, value] of Object.entries(deskMotion)) {
    map[`--ui-desk-motion-${kebab(name)}`] = Array.isArray(value) ? `cubic-bezier(${value.join(", ")})` : name === "pressScale" ? `${value}` : `${value}ms`;
  }
  return map;
}

function declarations(map: TokenMap, indent: string): string {
  return Object.entries(map)
    .map(([name, value]) => `${indent}${name}: ${value};`)
    .join("\n");
}

function rule(selector: string, map: TokenMap, indent = "  "): string {
  return [
    `${indent}${selector} {`,
    declarations(map, `${indent}  `),
    `${indent}}`,
  ].join("\n");
}

export function renderCss(): string {
  return `/* Generated by scripts/generate.ts from src/tokens.ts. Do not edit by hand. */
@layer reset, tokens, base, kit, app;

@layer tokens {
${rule(":root", { "color-scheme": colorScheme.dark, ...uiScalars(), ...uiDark, ...deskScalars(), ...deskDark })}

${rule('[data-mode="light"]', { "color-scheme": colorScheme.light, ...uiLight, ...deskLight })}

  /* WKWebView does not consistently expose iOS Increase Contrast through the
     media query, so the native bridge mirrors it as a data attribute too. */
${rule(':root[data-ios-contrast="more"]', uiContrast)}

${rule(':root[data-mode="light"][data-ios-contrast="more"]', uiContrastLight)}

  @media (prefers-contrast: more) {
${rule(":root", uiContrast, "    ")}

${rule(':root[data-mode="light"]', uiContrastLight, "    ")}
  }
}
`;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** React Native takes CSS box-shadow strings; only the colors need converting. */
const toBoxShadow = (value: string) => value.replace(/oklch\([^)]*\)/g, (color) => oklchToNative(color));

function uiValues(map: TokenMap, names: string[], prefix: string, convert: (value: string) => string): Record<string, NativeValue> {
  return Object.fromEntries(names.map((name) => [name.slice(prefix.length), convert(map[name])]));
}

const byMode = (render: (mode: keyof typeof uiModes) => string) =>
  modeNames.map((mode) => `${indent(2)}${tsKey(mode)}: ${render(mode)},`);

function renderUi(): string {
  return [
    `/** The kit's values: colours and shadows per mode, the rest shared. */`,
    `export const ui = {`,
    `${indent(1)}color: {`,
    ...byMode((mode) => tsValue(uiValues(uiModes[mode], uiColorNames, UI_PREFIX, oklchToNative), 2)),
    `${indent(1)}} satisfies Record<ThemeName, Record<UiColorToken, string>>,`,
    `${indent(1)}shadow: {`,
    ...byMode((mode) => tsValue(uiValues(uiModes[mode], uiShadowNames, UI_SHADOW_PREFIX, toBoxShadow), 2)),
    `${indent(1)}} satisfies Record<ThemeName, Record<UiShadowToken, string>>,`,
    `${indent(1)}type: ${tsValue(nativeType(), 1)},`,
    `${indent(1)}space: ${tsValue(uiSpace as unknown as NativeValue, 1)},`,
    `${indent(1)}radius: ${tsValue(nativeRadius(), 1)},`,
    `${indent(1)}size: ${tsValue(uiSize, 1)},`,
    `${indent(1)}motion: ${tsValue(uiMotion as unknown as NativeValue, 1)},`,
    `} as const;`,
  ].join("\n");
}

function renderNative(): string {
  const sections = [
    `export const breakpoints = ${tsValue(breakpoints)} as const;`,
    renderUi(),
  ];
  return `/**
 * Generated by scripts/generate.ts from src/tokens.ts. Do not edit by hand.
 *
 * Colors convert to hex/rgba; sizes are point numbers. Modes mirror the web
 * cascade: \`light\`, \`contrast\` and \`lightContrast\` override \`dark\`.
 */
import type { ThemeName, UiColorToken, UiShadowToken } from "./types";

${sections.join("\n\n")}
`;
}

function renderTypes(): string {
  const sections = [
    `export type ThemeName = ${union(modeNames)};`,
    `export type BreakpointToken = ${union(Object.keys(breakpoints))};`,
    `export type SpaceToken = ${union(Object.keys(uiSpace))};`,
    `export type UiColorToken = ${union(uiColorNames.map((name) => name.slice(UI_PREFIX.length)))};`,
    `export type UiShadowToken = ${union(uiShadowNames.map((name) => name.slice(UI_SHADOW_PREFIX.length)))};`,
    `export type UiTypeRole = ${union(Object.keys(nativeType() as object))};`,
  ];
  return `/**
 * Generated by scripts/generate.ts from src/tokens.ts. Do not edit by hand.
 *
 * Prop-value unions shared by the web and native kits, so an off-scale value
 * is a type error on both platforms.
 */
${sections.join("\n")}
`;
}

function union(values: readonly string[]): string {
  return values.map((value) => JSON.stringify(value)).join(" | ");
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const tsKey = (key: string) => (IDENTIFIER.test(key) ? key : JSON.stringify(key));
const indent = (depth: number) => "  ".repeat(depth);

/** iOS reads each role's `touch` radius, and the old names beside them. */
function nativeRadius(): Record<string, number> {
  const radius: Record<string, number> = {};
  for (const [name, at] of Object.entries(uiRadius) as [string, { touch?: number }][]) if (at.touch !== undefined) radius[name] = at.touch;
  for (const [name, role] of Object.entries(radiusAliases)) radius[name] = uiRadius[role].touch;
  return radius;
}

function tsValue(value: NativeValue, depth = 0): string {
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => tsValue(item)).join(", ")}]`;
  const entries = Object.entries(value);
  if (entries.length === 0) return "{}";
  return [
    `{`,
    ...entries.map(([key, item]) => `${indent(depth + 1)}${tsKey(key)}: ${tsValue(item, depth + 1)},`),
    `${indent(depth)}}`,
  ].join("\n");
}

export const outputs = {
  "src/tokens.css": renderCss,
  "src/native.ts": renderNative,
  "src/types.ts": renderTypes,
} as const;

export function checkOutputs(): string[] {
  const drifted: string[] = [];
  for (const [path, render] of Object.entries(outputs)) {
    const existing = existsSync(join(packageRoot, path)) ? readFileSync(join(packageRoot, path), "utf8") : null;
    if (existing !== render()) drifted.push(path);
  }
  return drifted;
}

export function writeOutputs(): void {
  for (const [path, render] of Object.entries(outputs)) {
    writeFileSync(join(packageRoot, path), render());
  }
}

if (import.meta.main) {
  if (process.argv.includes("--check")) {
    const drifted = checkOutputs();
    if (drifted.length > 0) {
      console.error(`Generated token files are out of date:\n  ${drifted.join("\n  ")}\nRun: bun --filter @pinkslip/tokens generate`);
      process.exit(1);
    }
    console.log("Generated token files are up to date.");
  } else {
    writeOutputs();
    console.log("Generated src/tokens.css, src/native.ts and src/types.ts.");
  }
}
