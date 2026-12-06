import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ICONS } from "../shared/icons";

const phosphor = join(import.meta.dir, "../apps/webapp/node_modules/@phosphor-icons/react/dist/csr");

describe("the shared icon table", () => {
  test.each(Object.entries(ICONS))("%s has a Phosphor icon", (_name, icon) => {
    expect(existsSync(join(phosphor, `${icon}.es.js`))).toBe(true);
  });
});
