import { Host, Mask, Rectangle } from "@expo/ui/swift-ui";
import { foregroundStyle } from "@expo/ui/swift-ui/modifiers";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { useEffect, type ReactNode, type RefObject } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedRef, useAnimatedStyle, useDerivedValue, useScrollOffset, useSharedValue, type DerivedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { glassChanging } from "../theme/appearance";
import { useKitTrial } from "./kit-trial";
import { TAB_NAME_ABOVE, TAB_NAME_GONE } from "./TabHeader";
import { Text } from "./Text";

const GLASS = isLiquidGlassAvailable();

/** Controls that float over a scrolling page (a page's Back, share and ⋯):
 * Liquid Glass on iOS 26, as the tab bar is; white with the pill's shadow
 * before it. The grey `fill` is for buttons that sit on the page, not over
 * it, so content showed through them (owner, 2026-10-19). */
export function Floating({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <GlassView glassEffectStyle="regular" isInteractive style={[styles.root, style, !GLASS && styles.paper]}>{children}</GlassView>;
}

/** Stands in for glass during a theme change, the first thing inside it: the
 * two sheet colors that together match glass at rest, so it never shows the
 * gray iOS goes through (owner, Nov 9). */
export function GlassThemeCover() {
  const shown = useAnimatedStyle(() => ({ opacity: glassChanging.value }));
  if (!GLASS) return null;
  return <Animated.View pointerEvents="none" style={[styles.cover, shown]}>
    <View style={[styles.cover, styles.coverBase]} />
    <View style={[styles.cover, styles.coverTint]} />
  </Animated.View>;
}

/** Fine enough to read as a gradient over the longest fade. */
const FADE_STEPS = Array.from({ length: 48 }, (_, step) => step);

/** The page's own colour fading out over the top `height` points, under a
 * floating bar: what scrolls up there fades away instead of running under
 * the clock and the buttons. Solid through the status bar, or down to
 * `solidTo` points. */
export function TopEdgeFade({ height, solidTo }: { height: number; solidTo?: number }) {
  const insets = useSafeAreaInsets();
  const solid = Math.min(height, solidTo ?? insets.top);
  // Layers of the sheet's color, not a drawn gradient: a theme change reaches
  // the sheet at once, and a gradient's colors only after a redraw.
  return <View pointerEvents="none" style={[styles.fade, { height }]}>
    <View style={[styles.page, { height: solid }]} />
    {FADE_STEPS.map((step) => <View key={step} style={[styles.page, { height: (height - solid) / FADE_STEPS.length, opacity: 1 - (step + 0.5) / FADE_STEPS.length }]} />)}
  </View>;
}

/** Stops down a blur's mask, evenly spaced as SwiftUI's gradient takes them. */
const MASK_STOPS = 12;

/** The mask: solid for the first `solid` of its length, then easing out, so
 * there's no line where the blur stops. */
function maskColors(solid: number): string[] {
  return Array.from({ length: MASK_STOPS }, (_, i) => {
    const t = i / (MASK_STOPS - 1);
    const left = t <= solid ? 1 : 1 - (t - solid) / (1 - solid);
    const alpha = left * left * (3 - 2 * left);
    // Expo UI reads eight digits as #RRGGBBAA.
    return `#000000${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
  });
}

/** How far a tab's list has scrolled, for what follows the finger at its
 * top. Give its `list` to the list as its ref: `y` is then read where the
 * list scrolls, not a frame or two later through `onScroll`, which is what
 * made a name riding beside a row stutter (owner, 2026-12-10). Give `y` to
 * `TopEdge`.
 *
 * A list that insets itself for the status bar (`contentInsetAdjustmentBehavior`)
 * rests at minus the bar's height, not zero: say so with `adjusted`, or
 * everything here happens a status bar late. */
export function useTopEdge<T = unknown>({ adjusted = false, bar = 0 }: { adjusted?: boolean; /** The height of an iOS bar over the list, which the list also rests under. */ bar?: number } = {}) {
  const insets = useSafeAreaInsets();
  const restAt = adjusted ? -insets.top - bar : 0;
  const animated = useAnimatedRef();
  const offset = useSharedValue(restAt);
  // The list is at rest when the status bar's height is first known.
  useEffect(() => { offset.value = restAt; }, [offset, restAt]);
  useScrollOffset(animated, offset);
  const y = useDerivedValue(() => offset.value - restAt);
  // An animated ref is a function React calls; lists only need it to be a ref.
  return { y, list: animated as unknown as RefObject<T | null>,
    /** The offset the list is at when at its top. */
    restAt };
}

/** The pinned name's row, under the clock. */
const PINNED = 36;
/** Points of scroll over which the pinned name arrives, once the page's own is gone. */
const ARRIVE = 24;
/** The tab's button rides up this far with the page before it stops: from
 * the middle of its own row to the middle of the pinned one. */
const RIDE = TAB_NAME_ABOVE + (44 - PINNED) / 2;
/** How far the page's colour runs at rest, clear of the tab's name below it. */
const FADE_TAIL_REST = 16;

// Being judged (ui/kit-trial.ts; owner, 2026-12-10: the fade reads abrupt
// and should start earlier and run more gradually). Measured on Settings in
// iOS 26: rows begin to dim 46 points under the bar and the dimming runs 84
// points on an S-curve. It stops at about 70% and is never solid, because a
// blur makes what is left unreadable; the only blur this build has is the
// thin material, which lifts the dark page to gray. So ours ends solid
// under the name, and what can change is how soon and how slowly it gets
// there: it was solid 10 points under the bar after a 32-point run.
/** Where a row begins to dim, in points under the pinned row. */
const FADE_BEGINS = { today: 42, "60": 60, "80": 80, "100": 100 } as const;
/** How far up from there the dimming runs before it is at its most. */
const FADE_LENGTHS = { today: 32, "64": 64, "84": 84, "110": 110, "140": 140 } as const;
/** How much of the page's colour covers a row, 0 to 1, when `left` of the
 * fade is still above it (1 where it is at its most, 0 where it begins). */
const FADE_CURVES = {
  today: (left: number) => left * left,
  even: (left: number) => left,
  smooth: (left: number) => left * left * (3 - 2 * left),
  early: (left: number) => 1 - (1 - left) * (1 - left),
} as const;

/** How much of the pinned bar is there, 0 to 1, at this much scroll. */
function arrived(at: number) {
  "worklet";
  return Math.min(1, Math.max(0, (at - TAB_NAME_GONE) / ARRIVE));
}

/** An iOS 26 bar over a list: its height, and how far under its top the
 * middle of its buttons is (measured, iPhone 17 Pro). */
export const SYSTEM_BAR = 54;
const SYSTEM_BAR_MIDDLE = 20;
/** Where a `TabHeader` goes in a list under an iOS bar, to be on the bar's
 * own row beside its button: above the list's first point, which iOS puts
 * under the bar. Place it there (`position: "absolute"`, this as `top`);
 * what follows it starts at the bar's lower edge. A negative margin instead
 * makes the header shorter than what it draws, and the list then starts its
 * rows over the header's last line (owner's phone, 2026-12-10). */
export const TAB_HEADER_IN_BAR = -SYSTEM_BAR - TAB_NAME_ABOVE + SYSTEM_BAR_MIDDLE - 44 / 2;

/** The kit's pinned name over the middle of an iOS bar, arriving as
 * `TopEdge`'s does. The bar's own title stays, unseen: iOS shapes its blur
 * around the bar's real labels and buttons, and has none behind a name
 * drawn here. */
export function TopEdgeBarName({ y, name }: { y: DerivedValue<number>; name: string }) {
  const insets = useSafeAreaInsets();
  const label = useAnimatedStyle(() => {
    const shown = arrived(y.value);
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 6 }] };
  });
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.pinned, { top: insets.top, height: SYSTEM_BAR_MIDDLE * 2 }, label]}>
    <Text weight="medium" lines={1}>{name}</Text>
  </Animated.View>;
}

/** The top of a tab, as an iPhone's own bars have it (owner, 2026-12-10,
 * over iOS's thin material, which lifts to gray on the dark page, and over
 * a name on the left or one that shrinks). Rows dissolve into the page's
 * own colour as they go under the clock. Once the page's name has scrolled
 * away a small one takes its place, centred under the clock, and the tab's
 * button stays beside it: the dock has no words, so nothing else says
 * which tab this is (owner, 2026-12-09). All of it follows the finger.
 * Tabs only; a pushed page's bar keeps TopEdgeFade. The bottom has none:
 * rows show through the tab bar's glass (owner, 2026-11-08). */
export function TopEdge({ y, name, action }: {
  /** `useTopEdge().y` */
  y: DerivedValue<number>;
  name: string;
  /** The tab's button, kept in the pinned bar. Give the same one to
   * `TabHeader` with `actionKept`, which leaves its place empty. */
  action?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const begin = FADE_BEGINS[useKitTrial("fadeBegin")];
  const length = FADE_LENGTHS[useKitTrial("fadeLength")];
  const covered = FADE_CURVES[useKitTrial("fadeCurve")];
  // Where the colour is at its most, under the clock: above the screen's
  // top when the fade is longer than the bar is tall.
  const floor = PINNED + begin - length;
  const label = useAnimatedStyle(() => {
    const shown = arrived(y.value);
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 6 }] };
  });
  const solid = useAnimatedStyle(() => {
    const height = insets.top + floor * arrived(y.value);
    return { height: Math.max(0, height), marginTop: Math.min(0, height) };
  });
  const tail = useAnimatedStyle(() => ({ transform: [{ scaleY: (FADE_TAIL_REST + (length - FADE_TAIL_REST) * arrived(y.value)) / length }] }));
  // The button rides up with the page as far as the pinned row and stays
  // there, as a bar's controls do on iOS.
  const kept = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.min(y.value, RIDE) }] }));
  return <>
    {/* Always there: over an empty page it can't be seen, so nothing fades in or out. */}
    <View pointerEvents="none" style={styles.fade}>
      <Animated.View style={[styles.page, solid]} />
      <Animated.View style={[styles.tail, tail]}>
        {FADE_STEPS.map((step) => <View key={step}
          style={[styles.page, { height: length / FADE_STEPS.length, opacity: covered(1 - (step + 0.5) / FADE_STEPS.length) }]} />)}
      </Animated.View>
    </View>
    {/* The page's own name is the header VoiceOver reads; this is its echo. */}
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.pinned, { top: insets.top, height: PINNED }, label]}>
      <Text weight="medium" lines={1}>{name}</Text>
    </Animated.View>
    {action ? <Animated.View pointerEvents="box-none" style={[styles.kept, { top: insets.top + TAB_NAME_ABOVE }, kept]}>{action}</Animated.View> : null}
  </>;
}

/** A light blur behind and under the tab bar, gone a little above its top
 * (Kit: "Blur under the tab bar"). Fill the bar's own area with it: the
 * blur never reaches the rows above the bar. */
export function BottomEdgeBlur({ height }: { height: number }) {
  return <Host pointerEvents="none" ignoreSafeArea="all" style={[styles.bottomBlur, { height }]}>
    <Mask>
      <Rectangle modifiers={[foregroundStyle({ type: "material", material: "ultraThin" })]} />
      <Mask.Content>
        <Rectangle modifiers={[foregroundStyle({ type: "linearGradient", colors: maskColors(0.45), startPoint: { x: 0.5, y: 1 }, endPoint: { x: 0.5, y: 0 } })]} />
      </Mask.Content>
    </Mask>
  </Host>;
}

const styles = StyleSheet.create((theme) => ({
  root: { borderRadius: theme.ui.radius.full, overflow: "hidden" },
  paper: { backgroundColor: theme.ui.color["bg-elev"], boxShadow: theme.ui.shadow.pill, overflow: "visible" },
  fade: { position: "absolute", top: 0, left: 0, right: 0 },
  page: { backgroundColor: theme.ui.color.bg },
  cover: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  coverBase: { backgroundColor: theme.ui.color["bg-elev"] },
  coverTint: { backgroundColor: theme.ui.color.fill },
  bottomBlur: { position: "absolute", left: 0, right: 0, bottom: 0 },
  pinned: { position: "absolute", left: theme.ui.size.gutter, right: theme.ui.size.gutter, justifyContent: "center", alignItems: "center" },
  tail: { transformOrigin: "top" },
  kept: { position: "absolute", right: theme.ui.size.gutter, height: theme.ui.size.iconButton, justifyContent: "center" },
}));
