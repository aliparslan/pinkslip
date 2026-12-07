import type { CSSProperties } from "react";
import styles from "./Roll.module.css";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** A count whose digits roll to the next value instead of being replaced
 * (owner, 2026-12-06). Drawn only: say the number in the words around it. */
export function Roll({ value }: { value: number }) {
  const digits = String(value).split("");
  return <span className={styles.roll} aria-hidden>
    {digits.map((digit, index) => <span key={digits.length - index} className={styles.digit}>
      <span className={styles.size}>{digit}</span>
      <span className={styles.column} style={{ "--_d": Number(digit) } as CSSProperties}>
        {DIGITS.map((each) => <span key={each}>{each}</span>)}
      </span>
    </span>)}
  </span>;
}
