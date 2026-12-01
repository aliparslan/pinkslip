import { Clock, X } from "@phosphor-icons/react";
import styles from "./RecentList.module.css";

export interface RecentListProps {
  items: readonly string[];
  onPick: (item: string) => void;
  onRemove: (item: string) => void;
  /** Names the list for screen readers. */
  label: string;
}

/**
 * Matter's recent searches (docs/web-matter-audit-2026-11-30.md): quiet 32
 * rows with a clock, and a small X at the end that shows on hover or focus
 * to take one off the list.
 */
export function RecentList({ items, onPick, onRemove, label }: RecentListProps) {
  return <ul className={styles.root} aria-label={label}>
    {items.map((item) => <li key={item} className={styles.row}>
      <button type="button" className={styles.pick} onClick={() => onPick(item)}>
        <Clock size={16} aria-hidden className={styles.icon} />
        <span className={styles.text}>{item}</span>
      </button>
      <button type="button" className={styles.remove} aria-label={`Remove ${item}`} onClick={() => onRemove(item)}>
        <X size={12} weight="bold" aria-hidden />
      </button>
    </li>)}
  </ul>;
}
