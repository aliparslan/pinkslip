import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Text } from "./Text";

export interface ExplainerParagraph {
  /** Run into the paragraph in Medium: "Why it's safe." */
  lead?: string;
  text: string;
}

/** How something works, said in a few short paragraphs: a lede in ink, then one
 * per idea, each led by a few words of its own in Medium. What a
 * page's ? opens (Workday sign-ins); an explanation, not icon bullets
 * (owner, 2026-12-08). */
export function Explainer({ lede, paragraphs }: { lede: string; paragraphs: readonly ExplainerParagraph[] }) {
  return <View style={styles.explainer}>
    <Text role="longText">{lede}</Text>
    {paragraphs.map((paragraph) => <Text key={paragraph.text} role="longText" tone="ink-2">
      {paragraph.lead ? <Text role="longText" weight="medium">{`${paragraph.lead} `}</Text> : null}
      {paragraph.text}
    </Text>)}
  </View>;
}

// Set as text read at length; paragraphs half a line apart, and the
// sheet's action a clear step further below the last (2026-12-08).
const styles = StyleSheet.create((theme) => ({
  explainer: { gap: theme.ui.space["3"], paddingBottom: theme.ui.space["2"] },
}));
