import { Check } from "@phosphor-icons/react";
import { useState } from "react";
import { SearchField } from "./SearchField";
import styles from "./PickList.module.css";

export interface PickListProps {
  options: readonly string[];
  /** What's chosen: one option, or several when `multiple`. */
  value: readonly string[];
  onChange: (value: string[]) => void;
  multiple?: boolean;
  /** A search field over a long list, showing the closest few. */
  search?: boolean;
  /** Required: the question, for screen readers. */
  "aria-label": string;
}

/** The most a searched list shows at once, as in the app. */
const SHOWN = 6;

/** The app's Choice rows in a group (apps/native/src/ui, `Choices`): a gray
 * rounded group of plain rows, a check at the end of what's picked. A long
 * list is searched, not scrolled. */
export function PickList({ options, value, onChange, multiple, search, "aria-label": label }: PickListProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = (option: string) => !needle || option.toLowerCase().includes(needle);
  const shown = search
    ? [...value.filter(matches), ...options.filter((option) => !value.includes(option) && matches(option))].slice(0, SHOWN)
    : options;
  const pick = (option: string) => {
    if (!multiple) return onChange([option]);
    onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  };
  return <div className={styles.root}>
    {search && <SearchField aria-label={`Search ${label}`} placeholder="Search" value={query}
      onChange={(event) => setQuery(event.target.value)} onClear={() => setQuery("")} />}
    <div className={styles.group} role={multiple ? "group" : "radiogroup"} aria-label={label}>
      {shown.map((option) => {
        const on = value.includes(option);
        return <button key={option} type="button" className={styles.row} role={multiple ? "checkbox" : "radio"} aria-checked={on}
          onClick={() => pick(option)}>
          <span className={styles.label}>{option}</span>
          <span className={styles.tick} aria-hidden>{on && <Check size={18} weight="bold" />}</span>
        </button>;
      })}
    </div>
  </div>;
}
