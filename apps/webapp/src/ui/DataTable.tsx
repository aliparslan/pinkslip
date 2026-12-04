import type { ReactNode } from "react";
import styles from "./DataTable.module.css";

export interface DataTableProps {
  /** Names the table for screen readers: "Applications", "Sources". */
  label: string;
  /** Rows are being picked: every pick box shows, not only the pointed-at one. */
  picking?: boolean;
  /** `colgroup`, `thead` and `tbody`. Mark the pick column, its header and
   * cells with `data-pick`; a row takes `data-current` (stepped to with keys),
   * `data-open` (open in a pane) and `data-picked`. */
  children: ReactNode;
}

/** A desktop table: Tracker's and Manage's lists, one line per record. */
export function DataTable({ label, picking, children }: DataTableProps) {
  return <table className={styles.table} aria-label={label} data-picking={picking || undefined}>{children}</table>;
}

export interface DataTableOpenProps {
  onClick: () => void;
  children: ReactNode;
}

/** A row's title as the button that opens the row (in a pane beside the
 * table): the row's name for keyboards and screen readers, plain text to see. */
export function DataTableOpen({ onClick, children }: DataTableOpenProps) {
  return <button type="button" className={styles.open} onClick={onClick}>{children}</button>;
}
