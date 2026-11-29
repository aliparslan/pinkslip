import type { CSSProperties } from "react";
import styles from "./TextPlaceholders.module.css";

/** Each line's share of the width, so it reads as prose: two paragraphs, the
 * last line of each short (the app's `PROSE`). */
const PROSE = [[1, 0.96, 1, 0.92, 0.58], [1, 0.94, 0.98, 0.72]] as const;

/** The app's gray lines while a posting loads (apps/native/src/ui/
 * RowPlaceholders.tsx), pulsing gently; no spinner (owner, 2026-10-24). */
export function TextPlaceholders({ label = "Loading the posting" }: { label?: string }) {
  return <div className={styles.prose} role="status" aria-label={label}>
    {PROSE.map((lines, paragraph) => <div key={paragraph}>
      {lines.map((share, line) => <div key={line} className={styles.line}>
        <span className={styles.bar} style={{ "--_share": `${share * 100}%` } as CSSProperties} />
      </div>)}
    </div>)}
  </div>;
}
