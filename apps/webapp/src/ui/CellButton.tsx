import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import styles from "./CellButton.module.css";

export interface CellButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className"> {
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

/** A table cell's value as a quiet button: the cell's own text until it's
 * pointed at, then on the hover fill (Tracker's stage, which opens the
 * stages in place; owner, 2026-12-05). Menus pass their trigger props
 * through it. */
export function CellButton({ ref, children, ...rest }: CellButtonProps) {
  return <button ref={ref} type="button" className={styles.root} {...rest}>{children}</button>;
}
