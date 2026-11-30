import { Heading, Select, Stack } from "../../kit";
import { setThemePreference, useThemePreference, type ThemePreference } from "./theme";
import styles from "./Appearance.module.css";

/** The theme choice that sat on the You overview, now a page of Settings.
 * The same control and the same store, so the palette's Theme command and
 * the phone's You agree with it. */
export function Appearance() {
  const theme = useThemePreference();
  return <Stack gap="5">
    <Heading level={1} variant="screen">Appearance</Heading>
    <div className={styles.card}>
      <label className={styles.row}>
        <span className={styles.label}>Theme</span>
        <span className={styles.select}>
          <Select aria-label="Theme" value={theme} onChange={(event) => setThemePreference(event.target.value as ThemePreference)}>
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Select>
        </span>
      </label>
    </div>
  </Stack>;
}
