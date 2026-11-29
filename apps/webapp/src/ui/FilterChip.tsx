import { CaretDown } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Menu } from "./Menu";
import styles from "./FilterChip.module.css";

export interface FilterChipProps {
  /** What the chip says: its name, or the choice once one is made ("$150K+"). */
  label: string;
  /** Something is picked: the chip fills in. */
  selected: boolean;
  /** The menu's choices (`MenuChoice`s). */
  children: ReactNode;
}

/**
 * One of the app's dropdown chips under Jobs' search (apps/native/src/ui/
 * FilterChips.tsx): a capsule with a hairline edge and a caret; picked, it
 * fills with ink and its words turn to the page colour.
 */
export function FilterChip({ label, selected, children }: FilterChipProps) {
  return <Menu label={label} trigger={<button type="button" className={styles.chip} data-selected={selected || undefined}>
    <span>{label}</span>
    <CaretDown size={12} weight="bold" aria-hidden />
  </button>}>{children}</Menu>;
}

/** The row of chips, and Clear at its end once something is picked. */
export function FilterChips({ onClear, children }: { onClear?: () => void; children: ReactNode }) {
  return <div className={styles.row} role="group" aria-label="Filters">
    {children}
    {onClear && <button type="button" className={styles.clear} onClick={onClear}>Clear</button>}
  </div>;
}
