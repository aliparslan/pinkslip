import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Text } from "./Text";

export interface ExplainerParagraph {
  /** Run into the paragraph in Medium: "Why it's safe." */
  lead?: string;
  text: string;
}

/** How something works, said in a few short paragraphs: a lede, then one
 * per idea, each led by a few words of its own in Medium. What a
 * page's ? opens (Workday sign-ins); an explanation, not icon bullets
 * (owner, 2026-12-08). */
export function Explainer({ lede, paragraphs }: { lede: string; paragraphs: readonly ExplainerParagraph[] }) {
  return <View style={styles.explainer}>
    <Text tone="ink-2">{lede}</Text>
    {paragraphs.map((paragraph) => <Text key={paragraph.text} tone="ink-2">
      {paragraph.lead ? <Text weight="medium">{`${paragraph.lead} `}</Text> : null}
      {paragraph.text}
    </Text>)}
  </View>;
}

const styles = StyleSheet.create((theme) => ({
  explainer: { gap: theme.ui.space["4"] },
}));
