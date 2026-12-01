import type { ReactNode } from "react";
import styles from "./SettingsGroup.module.css";

export interface SettingsGroupProps {
  /** Above the card, at 15 medium in ink-2. */
  title?: string;
  /** At the title's end: an Add button. */
  action?: ReactNode;
  /** A list of records (`SettingsRow as="li"`) rather than controls. */
  list?: boolean;
  /** Under the card, for the one line a group may need. */
  note?: ReactNode;
  /** Left out for a titled group with nothing in it yet. */
  children?: ReactNode;
}

/** A titled card of rows: radius 10 on the raised colour with a 0.5 edge. */
export function SettingsGroup({ title, action, list, note, children }: SettingsGroupProps) {
  const Card = list ? "ul" : "div";
  return <section className={styles.root} aria-label={title}>
    {(title || action) && <div className={styles.head}>
      {title && <h2 className={styles.title}>{title}</h2>}
      {action}
    </div>}
    {children && <Card className={styles.card}>{children}</Card>}
    {note && <p className={styles.note}>{note}</p>}
  </section>;
}
