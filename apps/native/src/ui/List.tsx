import { Menu, type MenuItem } from "./Menu";
import { createContext, useContext, type ReactNode } from "react";
import { Pressable, Switch, View } from "react-native";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { Icon } from "./Icon";
import { RollingCount } from "./RollingCount";
import { Text } from "./Text";

/** The slot for a row's leading icon, so titles line up down the group. */
const LEADING = 28;

/** The check in a picked box: 14 with a 2pt line, the weight of the box's
 * own ring, so it reads as a check and not a pink square (owner, 2026-12-08:
 * 12 with a 1pt line looked thin). */
const CHECK = 14;
const CHECK_LINE = 2;

/** A header's caret sits beside Medium words, so it takes the heavier line. */
const HEADER_CARET = 2;

/** Rows on a white page are settings (Paper "You · Oct 14"): quieter values
 * (`ink-3`) and details (Footnote), as iOS draws Settings. */
const SettingsRows = createContext(false);

export interface ListGroupProps {
  /** The section's name above the rows. */
  header?: string;
  /** How many, at the far right in the header's own size and color. */
  count?: number;
  /** The header in pink: Admin's Needs you. */
  needsYou?: boolean;
  /** Quiet note under the rows (what stays free, what a setting does). */
  footer?: string;
  /** `fill` for settings on a white page (Paper "Email tracking · Oct 14"):
   * its rows' values and details are quieter. */
  surface?: "elevated" | "fill";
  children: ReactNode;
}

/** A group of rows on the page: no card round them and no lines between
 * them (owner, 2026-12-08). They start on the page's 16 margin, level with
 * the title above, and room alone parts one group from the next. */
export function ListGroup({ header, count, needsYou, footer, surface = "elevated", children }: ListGroupProps) {
  return <View style={styles.group}>
    {header ? <View style={styles.header}>
      <Text role="section" tone={needsYou ? "accent" : "ink"} flex>{header}</Text>
      {count !== undefined ? <Text role="section" tone={needsYou ? "accent" : "ink"}>{String(count)}</Text> : null}
    </View> : null}
    <SettingsRows.Provider value={surface === "fill"}>{children}</SettingsRows.Provider>
    {footer ? <View style={styles.footer}><Text role="footnote" tone="ink-3">{footer}</Text></View> : null}
  </View>;
}

/** `pick` is the up-and-down caret of a row whose value opens a menu in place. */
export type ListAccessory = "chevron" | "pick" | "check" | "radio" | "switch" | "none";

export interface ListItemProps {
  title: string;
  /** A small mark right after the title: a sign-in that needs setting up. */
  titleMark?: ReactNode;
  /** A second, quieter line under the title, or beside it with `inline`. */
  detail?: string;
  inline?: boolean;
  /** The current value on the right (Daily, $24.99, 8:00 AM). */
  value?: string;
  leading?: ReactNode;
  accessory?: ListAccessory;
  selected?: boolean;
  onPress?: () => void;
  /** With `accessory="switch"`: the switch flips `selected`. */
  onToggle?: (value: boolean) => void;
  /** A small mark after the value, in place of an accessory (copy). */
  trailing?: ReactNode;
  /** Red, for a row that deletes or clears (Delete account, Clear resume). */
  destructive?: boolean;
  /** The thing to do, as a verb (Admin's Needs you): the title in Medium and
   * the detail a Subhead in `ink-2` under it. */
  headline?: boolean;
}

/** A list row: 48 at least, title on the left, value and accessory on the
 * right. Its title is Regular whether picked or not: the mark says so. */
