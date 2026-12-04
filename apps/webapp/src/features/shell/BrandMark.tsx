import styles from "./Shell.module.css";

/** Pinkslip's mark: the app icon's carbon copy, cut out of its tile (owner,
 * 2026-11-08: the flat stacked slips are gone everywhere). From 24px it's the
 * icon's own drawing, ruled lines included (owner, 2026-12-04: the small cut
 * at 22 in the rail read as the old slips). Below that it's
 * `public/brand/mark-small.svg`, which keeps the two slips, the tear and the
 * folded corner and drops the lines.
 * The favicon and the share images are made from the same files
 * (`bun run icons`, `bun run share-image`). */
export function BrandMark({ size = 32 }: { size?: number }) {
  const src = size < 24 ? "/brand/mark-small.svg" : "/brand/mark.svg";
  return <img className={styles.mark} src={src} width={size} height={size} alt="" aria-hidden decoding="async" />;
}
