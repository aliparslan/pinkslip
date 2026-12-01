import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Text } from "./Text";
import styles from "./EmptyNote.module.css";

export interface EmptyNoteProps {
  icon: PhosphorIcon;
  title: string;
  message?: string;
  /** A button or two under the words. */
  children?: ReactNode;
}

/**
 * An empty list's note, Matter's (docs/web-matter-audit-2026-11-30.md, "Inbox,
 * empty"): on a 45fr / auto / 55fr grid so it rests a little above the
 * middle of its pane; a small tile with the icon, the title, the words.
 */
export function EmptyNote({ icon: Glyph, title, message, children }: EmptyNoteProps) {
  return <div className={styles.root}>
    <div className={styles.note}>
      <span className={styles.tile}><Glyph size={18} aria-hidden /></span>
      <Text as="h2" role="subhead" weight="medium">{title}</Text>
      {message && <Text as="p" role="subhead" tone="ink-2">{message}</Text>}
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  </div>;
}
