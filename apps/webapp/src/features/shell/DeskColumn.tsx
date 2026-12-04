import type { ReactNode } from "react";
import styles from "./DeskColumn.module.css";

/** A page on its own (Help and feedback): on wide screens the Settings
 * frame's 640 column without its menu, so its title sits where Settings'
 * does. Narrower, the shell's own column holds it. */
export function DeskColumn({ children }: { children: ReactNode }) {
  return <div className={styles.root}>{children}</div>;
}
