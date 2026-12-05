import styles from "./Shell.module.css";

/** Pinkslip's mark: the app icon's carbon copy, cut out of its tile (owner,
 * 2026-11-08: the flat stacked slips are gone everywhere). On a page it is
 * always the icon's own drawing, ruled lines included, and never under 24:
 * `public/brand/mark-small.svg` reads as the old slips on screen (owner,
 * 2026-12-04, twice: the rail at 22, then the landing footer at 20), so it's
 * kept only for the favicon (`bun run icons`) and the job link card. */
const SMALLEST = 24;

export function BrandMark({ size = 32 }: { size?: number }) {
  const side = Math.max(size, SMALLEST);
  return <img className={styles.mark} src="/brand/mark.svg" width={side} height={side} alt="" aria-hidden decoding="async" />;
}
