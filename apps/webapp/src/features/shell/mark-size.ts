/** Under 24 the on-screen mark is the small cut, which reads as the retired
 * slips. The rail was drawn at 22 and the landing footer at 20 (Dec 2026). */
export const MARK_FLOOR = 24;

export function markSide(size: number): number {
  return Math.max(size, MARK_FLOOR);
}
