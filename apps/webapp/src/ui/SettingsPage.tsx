import type { ReactNode } from "react";
import styles from "./SettingsPage.module.css";

export interface SettingsPageProps {
  title: string;
  /** Beside the title: the autosave status. */
  aside?: ReactNode;
  children: ReactNode;
}

/**
 * A settings page's frame (docs/web-matter-audit-2026-11-30.md, Settings): the
 * title at 24/32 medium, then its groups 24 apart. The column's width is the
 * layout's; on a phone the same frame sits in You with the screen's margins.
 */
export function SettingsPage({ title, aside, children }: SettingsPageProps) {
  return <div className={styles.root}>
    <header className={styles.header}>
      <h1 className={styles.title}>{title}</h1>
      {aside}
    </header>
    {children}
  </div>;
}
