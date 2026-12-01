import { Kbd, SettingsGroup, SettingsPage, SettingsRow } from "../../ui";
import { shortcutGroups } from "./shortcut-list";
import styles from "./Shortcuts.module.css";

/**
 * Every key, grouped, as Matter lays out a settings page (owner,
 * 2026-11-30): a reading column of cards, the action left and its caps right.
 */
export function Shortcuts() {
  return <SettingsPage title="Keyboard shortcuts">
    <p className={styles.note}>Single keys work when no field has focus. Keys with ⌘ always work.</p>
    {shortcutGroups.map((group) => <SettingsGroup key={group.title} title={group.title} list>
      {group.shortcuts.map((shortcut) => <SettingsRow key={shortcut.action} as="li" label={shortcut.action}>
        <Kbd keys={shortcut.keys} />
      </SettingsRow>)}
    </SettingsGroup>)}
  </SettingsPage>;
}
