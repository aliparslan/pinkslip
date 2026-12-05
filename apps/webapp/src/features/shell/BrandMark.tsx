import styles from "./Shell.module.css";
import { markSide } from "./mark-size";

/** Pinkslip's mark, the icon's own drawing. The favicon keeps the small cut. */
export function BrandMark({ size = 32 }: { size?: number }) {
  const side = markSide(size);
  return <img className={styles.mark} src="/brand/mark.svg" width={side} height={side} alt="" aria-hidden decoding="async" />;
}
