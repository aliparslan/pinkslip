import { CaretDown } from "@phosphor-icons/react";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import styles from "./ToolbarButton.module.css";

export interface ToolbarButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** A caret after the words: the button opens a menu. */
  menu?: boolean;
  tone?: "default" | "danger";
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

/**
 * A toolbar's words as a button, Matter's quiet kind (docs/web-matter-audit-
 * 2026-11-30.md): 30 high, radius 7, 13 at the label weight in ink-2, the soft hover
 * fill and ink under the pointer, the fill kept while its menu is open.
 * It passes every prop through, so a `Menu` can use it as its trigger.
 */
export function ToolbarButton({ menu, tone = "default", ref, children, type = "button", ...rest }: ToolbarButtonProps) {
  return <button ref={ref} type={type} className={styles.root} data-tone={tone} {...rest}>
    <span>{children}</span>
    {menu && <CaretDown size={12} weight="bold" aria-hidden />}
  </button>;
}
