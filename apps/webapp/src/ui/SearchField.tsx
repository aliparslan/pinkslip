import { MagnifyingGlass, X } from "@phosphor-icons/react";
import type { InputHTMLAttributes, Ref } from "react";
import styles from "./SearchField.module.css";

export interface SearchFieldProps extends Pick<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onKeyDown" | "placeholder" | "autoFocus"> {
  "aria-label": string;
  /** Shows the clear button while there's text. */
  onClear?: () => void;
  ref?: Ref<HTMLInputElement>;
  /** `bare` fills a toolbar line with no capsule of its own: the line is the field. */
  look?: "capsule" | "bare" | "compact";
}

/** The app's search field (apps/native/src/ui/SearchField.tsx): a 44 gray
 * capsule with the magnifier, Body text, and a small clear button. */
export function SearchField({ onClear, value, ref, look = "capsule", ...rest }: SearchFieldProps) {
  return <div className={styles.root} data-look={look}>
    <MagnifyingGlass size={look === "compact" ? 16 : 18} aria-hidden className={styles.icon} />
    <input ref={ref} type="search" enterKeyHint="search" className={styles.input} value={value} {...rest} />
    {onClear && value ? <button type="button" className={styles.clear} aria-label="Clear search" onClick={onClear}><X size={10} weight="bold" aria-hidden /></button> : null}
  </div>;
}
