import { CaretDown, CaretUp } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import styles from "./SortButton.module.css";

export interface SortButtonProps {
  /** Which way the column runs now; null when the table is sorted by another. */
  direction: "asc" | "desc" | null;
  /** `end` for a column of numbers aligned right: the name ends on the
   * numbers' edge, and when the column is the sorted one the caret takes that
   * edge and the name steps left to make room (owner, 2026-12-07). */
  align?: "start" | "end";
  onClick: () => void;
  children: ReactNode;
}

/**
 * A table's column header that sorts: its name, and a small caret on the
 * column the table is sorted by. The header cell around it carries
 * `aria-sort`; this is the button inside. Its padding reaches past the
 * cell's text edge on the aligned side, so the name lines up with the cells.
 */
export function SortButton({ direction, align = "start", onClick, children }: SortButtonProps) {
  const Caret = direction === "asc" ? CaretUp : CaretDown;
  return <button type="button" className={styles.root} data-sorted={direction ?? undefined} data-align={align} onClick={onClick}>
    <span>{children}</span>
    {direction && <Caret size={10} weight="bold" aria-hidden />}
  </button>;
}
