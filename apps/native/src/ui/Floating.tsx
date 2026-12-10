import { Host, Mask, Rectangle, ZStack } from "@expo/ui/swift-ui";
import { animation, Animation, foregroundStyle, opacity } from "@expo/ui/swift-ui/modifiers";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedRef, useAnimatedStyle, useDerivedValue, useScrollOffset, useSharedValue, withTiming, type DerivedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { glassChanging } from "../theme/appearance";
import { kitTrial, useKitTrial } from "./kit-trial";
import { motion, timing } from "./motion";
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

/** Fine enough to read as a gradient over the bar's short tail. */
const FADE_STEPS = Array.from({ length: 24 }, (_, step) => step);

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

/** How far the blur runs past the status bar before it's gone. */
const BLUR_TAIL = 44;
/** The material samples past its own edges and lightens there, so it
 * reaches this far beyond the screen on every side but the bottom. */
const BLUR_BLEED = 24;
/** The page's own colour over the blur, so it reads as the page going soft
 * rather than a grey band (2026-10-22: the owner found the blur off; the
 * thin material alone is a lighter grey than the dark page). */
const TINT = 0.7;
/** Stops down the mask, evenly spaced as SwiftUI's gradient takes them. */
const MASK_STOPS = 12;
const FADE = Animation.easeOut({ duration: motion.topEdge.duration / 1000 });
const TINT_FADE = timing({ duration: motion.topEdge.duration, curve: [0, 0, 0.58, 1] });

/** The mask: solid through the bleed and the status bar, then easing out
 * over the tail, so there's no line where the blur stops. */
