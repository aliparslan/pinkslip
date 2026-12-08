import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useKitTrial } from "./kit-trial";
import { Text } from "./Text";

export interface GroupLabelProps {
  title: string;
  /** How many, where the rows under it don't show them all. */
  count?: number;
}

/** The name above a group of rows on a page that already has a title
 * (Answers' "Answered", Sent's "Proof"). One part, so the room round it is
 * the same on every screen. Its look is being judged (ui/kit-trial.ts,
 * docs/group-labels-research-2026-12-08.md): today's is what screens drew
 * by hand. */
export function GroupLabel({ title, count }: GroupLabelProps) {
  const look = useKitTrial("groupLabel");
  const label = count === undefined ? title : `${title}, ${count}`;
  const number = count === undefined ? null : String(count);
  if (look === "caption") {
    return <View style={[styles.row, styles.caption]} accessible accessibilityRole="header" accessibilityLabel={label}>
      <Text role="footnote" tone="ink-3">{title}</Text>
      {number ? <Text role="footnote" tone="ink-3">{number}</Text> : null}
    </View>;
  }
  if (look === "row") {
    // The number sits beside the words: at the far right it read as a
    // row's value ("Answered … 5").
    return <View style={[styles.row, styles.rowHeader]} accessible accessibilityRole="header" accessibilityLabel={label}>
      <Text weight="medium">{title}</Text>
      {number ? <Text tone="ink-3">{number}</Text> : null}
    </View>;
  }
  if (look === "header") {
    return <View style={[styles.row, styles.header]} accessible accessibilityRole="header" accessibilityLabel={label}>
      <Text role="section" flex>{title}</Text>
      {number ? <Text role="section">{number}</Text> : null}
    </View>;
  }
  return <View style={[styles.row, styles.today]} accessible accessibilityRole="header" accessibilityLabel={label}>
    <Text role="footnote" weight="medium" tone="ink-2">{title}</Text>
    {number ? <Text role="footnote" tone="ink-3">{number}</Text> : null}
  </View>;
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: "row", alignItems: "baseline" },
  today: { gap: 6 },
  // More room above than below, so it belongs to its rows: a row's own
  // height already gives 13 under it.
  caption: { gap: theme.ui.space["1"], paddingTop: theme.ui.space["3"] },
  rowHeader: { gap: 6, paddingTop: theme.ui.space["4"] },
  header: { gap: theme.ui.space["2"], paddingTop: theme.ui.space["3"], paddingBottom: theme.ui.space["1"] },
}));
