import type { Ref } from "react";
import styles from "./DateField.module.css";

export interface DateFieldProps {
  /** `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` with a time; empty for none. */
  value: string;
  onChange: (value: string) => void;
  /** Required: what the date is, for screen readers. */
  "aria-label": string;
  /** A time as well as the day (an interview). */
  time?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** A date in the app's field look (the gray capsule of `TextField`), the
 * browser's own picker inside it. */
export function DateField({ value, onChange, time, ref, ...rest }: DateFieldProps) {
  return <div className={styles.root}>
    <input ref={ref} className={styles.input} type={time ? "datetime-local" : "date"} value={value}
      onChange={(event) => onChange(event.target.value)} {...rest} />
  </div>;
}
