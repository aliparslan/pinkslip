import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Text } from "./Text";
import styles from "./EmptyNote.module.css";

export interface EmptyNoteProps {
  /** Left out for a quiet note ("No matches") that needs no picture. */
  icon?: PhosphorIcon;
  title: string;
  message?: string;
  /** 1 when the note is the whole page ("Page not found"), else a section's 2. */
  level?: 1 | 2;
  /** Something went wrong: screen readers hear it at once. */
  alert?: boolean;
  /** A button or two under the words. */
  children?: ReactNode;
}

/**
 * An empty list's note, Matter's (docs/web-matter-audit-2026-11-30.md, "Inbox,
 * empty"): on a 45fr / auto / 55fr grid so it rests a little above the
 * middle of its pane; a small tile with the icon, the title, the words.
 * Pages that didn't load or don't exist use it too.
 */
export function EmptyNote({ icon: Glyph, title, message, level = 2, alert, children }: EmptyNoteProps) {
  return <div className={styles.root} data-page={level === 1 || undefined}>
    <div className={styles.note} role={alert ? "alert" : undefined}>
      {Glyph && <span className={styles.tile}><Glyph size={18} aria-hidden /></span>}
      <Text as={level === 1 ? "h1" : "h2"} role="subhead" weight="medium">{title}</Text>
      {message && <Text as="p" role="subhead" tone="ink-2">{message}</Text>}
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  </div>;
}
