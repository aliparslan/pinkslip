import { X } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { IconButton } from "./IconButton";
import styles from "./DetailPane.module.css";

export interface DetailPaneProps {
  /** The pane's title, and its name for screen readers. */
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * One record open beside a table (Manage's Sources): a 48 toolbar with the
 * title and Close over a scrolling body, the full height of the window. The
 * screen places it as the last column of its grid and handles Escape.
 */
export function DetailPane({ title, onClose, children }: DetailPaneProps) {
  return <aside className={styles.root} aria-label={title}>
    <div className={styles.bar}>
      <h2 className={styles.title}>{title}</h2>
      <IconButton icon={X} look="quiet" label="Close" onClick={onClose} />
    </div>
    <div className={styles.body}>{children}</div>
  </aside>;
}
