import { CaretDown, CaretUp } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import styles from "./SortButton.module.css";

export interface SortButtonProps {
  /** Which way the column runs now; null when the table is sorted by another. */
  direction: "asc" | "desc" | null;
  onClick: () => void;
  children: ReactNode;
}

/**
 * A table's column header that sorts: its name, and a small caret on the
 * column the table is sorted by. The header cell around it carries
 * `aria-sort`; this is the button inside.
 */
export function SortButton({ direction, onClick, children }: SortButtonProps) {
  const Caret = direction === "asc" ? CaretUp : CaretDown;
  return <button type="button" className={styles.root} data-sorted={direction ?? undefined} onClick={onClick}>
    <span>{children}</span>
    {direction && <Caret size={10} weight="bold" aria-hidden />}
  </button>;
}