export function ListItem({ title, titleMark, detail, inline, value, leading, accessory = "none", selected = false, onPress, onToggle, trailing, destructive, headline }: ListItemProps) {
  const { theme } = useUnistyles();
  const settings = useContext(SettingsRows);
  if (accessory === "switch") {
    return <View style={styles.row}>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.text}>
        <Text>{title}</Text>
        {detail ? <Text role={settings ? "footnote" : "subhead"} tone="ink-3">{detail}</Text> : null}
      </View>
      {/* The system switch, tinted with the pink fill as in the design. */}
      <Switch value={selected} onValueChange={onToggle} trackColor={{ true: theme.ui.color["accent-fill"] }} style={styles.switch} accessibilityLabel={title} />
    </View>;
  }
  const content = <>
    {leading ? <View style={styles.leading}>{leading}</View> : null}
    <View style={[styles.text, inline && styles.inline]}>
      {titleMark ? <View style={styles.titleRow}>
        <Text weight={headline ? "medium" : "regular"} tone={destructive ? "bad" : "ink"} lines={1}>{title}</Text>
        {titleMark}
      </View> : <Text weight={headline ? "medium" : "regular"} tone={destructive ? "bad" : "ink"}>{title}</Text>}
      {detail ? <Text role={settings && !headline ? "footnote" : "subhead"} tone={headline ? "ink-2" : "ink-3"} lines={headline ? 1 : undefined}>{detail}</Text> : null}
    </View>
    {/* A long value (a resume's file name) gives way before the title does. */}
    {value ? <View style={styles.value}><Text tone={settings ? "ink-3" : "ink-2"} lines={1}>{value}</Text></View> : null}
    {trailing}
    {/* A value without a chevron keeps the chevron's room, so values line up
        down a group (owner, 2026-10-15). */}
    {value && !trailing && accessory === "none" ? <View style={styles.chevronRoom} /> : null}
    {accessory === "chevron" ? <Icon name="disclosure" size={12} tone="ink-4" /> : null}
    {accessory === "pick" ? <Icon name="pick" size={12} tone="ink-4" /> : null}
    {accessory === "check" && selected ? <Icon name="done" size={17} tone="accent" /> : null}
    {accessory === "radio" ? <Radio selected={selected} /> : null}
  </>;
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return <Pressable accessibilityRole={accessory === "radio" ? "radio" : "button"} accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>{content}</Pressable>;
}

/** The 24pt mark at a row's end, told apart before a tap (owner,
 * 2026-12-08): pick one is a ring that takes a dot, pick several (`multiple`)
 * a square box that fills pink with a check. */
export function Radio({ selected, multiple = false }: { selected: boolean; multiple?: boolean }) {
  if (!multiple) {
    return <View style={[styles.mark, selected ? styles.ringOn : styles.markOff]}>
      {selected ? <View style={styles.dot} /> : null}
    </View>;
  }
  return <View style={[styles.mark, styles.box, selected ? styles.boxOn : styles.markOff]}>
    {selected ? <Icon name="done" size={CHECK} tone="accent-ink" stroke={CHECK_LINE} /> : null}
  </View>;
}

export interface SectionHeaderProps {
  title: string;
  /** How many, at the far right in the label's own size and color. */
  count?: string | number;
  /** Pink, the number too, only when something is waiting on you. */
  needsYou?: boolean;
  /** A mark before the label: Tracker's stage ring, in its stage's color. */
  leading?: ReactNode;
  /** Opens a system menu from the name, with a down caret: the sort on Jobs. */
  menu?: ReadonlyArray<MenuItem>;
  /** Makes the header the way into its group, with a chevron at the far
   * right after the count. */
  onPress?: () => void;
  /** The first thing under the title or chips: 16 above it. After a list
   * it's 36 (owner, 2026-11-08). */
  first?: boolean;
}

/** The name above a run of plain rows (New today, Earlier this week), with
 * its count at the far right in the same size and color (owner, 2026-11-08,
 * Paper "Section headers and counts · Nov 8", D). */
