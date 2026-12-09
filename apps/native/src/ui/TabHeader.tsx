import type { ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useKitTrial } from "./kit-trial";
import { Text } from "./Text";

export interface TabHeaderProps {
  title: string;
  /** Quiet words that go with the name: Today's date. */
  note?: string;
  /** A mark that goes with the name: offline. */
  mark?: ReactNode;
  /** The tab's own button, at the far end. */
  action?: ReactNode;
}

/** The top of a tab's first screen. The dock has no words, so this is the
 * only place a tab is named. The screen sets the side margins. Four looks
 * are being judged (ui/kit-trial.ts). */
export function TabHeader({ title, note, mark, action }: TabHeaderProps) {
  const look = useKitTrial("tabTitle");
  const button = action ? <View style={styles.action}>{action}</View> : null;
  if (look === "today") return <View style={styles.block}>
    <View style={styles.nav}>
      {note ? <Text role="subhead" weight="medium" tone="ink-3">{note}</Text> : null}
      {button}
    </View>
    <View style={styles.titleRow}>
      <Text role="largeTitle" accessibilityRole="header">{title}</Text>
      {mark}
    </View>
  </View>;
  if (look === "centre") return <View style={styles.bar}>
    <View style={styles.centre} pointerEvents="none">
      <Text weight="medium" accessibilityRole="header">{title}</Text>
      {note ? <Text role="footnote" tone="ink-3">{note}</Text> : null}
    </View>
    {mark}
    {button}
  </View>;
  return <View style={styles.bar}>
    <View style={styles.words}>
      <Text role={look === "line" ? "title1" : "title2"} accessibilityRole="header">{title}</Text>
      {note ? <Text role="subhead" tone="ink-3">{note}</Text> : null}
    </View>
    {mark}
    {button}
  </View>;
}

const styles = StyleSheet.create((theme) => ({
  block: { gap: theme.ui.space["2"] },
  // The date sits on the row's floor, right over the name; a button fills it.
  nav: { height: theme.ui.size.iconButton, flexDirection: "row", alignItems: "flex-end" },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  bar: { minHeight: theme.ui.size.iconButton, flexDirection: "row", alignItems: "center", gap: theme.ui.space["2"] },
  words: { flex: 1, flexDirection: "row", alignItems: "baseline", gap: theme.ui.space["2"] },
  centre: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  action: { marginLeft: "auto", alignSelf: "center" },
}));
