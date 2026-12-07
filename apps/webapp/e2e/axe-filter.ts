/** One axe result, the fields this filter reads. */
export interface AxeViolation {
  id: string;
  nodes: {
    html: string;
    target: (string | string[])[];
    /** For color-contrast, `relatedNodes` holds the element the background
     * comes from. */
    any?: { relatedNodes?: { html: string }[] }[];
  }[];
}

/** Read from markup: axe's target is the shortest unique selector (often
 * `button[type="submit"]` or a label's class), which needn't name the variant. */
const PRIMARY = /^<(?:button|a)\b[^>]*\sdata-variant=["']primary["']/;
/** The apply button's capsule when it's pink, and the live pill's Answer:
 * the same fill as the primary button (ui/ApplyButton.tsx and
 * ui/LivePill.tsx, `data-pink`). */
const PINK_CAPSULE = /^<(?:div|button)\b[^>]*\sdata-pink=["']true["']/;

/** On the pink fill: the button itself, or text whose background is it. */
const onPink = (node: AxeViolation["nodes"][number]) =>
  PRIMARY.test(node.html) || PINK_CAPSULE.test(node.html) || (node.any ?? []).some((check) => (check.relatedNodes ?? []).some((related) => PRIMARY.test(related.html) || PINK_CAPSULE.test(related.html)));

/** White text on the pink primary button is the kit's own contrast (owner,
 * 2026-10-12). That one rule is ignored on those nodes. Every other rule
 * on the same button still counts. */
export function keepAxeViolations<T extends AxeViolation>(violations: T[]): T[] {
  return violations.flatMap((violation) => {
    if (violation.id !== "color-contrast") return [violation];
    const nodes = violation.nodes.filter((node) => !onPink(node));
    return nodes.length > 0 ? [{ ...violation, nodes }] : [];
  });
}
