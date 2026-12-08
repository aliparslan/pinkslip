import { createContext, useContext, type ReactNode } from "react";
import { useKitTrial } from "./kit-trial";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { CompanyLogo, type CompanyLogoProps } from "./CompanyLogo";
import { StageMark } from "./StageMark";
import { SwipeCardContext, SwipingContext } from "./SwipeRow";
import { Text } from "./Text";

export type JobStage = "saved" | "applied";

export interface JobRowProps {
  title: string;
  company: string;
  /** Line three: level, place and pay (the level only when the title doesn't say it). */
  facts?: string;
  /** How old the posting is: 2h, 3d. */
  age?: string;
  /** Where the job is in your pipeline, at the end of line three. */
  stage?: JobStage;
  /** You haven't opened it yet. */
  unread?: boolean;
  /** Tracker's row (TR2b): the company is the one dark line, in Body Medium,
   * with the title and facts in ink-2 and a quiet time. Nothing changes for
   * being new. Today's row (`news`) makes line two the headline, the thing
   * that happened or to do, in Body Medium; lines one and three are ink-2. */
  headline?: "company" | "news";
  /** Waiting on you (Today's Needs you): the pink dot, on any row. */
  needsYou?: boolean;
  logo?: Omit<CompanyLogoProps, "size">;
  /** In the logo's slot instead: Coming up's date tile. */
  leading?: ReactNode;
  /** Line three in red: something's wrong (Admin's failing source). */
  factsBad?: boolean;
  /** Everything in `ink-3` and the logo faded: switched off (Admin's sources). */
  quiet?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  /** A zoom out of the row needs its height (RowZoom). */
  onLayout?: (event: LayoutChangeEvent) => void;
  /** What's in the age's slot is what the list is sorted by (pay): full ink. */
  ageStrong?: boolean;
  /** The row's menu again, for VoiceOver's actions rotor. */
  actions?: { id: string; label: string; run: () => void }[];
}

const stageLabels: Record<JobStage, string> = { saved: "Saved", applied: "Applied" };

/** Around the last row of a section: it ends without a separator, and the
 * space before the next header does the grouping (owner, 2026-11-08). */
export const LastInSection = createContext(false);

/**
 * The job row. On Jobs the title leads, up to two lines with the age at
 * its end, then "Company · Place · Pay" with the stage at the end (owner,
 * 2026-11-08, Paper "Critic fixes · Nov 8": the company used to take a line
 * of its own while the title was cut). Rows grow with the title, from 64.
 * Until you open a job the title is Medium; once opened it's Regular. That's
 * the one sign of new (owner, 2026-11-08: a pink dot and a darker age as
 * well made three, and the dot pushed the age out of its column). Pink stays
 * for Needs you, the dot after the age. The logo sits on the 16 margin; text
 * and separators start on the 68 line. Tracker's row makes the company the
 * headline and Today's the news, three lines of one line each, 84 tall.
 */
