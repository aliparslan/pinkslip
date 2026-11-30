import styles from "./Kbd.module.css";

export interface KbdProps {
  /** One cap per entry, side by side: ["G", "J"], or ["⌘", "K"] for a chord. */
  keys: readonly string[];
}

/**
 * Matter's key cap, for the Shortcuts page and the palette (owner,
 * 2026-11-30). Tooltips and menus keep their own plainer marks.
 */
export function Kbd({ keys }: KbdProps) {
  return <span className={styles.root}>
    {keys.map((key, index) => <kbd key={`${key}-${index}`} className={styles.cap}>{key}</kbd>)}
  </span>;
}
