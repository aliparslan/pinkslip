import type { Ref } from "react";
import styles from "./TextField.module.css";

export interface TextFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Required: the field's question, for screen readers. */
  "aria-label": string;
  /** A long answer: a taller field that wraps. */
  multiline?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  maxLength?: number;
  /** Enter sends a one-line answer. */
  onSubmit?: () => void;
  invalid?: boolean;
  /** `compact` is the desktop settings field: 32 high, radius 8, 14 text. */
  look?: "app" | "compact";
  type?: "text" | "email" | "tel" | "url" | "number" | "date" | "month";
  autoComplete?: string;
  inputMode?: "text" | "email" | "tel" | "url" | "numeric" | "decimal";
  /** Focus left the field: where a long answer is saved. */
  onBlur?: () => void;
  ref?: Ref<HTMLInputElement & HTMLTextAreaElement>;
}

/** The app's text field in a send's question (apps/native/src/features/redesign/
 * sends/SendSheets.tsx, `NeedInput`): a rounded gray field, Body text, 50 tall
 * or 112 for a long answer. */
export function TextField({ value, onChange, multiline, onSubmit, invalid, look = "app", type = "text", ref, ...rest }: TextFieldProps) {
  const common = {
    className: styles.input,
    value,
    "aria-invalid": invalid || undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    ...rest,
  };
  return <div className={styles.root} data-long={multiline || undefined} data-look={look}>
    {multiline
      ? <textarea ref={ref} {...common} />
      : <input ref={ref} type={type} {...common}
        onKeyDown={onSubmit ? (event) => { if (event.key === "Enter") { event.preventDefault(); onSubmit(); } } : undefined} />}
  </div>;
}
