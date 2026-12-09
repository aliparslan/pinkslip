import type { ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useKitTrial } from "./kit-trial";
import { Text } from "./Text";

export interface GroupLabelProps {
  title: string;
  /** How many, where the rows under it don't show them all. */
  count?: number;
  /** The group's own action at the far right (Search's Clear). */
  trailing?: ReactNode;
}

/** The name above a group of rows on a page that already has a title
 * (Answers' "Answered", Sent's "Proof"): the row's own size in Medium ink,
 * with twice the room above it as below (owner, 2026-12-08, over a 13
 * Medium gray label each screen drew by hand;
 * docs/group-labels-research-2026-12-08.md). How its number is shown is
 * being judged (ui/kit-trial.ts). */
export function GroupLabel({ title, count, trailing }: GroupLabelProps) {
  const show = useKitTrial("groupCount");
  const number = count === undefined || show === "none" ? null : String(count);
  return <View style={styles.row}>
    <View style={styles.words} accessible accessibilityRole="header" accessibilityLabel={count === undefined ? title : `${title}, ${count}`}>
      <Text weight="medium">{title}</Text>
      {number && show === "today" ? <Text tone="ink-3">{number}</Text> : null}
      {number && show === "badge" ? <View style={styles.badge}><Text role="footnote" weight="medium" tone="ink-2">{number}</Text></View> : null}
    </View>
    {number && show === "far" ? <Text tone="ink-3">{number}</Text> : null}
    {trailing}
  </View>;
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: "row", alignItems: "baseline", gap: theme.ui.space["2"], paddingTop: theme.ui.space["4"] },
  words: { flex: 1, flexDirection: "row", alignItems: "baseline", gap: 6 },
  badge: {
    minWidth: theme.ui.type.footnote.line + theme.ui.space["1"], height: theme.ui.type.footnote.line + theme.ui.space["1"],
    paddingHorizontal: 6, borderRadius: theme.ui.radius.full, alignItems: "center", justifyContent: "center",
    backgroundColor: theme.ui.color.fill,
  },
}));
