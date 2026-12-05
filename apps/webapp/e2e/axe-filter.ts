/** One axe result, the fields this filter reads. */
export interface AxeViolation {
  id: string;
  nodes: { target: (string | string[])[] }[];
}

const PRIMARY = /\[data-variant=["']primary["']\]/;

const targetText = (target: string | string[]) => (Array.isArray(target) ? target.join(" ") : target);

/** White text on the pink primary button is the kit's own contrast (owner,
 * 2026-10-12). That one rule is ignored on those nodes. Every other rule
 * on the same button still counts. */
export function keepAxeViolations<T extends AxeViolation>(violations: T[]): T[] {
  return violations.flatMap((violation) => {
    if (violation.id !== "color-contrast") return [violation];
    const nodes = violation.nodes.filter((node) => !node.target.some((target) => PRIMARY.test(targetText(target))));
    return nodes.length > 0 ? [{ ...violation, nodes }] : [];
  });
}
