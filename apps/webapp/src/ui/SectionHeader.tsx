import { CaretDown } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Menu } from "./Menu";
import { Text } from "./Text";
import styles from "./SectionHeader.module.css";

export interface SectionHeaderProps {
  /** Empty while the name is still being worked out: the space is held. */
  title: string;
  count?: number | string;
  /** The first thing under the title or chips: 16 above it. After a list it's 36. */
  first?: boolean;
  /** The name opens this menu (`MenuChoice`s): Jobs' sort, on its first heading. */
  menu?: ReactNode;
  /** The menu's name for screen readers. */
  menuLabel?: string;
  /** A line that says something ("Nothing new since 4:13 PM") rather than
   * naming a group: quieter, and never a menu. */
  note?: boolean;
}

/** `SectionHeader` from the app's kit (apps/native/src/ui/List.tsx): the name
 * above a run of rows (New today, Earlier this week) with its count at the
 * far right, in the same size and colour (owner, 2026-11-08). With a menu
 * the name is a button with a caret, as Jobs' sort sits on its first heading
 * in the app (owner, 2026-11-09). */
export function SectionHeader({ title, count, first, menu, menuLabel, note }: SectionHeaderProps) {
  const name = <Text role="section">{title || "\u00A0"}</Text>;
  if (note) return <p className={styles.root} data-note="" data-first={first || undefined}><Text role="footnote" tone="ink-3">{title}</Text></p>;
  return <h2 className={styles.root} data-first={first || undefined} aria-hidden={title ? undefined : true}>
    <span className={styles.title}>{menu && title
      ? <Menu label={menuLabel} trigger={<button type="button" className={styles.menuName}>{name}<CaretDown size={12} weight="bold" aria-hidden /></button>}>{menu}</Menu>
      : name}</span>
    {count !== undefined && <Text role="section">{String(count)}</Text>}
  </h2>;
}
