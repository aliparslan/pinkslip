/**
 * The ticket's perforation and torn edge, in points (apps/native/src/ui/
 * Ticket.tsx and apps/webapp/src/ui/Ticket.tsx draw them the same way).
 */

/** Hole spacing and diameter, and the side notch's diameter. */
export const DOT_SPACING = 6;
export const DOT = 1.5;
export const NOTCH = 16;

/** How far the paper reaches below the ticket's body, and where the tear runs. */
export const TEAR_STRIP = 3;
export const TEAR = 2;

/** The perforation's hole centres across a ticket this wide, centred between the notches. */
export function holeCentres(width: number): number[] {
  const count = width > 0 ? Math.floor((width - 2 * NOTCH) / DOT_SPACING) : 0;
  const start = (width - (count - 1) * DOT_SPACING) / 2;
  return Array.from({ length: count }, (_, i) => start + i * DOT_SPACING);
}

/**
 * The sliver of paper left below a torn ticket's body: torn along the
 * perforation, so each hole leaves a half-hole and each side notch a quarter.
 * It is real paper rather than a cut-out painted over the ticket, so the
 * shadow follows the tear. Seeded, so it never changes between renders.
 */
export function tornEdge(width: number): string {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const jitter = (amount: number) => (random() * 2 - 1) * amount;
  const n = (value: number) => value.toFixed(2);
  const r = NOTCH / 2;
  const top = Math.sqrt(r * r - TEAR * TEAR);
  let d = `M${n(top)} 0 H${n(width - top)} A${r} ${r} 0 0 0 ${n(width - r)} ${TEAR}`;
  let x = width - r;
  const ragged = (to: number) => {
    for (x -= 0.8 + random() * 0.8; x > to + 0.4; x -= 0.8 + random() * 0.8) d += ` L${n(x)} ${n(TEAR + jitter(0.5))}`;
  };
  for (const cx of holeCentres(width).reverse()) {
    const hole = DOT + jitter(0.15);
    ragged(cx + hole);
    d += ` L${n(cx + hole)} ${TEAR} A${n(hole)} ${n(hole)} 0 0 0 ${n(cx - hole)} ${TEAR}`;
    x = cx - hole;
  }
  ragged(r);
  return `${d} L${r} ${TEAR} A${r} ${r} 0 0 0 ${n(top)} 0 Z`;
}
