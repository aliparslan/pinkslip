import styles from "./Segmented.module.css";

export interface SegmentedProps<T extends string> {
  /** Names the choice for screen readers. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * A two- or three-way switch, after Matter's (docs/web-matter-audit-2026-11-30.md):
 * a faint track with the chosen option raised on the page colour, 26 high,
 * Footnote Medium. Hover only brightens the words.
 */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  return <div className={styles.root} role="radiogroup" aria-label={label}>
    {options.map((option) => <button key={option.value} type="button" role="radio" aria-checked={option.value === value}
      className={styles.option} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}
