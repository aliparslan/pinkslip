import type { ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useKitTrial } from "./kit-trial";
import { Text } from "./Text";

export interface TabHeaderProps {
  title: string;
  /** A mark that goes with the name: offline. */
  mark?: ReactNode;
  /** The tab's own button, at the far end. */
  action?: ReactNode;
  /** The top edge draws `action` and keeps it in the pinned bar
   * (`TopEdgeBlur`'s `action`), so here it only holds its place. */
  actionKept?: boolean;
  /** Nothing pins this one's name (a sample, onboarding's picture of Jobs),
   * so it always draws its own. */
  still?: boolean;
}

/** Room over the name: enough that a tab's first control (Jobs' search
 * field) is a thumb's reach lower, and the same on every tab. */
export const TAB_NAME_ABOVE = 20;
/** Points scrolled before the name is gone under the clock, when the pinned
 * name takes over (`TopEdgeBlur`). */
export const TAB_NAME_GONE = TAB_NAME_ABOVE + 34;

/** The top of a tab's first screen: its name at 28 on the same line as the
 * tab's button (owner, 2026-12-09, over 34 on its own line under an empty
 * 44 row). The dock has no words, so this is the only place a tab is named.
 * The screen sets the side margins. */
export function TabHeader({ title, mark, action, actionKept = false, still = false }: TabHeaderProps) {
  // Being judged (ui/kit-trial.ts): one name that shrinks into the pinned bar.
  // `TopEdgeBlur` draws it over the page; this one keeps its room and stays
  // the header VoiceOver reads.
  const drawnAbove = useKitTrial("pinnedName") === "shrink" && !still;
  return <View style={styles.bar}>
    <View style={[styles.name, drawnAbove && styles.unseen]}><Text role="title1" accessibilityRole="header">{title}</Text></View>
    {mark}
    {action && actionKept
      ? <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.unseen}>{action}</View>
      : action}
  </View>;
}

const styles = StyleSheet.create((theme) => ({
  bar: { minHeight: theme.ui.size.iconButton, marginTop: TAB_NAME_ABOVE, flexDirection: "row", alignItems: "center", gap: theme.ui.space["2"] },
  name: { flex: 1 },
  unseen: { opacity: 0 },
}));