export function JobRow({ title, company, facts, age, ageStrong, stage, unread: newToYou, headline, needsYou = false, logo, leading, factsBad, quiet, onPress, onLongPress, onLayout, actions }: JobRowProps) {
  const tracker = headline === "company";
  const news = headline === "news";
  const unread = newToYou && !tracker && !news;
  const dot = needsYou;
  const titleFirst = !tracker && !news;
  const label = (titleFirst
    ? [unread ? "Unread" : null, needsYou ? "Needs you" : null, title, company, stage ? stageLabels[stage] : null, facts, age]
    : [unread ? "Unread" : null, needsYou ? "Needs you" : null, company, title, stage ? stageLabels[stage] : null, facts, age]
  ).filter(Boolean).join(", ");
  const weight = unread ? "medium" : "regular";
  // Never flattened: a link's native preview trigger needs exactly one child view.
  const swiping = useContext(SwipingContext);
  const inCard = useContext(SwipeCardContext);
  // The line under a row is being judged (ui/kit-trial.ts).
  const unlined = useKitTrial("feedRows") === "none";
  const last = useContext(LastInSection) || unlined;
  // The highlight waits 150ms, as iOS lists do, and a row being swiped
  // neither highlights nor opens.
  return <Pressable collapsable={false} unstable_pressDelay={150} accessibilityRole="button" accessibilityLabel={label}
    onPress={swiping ? undefined : onPress} onLongPress={swiping ? undefined : onLongPress} onLayout={onLayout}
    accessibilityActions={actions?.map((action) => ({ name: action.id, label: action.label }))}
    onAccessibilityAction={(event) => actions?.find((action) => action.id === event.nativeEvent.actionName)?.run()}
    style={({ pressed }) => [styles.row, titleFirst && styles.compact, inCard && styles.clear, pressed && !swiping && styles.pressed]}>
    <View style={[styles.logo, quiet && styles.faded]}>{leading ?? (logo ? <CompanyLogo {...logo} /> : null)}</View>
    {titleFirst ? <View style={[styles.text, last && styles.textLast, swiping && styles.textSwiped]}>
      <View style={styles.line}>
        <Text role="subhead" weight={weight} tone={quiet ? "ink-3" : "ink"} lines={2} flex>{title}</Text>
        {age || dot ? <View style={styles.age}>
          {age ? <Text role="subhead" tone={ageStrong ? "ink" : "ink-3"}>{age}</Text> : null}
          {dot ? <View style={styles.dot} /> : null}
        </View> : null}
      </View>
      <View style={styles.factsLine}>
        <Text role="subhead" tone={factsBad ? "bad" : quiet ? "ink-3" : "ink-2"} lines={1} flex>{[company, facts].filter(Boolean).join(" · ")}</Text>
        {stage ? <View style={styles.stage}>
          <StageMark stage={stage} tone="ink-3" />
          <Text role="subhead" tone="ink-3">{stageLabels[stage]}</Text>
        </View> : null}
      </View>
    </View> : <View style={[styles.text, last && styles.textLast, swiping && styles.textSwiped]}>
      <View style={styles.line}>
        <Text role={tracker ? "body" : "subhead"} weight={tracker ? "medium" : weight} tone={quiet ? "ink-3" : news ? "ink-2" : "ink"} lines={1} flex>{company}</Text>
        {age || dot ? <View style={styles.age}>
          {age ? <Text role="subhead" tone="ink-3">{age}</Text> : null}
          {dot ? <View style={styles.dot} /> : null}
        </View> : null}
      </View>
      <Text role={news ? "body" : "subhead"} weight={news ? "medium" : weight} tone={quiet ? "ink-3" : tracker ? "ink-2" : "ink"} lines={1}>{title}</Text>
      <View style={styles.factsLine}>
        <Text role="subhead" tone={factsBad ? "bad" : quiet ? "ink-3" : "ink-2"} lines={1} flex>{facts ?? ""}</Text>
        {stage ? <View style={styles.stage}>
          <StageMark stage={stage} tone="ink-3" />
          <Text role="subhead" tone="ink-3">{stageLabels[stage]}</Text>
        </View> : null}
      </View>
    </View>}
  </Pressable>;
}

const DOT = 8;

const styles = StyleSheet.create((theme) => {
  const block = theme.ui.type.subhead.line * 3;
  return {
    // At least 84: larger Dynamic Type sizes grow the row instead of clipping it.
    row: { flexDirection: "row", alignItems: "flex-start", minHeight: theme.ui.size.jobRow, backgroundColor: theme.ui.color.bg },
    pressed: { backgroundColor: theme.ui.color.fill },
    clear: { backgroundColor: "transparent" },
    // Jobs' row is two lines or three: a logo's height plus the padding.
    compact: { minHeight: theme.ui.size.jobRow - theme.ui.type.subhead.line },
    // Centred on the digits' height rather than the line box, which sits a point higher.
    dot: { width: DOT, height: DOT, borderRadius: DOT / 2, marginTop: 2, backgroundColor: theme.ui.color.accent },
    // Level with the first line: the logo spans lines one and two.
    logo: { width: theme.ui.size.keyline, paddingLeft: theme.ui.size.gutter, paddingTop: (theme.ui.size.jobRow - block) / 2 },
    age: { flexDirection: "row", alignItems: "center", gap: 6 },
    faded: { opacity: 0.5 },
    text: {
      flex: 1,
      minWidth: 0,
      alignSelf: "stretch",
      justifyContent: "center",
      paddingVertical: (theme.ui.size.jobRow - block) / 2,
      paddingRight: theme.ui.space["4"],
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.ui.color.separator,
    },
    textLast: { borderBottomWidth: 0 },
    // Clear rather than gone, so the row keeps its height as the card moves.
    textSwiped: { borderBottomColor: "transparent" },
    line: { flexDirection: "row", alignItems: "baseline", gap: theme.ui.space["2"] },
    // Centred, not on the baseline: the stage's icon has none, so on the
    // baseline it hung below and a saved row grew a point (owner, 2026-11-07).
    // Both sides are one subhead line, so the words still line up.
    factsLine: { flexDirection: "row", alignItems: "center", gap: theme.ui.space["2"] },
    stage: { flexDirection: "row", alignItems: "center", gap: theme.ui.space["1"] },
  };
});
