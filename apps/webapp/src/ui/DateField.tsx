import { CalendarBlank } from "@phosphor-icons/react";
import { useRef, type Ref } from "react";
import styles from "./DateField.module.css";

export interface DateFieldProps {
  /** `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` with a time; empty for none. */
  value: string;
  onChange: (value: string) => void;
  /** Required: what the date is, for screen readers. */
  "aria-label": string;
  /** A time as well as the day (an interview). */
  time?: boolean;
  /** `quiet` reads as text until pointed at (a step's date in a timeline);
   * `field` is a small filled control (the next step's date). */
  look?: "field" | "quiet";
  /** What it says with no date yet. */
  placeholder?: string;
  ref?: Ref<HTMLButtonElement>;
}

/** "Thu, Dec 3", with " · 2:00 PM" when there's a time. */
function written(value: string, time: boolean): string {
  const date = new Date(time ? value : `${value}T12:00`);
  if (Number.isNaN(date.getTime())) return value;
  const day = date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  return time ? `${day} · ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : day;
}

/**
 * A date as written words in a small button (owner, 2026-11-30: the
 * browser's own date box, "mm/dd/yyyy, --:--", read as unfinished). It
 * opens the browser's picker, the most dependable way to choose one,
 * from a hidden input; with no date it says what to add.
 */
export function DateField({ value, onChange, time = false, look = "field", placeholder = "Add date", ref, "aria-label": label }: DateFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const open = () => {
    const node = input.current;
    if (!node) return;
    try {
      node.showPicker();
    } catch {
      node.focus();
    }
  };
  return <span className={styles.root} data-look={look}>
    <button ref={ref} type="button" className={styles.button} data-empty={value ? undefined : ""}
      aria-label={value ? `${label}: ${written(value, time)}` : label} onClick={open}>
      <CalendarBlank size={16} aria-hidden />
      <span>{value ? written(value, time) : placeholder}</span>
    </button>
    <input ref={input} className={styles.input} type={time ? "datetime-local" : "date"} value={value}
      tabIndex={-1} aria-hidden onChange={(event) => onChange(event.target.value)} />
  </span>;
}
