import { describe, expect, test } from "bun:test";
import { join, resolve } from "node:path";
import { checkWebappDependencies, checkWebappSource, checkWebappStylesheet } from "../scripts/check-webapp-governance";

const sourceRoot = resolve(import.meta.dir, "../apps/webapp/src");
const kitFile = join(sourceRoot, "ui/Button.tsx");
const routeFile = join(sourceRoot, "routes/index.tsx");

describe("webapp governance", () => {
  test("allows Base UI imports under the kit only", () => {
    expect(checkWebappSource(kitFile, `import { Button } from "@base-ui/react/button";`)).toEqual([]);
    expect(checkWebappSource(routeFile, `import { Button } from "@base-ui/react/button";`)).toHaveLength(1);
    expect(checkWebappSource(routeFile, `const BaseButton = await import("@base-ui/react/button");`)).toHaveLength(1);
  });

  test("rejects string-literal class names", () => {
    expect(checkWebappSource(routeFile, `<div className="job" />`)).toHaveLength(1);
    expect(checkWebappSource(routeFile, `<div className={'job'} />`)).toHaveLength(1);
    expect(checkWebappSource(routeFile, "<div className={`job`} />")).toHaveLength(1);
    expect(checkWebappSource(routeFile, `<div className={styles.job} />`)).toEqual([]);
    expect(checkWebappSource(routeFile, "<div className={`job ${extra}`} />")).toEqual([]);
  });

  test("allows only custom-property inline styles", () => {
    expect(checkWebappSource(routeFile, `<div style={{ "--progress": progress }} />`)).toEqual([]);
    expect(checkWebappSource(routeFile, `<div style={{ color: "red" }} />`)).toHaveLength(1);
    expect(checkWebappSource(routeFile, `<div style={{ width, color: "red" }} />`)).toHaveLength(2);
    expect(checkWebappSource(routeFile, `<div style={{ ...placement, "--progress": progress }} />`)).toEqual([]);
    expect(checkWebappSource(routeFile, `<div style="color: red" />`)).toHaveLength(1);
    expect(checkWebappSource(routeFile, `<div style={placementStyle} />`)).toEqual([]);
  });

  test("keeps form controls in the kit", () => {
    expect(checkWebappSource(routeFile, `<button type="button">Save</button>`)).toHaveLength(1);
    expect(checkWebappSource(routeFile, `<form><input /><select></select><textarea /></form>`)).toHaveLength(3);
    expect(checkWebappSource(kitFile, `<button type="button" />`)).toEqual([]);
    expect(checkWebappSource(join(sourceRoot, "ui/Sheet.tsx"), `import { Dialog } from "@base-ui/react/dialog";`)).toEqual([]);
    expect(checkWebappSource(routeFile, `<Button variant="primary">Save</Button>`)).toEqual([]);
    // A screen that wrote its own before the rule keeps it until it moves.
    expect(checkWebappSource(join(sourceRoot, "features/resume/Resume.tsx"), `<input />`)).toEqual([]);
  });

  test("rejects Tailwind dependencies and imports", () => {
    expect(checkWebappDependencies("package.json", JSON.stringify({ dependencies: { tailwindcss: "1" } }))).toHaveLength(1);
    expect(checkWebappDependencies("package.json", JSON.stringify({ devDependencies: { "@tailwindcss/vite": "1" } }))).toHaveLength(1);
    expect(checkWebappDependencies("package.json", JSON.stringify({ dependencies: { react: "1" } }))).toEqual([]);
    expect(checkWebappSource(routeFile, `import "@tailwindcss/vite";`)).toHaveLength(1);
  });

  test("a stylesheet that moves something answers Reduce Motion", () => {
    const sheet = join(sourceRoot, "ui/Part.module.css");
    const guard = "@media (prefers-reduced-motion: reduce) { .root { transition-property: opacity; } }";
    // A fade moves nothing.
    expect(checkWebappStylesheet(sheet, ".root { transition: opacity 150ms linear, color 150ms; }")).toEqual([]);
    expect(checkWebappStylesheet(sheet, "@keyframes in { from { opacity: 0; } } .root { animation: in 200ms; }")).toEqual([]);
    // A slide, a resize, a press and a transition of everything do.
    for (const moving of [
      ".root { transition: opacity 150ms, transform 150ms; }",
      ".root { transition: width var(--ui-desk-motion-base); }",
      ".root { transition: scale 150ms; }",
      ".root { transition: 150ms; }",
      ".root { transition: var(--ui-desk-motion-hover) linear; }",
      ".root { transition-property: opacity, translate; }",
      "@keyframes in { from { transform: translateY(8px); } } .root { animation: in 200ms; }",
    ]) {
      expect(checkWebappStylesheet(sheet, moving)).toHaveLength(1);
      expect(checkWebappStylesheet(sheet, `${moving} ${guard}`)).toEqual([]);
    }
    // Movement that stays says why.
    expect(checkWebappStylesheet(sheet, "/* reduced-motion: kept. A spinner standing still reads as stuck. */ @keyframes spin { to { transform: rotate(360deg); } } .root { animation: spin 1s linear infinite; }")).toEqual([]);
    // Keyframes nothing runs, and a transition switched off, move nothing.
    expect(checkWebappStylesheet(sheet, "@keyframes spin { to { transform: rotate(360deg); } } .root { transition: none; }")).toEqual([]);
  });
});
