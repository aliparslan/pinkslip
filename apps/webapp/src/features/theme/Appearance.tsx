import { Segmented, SettingsGroup, SettingsPage, SettingsRow } from "../../ui";
import { setThemePreference, useThemePreference, type ThemePreference } from "./theme";

const themes = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const satisfies readonly { value: ThemePreference; label: string }[];

/** The theme choice that sat on the You overview, now a page of Settings.
 * The same store, so the palette's Theme command and the phone's You agree
 * with it. */
export function Appearance() {
  const theme = useThemePreference();
  return <SettingsPage title="Appearance">
    <SettingsGroup>
      <SettingsRow label="Theme">
        <Segmented label="Theme" options={themes} value={theme} onChange={setThemePreference} />
      </SettingsRow>
    </SettingsGroup>
  </SettingsPage>;
}
