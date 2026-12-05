import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { keepAxeViolations } from "./axe-filter";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/** Axe on a page. Color contrast of the pink primary button is the kit's;
 * a missing name on that button is still a violation. */
export async function axeViolations(page: Page, prefix = ""): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return keepAxeViolations(results.violations).map((violation) =>
    `${prefix}${violation.id}: ${violation.nodes.map((node) => node.target.map(String).join(" ")).join(", ")}`);
}
