import { useEffect, useRef, type ReactNode } from "react";
import { Pressable, Switch, TextInput, View } from "react-native";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { face } from "./fonts";
import { Icon } from "./Icon";
import { CARET_LINE, Radio } from "./List";
import { Text } from "./Text";

/** A sheet's menu: rows on the sheet itself, under its title, with no card
 * round them and no rule between them (owner, 2026-12-08). Every row is one
 * height. `last` when nothing follows it; otherwise the next group stands 32
 * below, since room is all that parts them. */
export function Choices({ last = false, children }: { last?: boolean; children: ReactNode }) {
  return <View style={last ? null : styles.apart}>{children}</View>;
}

export interface ChoiceProps {
  title: string;
  /** A quieter line under the title ("Graduating this year or last"). */
  detail?: string;
  selected: boolean;
  onPress: () => void;
  /** One of several (a radio) or one of a set you can mix (a checkbox). */
  multiple?: boolean;
  /** A mark before the title, in a 24 slot (a stage's ring). */
  leading?: ReactNode;
  /** What it costs or holds, before the check ("$24.99"). */
  value?: string;
  /** Something typed at the row's end, before the check (an AmountInput). */
  trailing?: ReactNode;
}

/** A row to pick: title on the left, its mark on the right. The mark alone
 * says it's picked, so a one-line title stays Regular and never changes
 * width on a tap; over a detail line the title is Medium. */
export function Choice({ title, detail, selected, onPress, multiple = false, leading, value, trailing }: ChoiceProps) {
  return <Pressable onPress={onPress} accessibilityRole={multiple ? "checkbox" : "radio"} accessibilityState={{ checked: selected }}
    accessibilityLabel={title} style={({ pressed }) => [styles.row, detail ? styles.detailed : null, pressed && styles.pressed]}>
    {leading ? <View style={styles.leading}>{leading}</View> : null}
    <View style={styles.text}>
      <Text weight={detail ? "medium" : "regular"}>{title}</Text>
      {detail ? <Text role="footnote" tone="ink-3">{detail}</Text> : null}
    </View>
    {value ? <Text>{value}</Text> : null}
    {trailing}
    <Radio selected={selected} multiple={multiple} />
  </Pressable>;
}

export interface AmountInputProps {
  /** Whole dollars, or null while it's empty. */
  value: number | null;
  onChange: (value: number | null) => void;
  /** The most it takes; digits past it don't go in. */
  max: number;
  /** Focus it now: its row was just picked. */
  focused: boolean;
  onFocus?: () => void;
  label: string;
}

/** Whole dollars typed at a choice's end, where Plan's prices sit (Paper
 * "Support Pinkslip · Oct 22", A3, owner 2026-10-24): "$7" in Body ink with
 * the pink caret, on the number pad. Nothing below $1 or above `max` goes in,
 * so there's no error to show. */
export function AmountInput({ value, onChange, max, focused, onFocus, label }: AmountInputProps) {
  const { theme } = useUnistyles();
  const input = useRef<TextInput>(null);
  useEffect(() => {
    if (focused) input.current?.focus();
  }, [focused]);
  return <TextInput ref={input} value={value === null ? "" : `$${value}`} placeholder="Amount" placeholderTextColor={theme.ui.color["ink-3"]}
    onChangeText={(text) => {
      const digits = text.replace(/\D/g, "");
      if (!digits) return onChange(null);
      const next = Number(digits);
      if (next >= 1 && next <= max) onChange(next);
    }}
    onFocus={onFocus} keyboardType="number-pad" textAlign="right" accessibilityLabel={label}
    selectionColor={theme.ui.color.accent} style={[styles.amount, face.text]} />;
}

export interface ChoiceLinkProps {
  title: string;
  /** The current value, before the chevron ("SWE, Frontend +2", "Off"). */
  value?: string;
  /** Without it the row is a placeholder: its value and no chevron ("Soon"). */
  onPress?: () => void;
}

/** A menu row that opens something: its value, then a chevron. */
export function ChoiceLink({ title, value, onPress }: ChoiceLinkProps) {
  const content = <>
    <Text>{title}</Text>
    <Text tone="ink-3" align="right" lines={1} flex>{value}</Text>
    {onPress ? <Icon name="disclosure" size={12} tone="ink-4" stroke={CARET_LINE} /> : null}
  </>;
  if (!onPress) return <View style={[styles.row, styles.link]}>{content}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, styles.link, pressed && styles.pressed]}>
    {content}
  </Pressable>;
}

export interface ChoiceSwitchProps {
  title: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** A row with an on/off switch, tinted with the pink fill as in the design. */
export function ChoiceSwitch({ title, value, onChange }: ChoiceSwitchProps) {
  const { theme } = useUnistyles();
  return <View style={styles.row}>
    <View style={styles.text}><Text>{title}</Text></View>
    <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.ui.color["accent-fill"] }} style={styles.switch} accessibilityLabel={title} />
  </View>;
}

const styles = StyleSheet.create((theme) => ({
  // React Native pins a switch to the top of its row; iOS 26's shows it.
  switch: { alignSelf: "center" },
  apart: { marginBottom: theme.ui.space["3"] },
  row: { minHeight: theme.ui.size.openRow, flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"] },
  // Two lines need their own room above and below.
  detailed: { paddingVertical: theme.ui.space["3"] },
  link: { gap: theme.ui.space["2"] },
  text: { flex: 1, gap: 2 },
  leading: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  amount: { minWidth: 72, padding: 0, fontSize: theme.ui.type.body.size, lineHeight: theme.ui.type.body.line, color: theme.ui.color.ink },
  pressed: { opacity: 0.6 },
}));
