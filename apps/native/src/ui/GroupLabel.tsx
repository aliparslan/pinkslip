import type { ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Text } from "./Text";

export interface GroupLabelProps {
  title: string;
  /** How many, only where the rows under it don't show them all (owner,
   * 2026-12-09): a number over rows that are all on screen repeats them. */
  count?: number;
  /** The group's own action at the far right (Search's Clear). */
  trailing?: ReactNode;
}

/** The name above a group of rows on a page that already has a title
 * (Answers' "Answered", Sent's "Proof"): the row's own size in Medium ink,
 * with twice the room above it as below (owner, 2026-12-08, over a 13
 * Medium gray label each screen drew by hand: small like a caption but
 * dark like a header, which no other app does). */
export function GroupLabel({ title, count, trailing }: GroupLabelProps) {
  return <View style={styles.row}>
    <View style={styles.words} accessible accessibilityRole="header" accessibilityLabel={count === undefined ? title : `${title}, ${count}`}>
      <Text weight="medium">{title}</Text>
      {count === undefined ? null : <Text tone="ink-3">{String(count)}</Text>}
    </View>
    {trailing}
  </View>;
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: "row", alignItems: "baseline", gap: theme.ui.space["2"], paddingTop: theme.ui.space["4"] },
  words: { flex: 1, flexDirection: "row", alignItems: "baseline", gap: 6 },
}));
