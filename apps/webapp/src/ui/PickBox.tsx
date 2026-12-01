import { Check } from "@phosphor-icons/react";
import type { MouseEvent } from "react";
import styles from "./PickBox.module.css";

export interface PickBoxProps {
  checked: boolean;
  /** Names the row for screen readers: "Pick Acme". */
  label: string;
  /** Shift held while clicking reaches a range. */
  onToggle: (event: { shift: boolean }) => void;
}

/**
 * Matter's pick box (docs/web-matter-audit-2026-11-30.md): a 15 box with a
 * 1.5 edge and radius 4 in a 30 target, for picking rows together. It sits
 * in a row that opens on click, so its own click stays its own.
 */
export function PickBox({ checked, label, onToggle }: PickBoxProps) {
  const toggle = (event: MouseEvent) => {
    event.stopPropagation();
    onToggle({ shift: event.shiftKey });
  };
  return <button type="button" role="checkbox" aria-checked={checked} aria-label={label} className={styles.target} onClick={toggle}>
    <span className={styles.box} data-checked={checked || undefined}>
      {checked && <Check size={11} weight="bold" aria-hidden />}
    </span>
  </button>;
}
