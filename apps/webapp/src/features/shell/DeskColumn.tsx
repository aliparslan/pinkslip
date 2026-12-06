import type { ReactNode } from "react";
import styles from "./DeskColumn.module.css";

export function DeskColumn({ children }: { children: ReactNode }) {
  return <div className={styles.root}>{children}</div>;
}
