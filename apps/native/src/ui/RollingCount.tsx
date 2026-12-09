import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { StyleSheet } from "react-native-unistyles";
import { scheduleOnRN } from "react-native-worklets";
import { useMotionTrial } from "./motion-trial";
import { Text, type TextProps, type TextRole, type TextTone } from "./Text";

const ROLL = { duration: 260, easing: Easing.bezier(0.23, 1, 0.32, 1) };

/**
 * A count that rolls only the digits that change, up when it grows and down
 * when it shrinks (Kit: "Counts roll"). Everything else stays put.
 */
export function RollingCount({ value, role, tone, weight }: { value: string; role: TextRole; tone: TextTone; weight?: TextProps["weight"] }) {
  const on = useMotionTrial("countRoll");
  const reduced = useReducedMotion();
  const [change, setChange] = useState({ now: value, before: value, turn: 0 });
  useEffect(() => {
    setChange((last) => (last.now === value ? last : { now: value, before: last.now, turn: last.turn + 1 }));
  }, [value]);
  if (!on || reduced || change.before === change.now) return <Text role={role} tone={tone} weight={weight}>{value}</Text>;
  const length = Math.max(change.now.length, change.before.length);
  const now = change.now.padStart(length, " ");
  const before = change.before.padStart(length, " ");
  const up = (parseInt(change.now, 10) || 0) >= (parseInt(change.before, 10) || 0);
  // Back to plain text once it has rolled, so the digits sit as one word again.
  const settle = (turn: number) => setChange((last) => (last.turn === turn ? { ...last, before: last.now } : last));
  return <View style={styles.row} accessible accessibilityLabel={value}>
    {Array.from(now, (char, index) => char === before[index]
      ? <Text key={index} role={role} tone={tone} weight={weight}>{char}</Text>
      : <Digit key={`${change.turn}-${index}`} from={before[index]!} to={char} up={up} role={role} tone={tone} weight={weight} onDone={() => settle(change.turn)} />)}
  </View>;
}

function Digit({ from, to, up, role, tone, weight, onDone }: { from: string; to: string; up: boolean; role: TextRole; tone: TextTone; weight?: TextProps["weight"]; onDone: () => void }) {
  const [height, setHeight] = useState(0);
  const progress = useSharedValue(0);
  useEffect(() => {
    if (height > 0) progress.value = withTiming(1, ROLL, (finished) => { if (finished) scheduleOnRN(onDone); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once the digit is measured
  }, [height, progress]);
  const sign = up ? 1 : -1;
  const leaving = useAnimatedStyle(() => ({ opacity: 1 - progress.value, transform: [{ translateY: -sign * height * progress.value }] }));
  const arriving = useAnimatedStyle(() => ({ opacity: progress.value, transform: [{ translateY: sign * height * (1 - progress.value) }] }));
  return <View style={styles.digit}>
    {/* Holds the new digit's room; the two moving copies sit over it. */}
    <View style={styles.hidden} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <Text role={role} tone={tone} weight={weight}>{to.trim() ? to : "0"}</Text>
    </View>
    <Animated.View style={[styles.layer, leaving]}><Text role={role} tone={tone} weight={weight}>{from}</Text></Animated.View>
    <Animated.View style={[styles.layer, arriving]}><Text role={role} tone={tone} weight={weight}>{to}</Text></Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  digit: { overflow: "hidden" },
  hidden: { opacity: 0 },
  layer: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "flex-end" },
});