export function SectionHeader({ title, count, needsYou, leading, onPress, first, menu }: SectionHeaderProps) {
  const tone = needsYou ? "accent" : "ink";
  const label = count === undefined ? title : `${title}, ${count}`;
  // The number and the caret follow the words as one quiet tail (owner,
  // 2026-12-09): at the row's far end the number sat on top of the rows'
  // dates and read as one of them.
  const number = count !== undefined ? <RollingCount value={String(count)} role="section" weight="regular" tone="ink-3" /> : null;
  const content = <>
    {leading ? <View style={styles.sectionLeading}>{leading}</View> : null}
    <View style={[styles.sectionLabel, menu && styles.sectionLabelCentered]}>
      {menu ? <View style={styles.sectionMenu}>
        {/* A new name gets a new host: an old one shows it off-centre for a moment. */}
        <Menu key={title} items={menu}>
          <View style={styles.sectionMenuName} accessibilityRole="button" accessibilityLabel={`Sorted by ${title}`}>
            <Text role="section" tone={tone}>{title}</Text>
            {number}
            <Icon name="down" size={12} tone="ink-3" stroke={HEADER_CARET} />
          </View>
        </Menu>
      </View> : <Text role="section" tone={tone}>{title}</Text>}
      {menu ? null : number}
      {onPress ? <View style={styles.sectionChevron}><Icon name="disclosure" size={13} tone="ink-3" stroke={HEADER_CARET} /></View> : null}
    </View>
  </>;
  if (menu) return <View style={[styles.section, first && styles.sectionFirst]}>{content}</View>;
  if (!onPress) return <View style={[styles.section, first && styles.sectionFirst]} accessible accessibilityRole="header" accessibilityLabel={label}>{content}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
    style={({ pressed }) => [styles.section, first && styles.sectionFirst, pressed && styles.sectionPressed]}>{content}</Pressable>;
}

const styles = StyleSheet.create((theme) => ({
  titleRow: { flexDirection: "row", alignItems: "center", gap: theme.ui.space["1"] + 2 },
  // A menu's host has no baseline to line up with.
  sectionLabelCentered: { alignItems: "center" },
  sectionMenu: { flex: 1, alignItems: "flex-start" },
  sectionMenuName: { flexDirection: "row", alignItems: "center", gap: theme.ui.space["1"] + 2 },
  // React Native pins a switch to the top of its row; iOS 26's shows it.
  switch: { alignSelf: "center" },
  // Room is all that groups rows, so a group keeps 8 of its own above and below.
  group: { paddingHorizontal: theme.ui.space["4"], paddingVertical: theme.ui.space["2"] },
  // A row's own height already clears its label, so the label sits on its rows.
  header: { flexDirection: "row", alignItems: "baseline", gap: theme.ui.space["2"] },
  footer: { paddingTop: theme.ui.space["2"] },
  // One height for every kind of row: no line hides a difference any more.
  row: { minHeight: theme.ui.size.openRow, flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"], paddingVertical: theme.ui.space["2"] },
  pressed: { opacity: 0.6 },
  // On the page's margin, under the title above.
  leading: { width: LEADING, alignItems: "flex-start" },
  chevronRoom: { width: 12 },
  text: { flex: 1, minWidth: 0 },
  value: { flexShrink: 1, maxWidth: "60%" },
  inline: { flexDirection: "row", alignItems: "baseline", gap: theme.ui.space["2"] },
  mark: { width: theme.ui.size.hole, height: theme.ui.size.hole, borderRadius: theme.ui.radius.full, alignItems: "center", justifyContent: "center" },
  markOff: { borderWidth: 1.75, borderColor: theme.ui.color["ink-4"] },
  // A mark or switch changes a setting, so "on" is pink (docs/design-system.md).
  ringOn: { borderWidth: 2.25, borderColor: theme.ui.color["accent-fill"] },
  dot: { width: 11, height: 11, borderRadius: theme.ui.radius.full, backgroundColor: theme.ui.color["accent-fill"] },
  box: { borderRadius: 7, borderCurve: "continuous" },
  boxOn: { backgroundColor: theme.ui.color["accent-fill"] },
  section: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.ui.space["2"],
    paddingHorizontal: theme.ui.space["4"],
    paddingTop: 36,
    paddingBottom: theme.ui.space["2"],
  },
  sectionFirst: { paddingTop: theme.ui.space["4"] },
  // One width for every stage's mark, so the labels start on one line and
  // the ring's edge sits on the margin (its box has 2 of air each side).
  sectionLeading: { width: 20, marginLeft: -2, alignItems: "center" },
  sectionLabel: { flex: 1, flexDirection: "row", alignItems: "baseline", gap: theme.ui.space["1"] + 2 },
  // Centred on the text rather than its baseline; pulled in past the air in
  // its own box, so it reads as the number's tail and not a third word.
  sectionChevron: { alignSelf: "center", marginLeft: -5 },
  sectionPressed: { opacity: 0.6 },
}));
