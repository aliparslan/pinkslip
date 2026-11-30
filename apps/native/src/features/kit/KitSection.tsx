import type { ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Text } from "../../ui";

/** A block on a Kit page, titled unless its lists carry their own headers:
 * inset by the gutter, or `flush` for full-width lists. */
export function KitSection({ title, flush, children }: { title?: string; flush?: boolean; children: ReactNode }) {
  return <View style={kitStyles.section}>
    {title ? <View style={kitStyles.sectionTitle}><Text role="footnote" weight="medium" tone="ink-3">{title}</Text></View> : null}
    <View style={flush ? kitStyles.flush : kitStyles.body}>{children}</View>
  </View>;
}

export const kitStyles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.ui.color.bg },
  content: { paddingBottom: theme.ui.space["10"] },
  section: { gap: theme.ui.space["3"], paddingTop: theme.ui.space["8"] },
  sectionTitle: { paddingHorizontal: theme.ui.size.gutter },
  body: { gap: theme.ui.space["3"], paddingHorizontal: theme.ui.size.gutter },
  flush: { gap: theme.ui.space["6"] },
  row: { flexDirection: "row", alignItems: "center", gap: theme.ui.space["2"] },
  chips: { gap: theme.ui.space["2"], paddingHorizontal: theme.ui.size.gutter },
}));
