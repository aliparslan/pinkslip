import { CaretUpDown } from "@phosphor-icons/react";
import { Menu, MenuChoice } from "./Menu";
import styles from "./Select.module.css";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string> {
  /** Names the choice for screen readers. */
  label: string;
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** One choice from a few, as a small button that opens the kit's menu. */
export function Select<T extends string>({ label, options, value, onChange }: SelectProps<T>) {
  const current = options.find((option) => option.value === value);
  return <Menu label={label} align="end" trigger={<button type="button" className={styles.trigger} aria-label={label}>
    <span className={styles.value}>{current?.label ?? ""}</span>
    <CaretUpDown size={12} weight="bold" aria-hidden />
  </button>}>
    {options.map((option) => <MenuChoice key={option.value} on={option.value === value} onSelect={() => onChange(option.value)}>{option.label}</MenuChoice>)}
  </Menu>;
}

export interface MultiSelectProps<T extends string> {
  label: string;
  options: readonly SelectOption<T>[];
  value: readonly T[];
  /** What the button says for the chosen set ("Any", "Remote, Hybrid"). */
  summary: string;
  onToggle: (value: T, on: boolean) => void;
}

/** Several choices from a few; the menu stays open while picking. */
export function MultiSelect<T extends string>({ label, options, value, summary, onToggle }: MultiSelectProps<T>) {
  return <Menu label={label} align="end" trigger={<button type="button" className={styles.trigger} aria-label={label}>
    <span className={styles.value}>{summary}</span>
    <CaretUpDown size={12} weight="bold" aria-hidden />
  </button>}>
    {options.map((option) => {
      const on = value.includes(option.value);
      return <MenuChoice key={option.value} on={on} keepOpen onSelect={() => onToggle(option.value, !on)}>{option.label}</MenuChoice>;
    })}
  </Menu>;
}
