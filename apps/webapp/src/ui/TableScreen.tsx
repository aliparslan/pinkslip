import { useId, type ReactNode } from "react";
import styles from "./TableScreen.module.css";

export interface TableScreenProps {
  title: string;
  /** Filters and search after the title. */
  tools?: ReactNode;
  /** What sits at the toolbar's right end: counts, the picked set's actions, Add. */
  actions?: ReactNode;
  /** A `DetailPane`, or nothing: the table takes the whole width. */
  pane?: ReactNode;
  /** The table and what goes under it. */
  children: ReactNode;
}

/**
 * A screen that is a table (Manage's pages, after a database tool's): the
 * 48 toolbar with the title, filters and actions over a table across the
 * whole page, and the open record's pane as a second column. The table's
 * column is a size container, so a screen drops columns with `@container`
 * as the pane narrows it.
 */
export function TableScreen({ title, tools, actions, pane, children }: TableScreenProps) {
  const titleId = useId();
  return <div className={styles.root} data-pane={pane ? "" : undefined}>
    <section className={styles.main} aria-labelledby={titleId}>
      <div className={styles.bar}>
        <h1 id={titleId} className={styles.title}>{title}</h1>
        {tools}
        <span className={styles.spacer} />
        {actions}
      </div>
      {children}
    </section>
    {pane}
  </div>;
}