function maskColors(solid: number): string[] {
  return Array.from({ length: MASK_STOPS }, (_, i) => {
    const t = i / (MASK_STOPS - 1);
    const left = t <= solid ? 1 : 1 - (t - solid) / (1 - solid);
    const alpha = left * left * (3 - 2 * left);
    // Expo UI reads eight digits as #RRGGBBAA.
    return `#000000${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
  });
}

/** Points scrolled before the blur shows: the room over a tab's name is empty. */
const UNDER = TAB_NAME_ABOVE;

/** How far a tab's list has scrolled: `under` once anything is under the
 * clock, `gone` once the tab's name is, and `y` itself for what follows the
 * finger. Give its `list` to the list as its ref: `y` is then read where the
 * list scrolls, not a frame or two later through `onScroll`, which is what
 * made a name riding beside a row stutter (owner, 2026-12-10). Pass it to
 * `useTabBarScroll` too, and spread it onto `TopEdgeBlur`.
 *
 * A list that insets itself for the status bar (`contentInsetAdjustmentBehavior`)
 * rests at minus the bar's height, not zero: say so with `adjusted`, or
 * everything here happens a status bar late. */
export function useTopEdge<T = unknown>({ adjusted = false }: { adjusted?: boolean } = {}) {
  const [at, setAt] = useState({ under: false, gone: false });
  const last = useRef(at);
  const insets = useSafeAreaInsets();
  const restAt = adjusted ? -insets.top : 0;
  const rest = useRef(restAt);
  rest.current = restAt;
  const animated = useAnimatedRef();
  const offset = useSharedValue(restAt);
  // The list is at rest when the status bar's height is first known.
  useEffect(() => { offset.value = restAt; }, [offset, restAt]);
  useScrollOffset(animated, offset);
  const y = useDerivedValue(() => offset.value - restAt);
  const onScrollY = useCallback((raw: number) => {
    const offset = raw - rest.current;
    // A name that shrinks is in the bar as soon as it has ridden up to it.
    const next = { under: offset > UNDER, gone: offset > (kitTrial("pinnedName") === "shrink" ? RIDE : TAB_NAME_GONE) };
    if (next.under === last.current.under && next.gone === last.current.gone) return;
    last.current = next;
    setAt(next);
  }, []);
  // An animated ref is a function React calls; lists only need it to be a ref.
  return { under: at.under, gone: at.gone, y, onScrollY, list: animated as unknown as RefObject<T | null> };
}

/** The pinned name's row, under the clock. */
const PINNED = 36;
/** Points of scroll over which the pinned name arrives, once the page's own is gone. */
const ARRIVE = 24;
/** A name that shrinks rides up this far with the page before it stops:
 * from the middle of its own row to the middle of the pinned one. */
const RIDE = TAB_NAME_ABOVE + (44 - PINNED) / 2;
/** It goes on shrinking a little past where it stops, to 17 from 28. */
const SHRINK_OVER = RIDE + 16;
const SHRUNK = 17 / 28;
/** How far the page's colour runs past its solid part in the fade. At rest
 * it is short, clear of the tab's name below it. Once the name is pinned it
 * is as long as a row and starts inside the name's row, as iOS's own bars dissolve: 16
 * under a solid row read as a hard band (owner, 2026-12-10). */
const FADE_TAIL_REST = 16;
const FADE_TAIL = 72;
/** How much of the pinned row stays solid. The tail's first points are
 * nearly solid too, so a row never shows through the name's letters, and
 * is all but gone where it reaches the tab's button. A shorter tail under
 * a fuller row caught one line of a row half-faded with the next one whole. */
const FADE_SOLID = 0.6;

/** What scrolls up under the clock on a tab goes soft instead of running
 * under it: iOS's own blur (a SwiftUI material, so it follows light and
 * dark on every iOS version), solid through the status bar and fading out
 * just under it (owner, 2026-10-19, Paper "Consistency · Oct 19", C7b: the
 * flat band was harsh). Like iOS's scroll edge it shows only once something
 * is under it, so a tab at rest has nothing there. Tabs only; a pushed
 * page's bar keeps TopEdgeFade. The bottom has none: rows show through the
 * tab bar's glass (owner, 2026-11-08: keep the translucency, for now).
 *
 * Given the tab's `name`, it stays under the clock in a thin bar once the
 * page's own has scrolled away (owner, 2026-12-09: the dock has no words,
 * so nothing else said which tab this is). */
export function TopEdgeBlur({ under, gone = false, y, name, action }: {
  under: boolean;
  gone?: boolean;
  y?: DerivedValue<number>;
  name?: string;
  /** The tab's button, kept in the pinned bar. Give the same one to
   * `TabHeader` with `actionKept`, which leaves its place empty. */
  action?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const fade = useKitTrial("topEdge") === "fade" && y !== undefined;
  const how = useKitTrial("pinnedName");
  const shrinks = how === "shrink" && y !== undefined && name !== undefined;
  const pinned = name !== undefined && gone;
  const rise = useSharedValue(pinned ? 1 : 0);
  useEffect(() => { rise.value = withTiming(pinned ? 1 : 0, TINT_FADE); }, [rise, pinned]);
  // The fade's name follows the finger; the blur's arrives on the blur's timer.
  const arrived = (at: number) => { "worklet"; return Math.min(1, Math.max(0, (at - TAB_NAME_GONE) / ARRIVE)); };
  const label = useAnimatedStyle(() => {
    const shown = shrinks ? 0 : fade ? arrived(y.value) : rise.value;
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 6 }] };
  });
  // The bar closes behind a shrinking name once it has stopped, so the
  // tab's button on the same row isn't cut off on its way up.
  const solid = useAnimatedStyle(() => {
    if (!fade || name === undefined) return { height: insets.top };
    const closed = shrinks ? Math.min(1, Math.max(0, (y.value - RIDE) / 16)) : arrived(y.value);
    return { height: insets.top + PINNED * FADE_SOLID * closed };
  });
  const tail = useAnimatedStyle(() => {
    const closed = !fade || name === undefined ? 0 : shrinks ? Math.min(1, Math.max(0, (y.value - RIDE) / 16)) : arrived(y.value);
    return { transform: [{ scaleY: (FADE_TAIL_REST + (FADE_TAIL - FADE_TAIL_REST) * closed) / FADE_TAIL }] };
  });
  // The tab's button rides up with the page as far as the pinned row and
  // stays there, as a bar's controls do on iOS.
  const kept = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.min(y?.value ?? 0, RIDE) }] }));
  const riding = useAnimatedStyle(() => {
    const at = y?.value ?? 0;
    const shrunk = Math.min(1, Math.max(0, at / SHRINK_OVER));
    return { transform: [{ translateY: -Math.min(at, RIDE) }, { scale: 1 - (1 - SHRUNK) * shrunk }] };
  });
  return <>
    {fade
      // Always there: over an empty page it can't be seen, so nothing fades in or out.
      ? <View pointerEvents="none" style={styles.fade}>
        <Animated.View style={[styles.page, solid]} />
        <Animated.View style={[styles.tail, tail]}>
          {FADE_STEPS.map((step) => {
            const left = 1 - (step + 0.5) / FADE_STEPS.length;
            return <View key={step} style={[styles.page, { height: FADE_TAIL / FADE_STEPS.length, opacity: left * left * (3 - 2 * left) }]} />;
          })}
        </Animated.View>
      </View>
      : <>
        <EdgeBlur shown={under} solid={insets.top} />
        {name === undefined ? null : <EdgeBlur shown={pinned} solid={insets.top + PINNED} />}
      </>}
    {/* The page's own name is the header VoiceOver reads; this is its echo,
        on the page's own margin so the name shrinks in place. */}
    {name === undefined ? null : <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.pinned, how === "centre" && styles.pinnedCentre, { top: insets.top, height: PINNED }, label]}>
      <Text weight="medium" lines={1}>{name}</Text>
    </Animated.View>}
    {shrinks ? <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.riding, { top: insets.top + TAB_NAME_ABOVE }, riding]}>
      <Text role="title1" lines={1}>{name}</Text>
    </Animated.View> : null}
    {action ? <Animated.View pointerEvents="box-none" style={[styles.kept, { top: insets.top + TAB_NAME_ABOVE }, kept]}>{action}</Animated.View> : null}
  </>;
}

/** The blur and its tint, solid for `solid` points from the top, then a tail. */
function EdgeBlur({ shown: under, solid }: { shown: boolean; solid: number }) {
  const height = BLUR_BLEED + solid + BLUR_TAIL;
  const colors = maskColors((BLUR_BLEED + solid) / height);
  const shown = useSharedValue(under ? 1 : 0);
  useEffect(() => { shown.value = withTiming(under ? 1 : 0, TINT_FADE); }, [shown, under]);
  const tint = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <>
    <Host pointerEvents="none" ignoreSafeArea="all" style={[styles.blur, { height }]}>
      <Mask>
        <ZStack modifiers={[opacity(under ? 1 : 0), animation(FADE, under)]}>
          <Rectangle modifiers={[foregroundStyle({ type: "material", material: "ultraThin" })]} />
        </ZStack>
        <Mask.Content>
          <Rectangle modifiers={[foregroundStyle({ type: "linearGradient", colors, startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } })]} />
        </Mask.Content>
      </Mask>
    </Host>
    {/* The tint, in layers of the sheet's color shaped like the mask. The
        material changes with the page by itself; a color handed to SwiftUI
        waits for a redraw, and popped 0.3s after a theme change (owner, Nov 9). */}
    <Animated.View pointerEvents="none" style={[styles.fade, { height: solid + BLUR_TAIL }, tint]}>
      <View style={[styles.page, { height: solid, opacity: TINT }]} />
      {FADE_STEPS.map((step) => {
        const left = 1 - (step + 0.5) / FADE_STEPS.length;
        return <View key={step} style={[styles.page, { height: BLUR_TAIL / FADE_STEPS.length, opacity: TINT * left * left * (3 - 2 * left) }]} />;
      })}
    </Animated.View>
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
  blur: { position: "absolute", top: -BLUR_BLEED, left: -BLUR_BLEED, right: -BLUR_BLEED },
  bottomBlur: { position: "absolute", left: 0, right: 0, bottom: 0 },
  pinned: { position: "absolute", left: theme.ui.size.gutter, right: theme.ui.size.gutter, justifyContent: "center" },
  pinnedCentre: { alignItems: "center" },
  tail: { transformOrigin: "top" },
  kept: { position: "absolute", right: theme.ui.size.gutter, height: theme.ui.size.iconButton, justifyContent: "center" },
  // Over the page's own name, on its row; it shrinks toward the margin.
  riding: { position: "absolute", left: theme.ui.size.gutter, height: theme.ui.size.iconButton, justifyContent: "center", transformOrigin: "left center" },
}));
