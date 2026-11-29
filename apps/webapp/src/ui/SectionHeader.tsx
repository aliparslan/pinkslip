import { Text } from "./Text";
import styles from "./SectionHeader.module.css";

export interface SectionHeaderProps {
  /** Empty while the name is still being worked out: the space is held. */
  title: string;
  count?: number | string;
  /** The first thing under the title or chips: 16 above it. After a list it's 36. */
  first?: boolean;
}

/** `SectionHeader` from the app's kit (apps/native/src/ui/List.tsx): the name
 * above a run of rows (New today, Earlier this week) with its count at the
 * far right, in the same size and colour (owner, 2026-11-08). */
export function SectionHeader({ title, count, first }: SectionHeaderProps) {
  return <h2 className={styles.root} data-first={first || undefined} aria-hidden={title ? undefined : true}>
    <span className={styles.title}><Text role="section">{title || "\u00A0"}</Text></span>
    {count !== undefined && <Text role="section">{String(count)}</Text>}
  </h2>;
}
