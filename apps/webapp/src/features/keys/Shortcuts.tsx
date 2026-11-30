import { Kbd } from "../../ui";
import { shortcutGroups } from "./shortcut-list";
import styles from "./Shortcuts.module.css";

/**
 * Every key, grouped, as Matter lays out a settings page (owner,
 * 2026-11-30): a reading column of cards, the action left and its caps right.
 */
export function Shortcuts() {
  return <article className={styles.root} aria-labelledby="shortcuts-title">
    <h1 className={styles.title} id="shortcuts-title">Keyboard shortcuts</h1>
    <p className={styles.note}>Single keys work when no field has focus. Keys with ⌘ always work.</p>
    {shortcutGroups.map((group) => <section key={group.title} className={styles.group} aria-labelledby={`shortcuts-${group.title}`}>
      <h2 className={styles.heading} id={`shortcuts-${group.title}`}>{group.title}</h2>
      <ul className={styles.card}>
        {group.shortcuts.map((shortcut) => <li key={shortcut.action} className={styles.row}>
          <span>{shortcut.action}</span>
          <Kbd keys={shortcut.keys} />
        </li>)}
      </ul>
    </section>)}
  </article>;
}
