/** How strong a cut title's fade is, or null when the title fits.
 * Full from 40px hidden; a few hidden pixels only tint the end. */
export function titleCut(hidden: number): string | null {
  if (!(hidden > 1)) return null;
  return String(Math.min(hidden / 40, 1));
}
