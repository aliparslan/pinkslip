import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Modal, Pressable, View, useWindowDimensions, type ScrollViewProps } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView, type PanGesture } from "react-native-gesture-handler";
import Animated, {
  scrollTo, useAnimatedKeyboard, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { scheduleOnRN } from "react-native-worklets";
import { Icon } from "./Icon";
import { SHEET_TOP, useKitTrial } from "./kit-trial";
import { motion, rubberBand, timing } from "./motion";
import { SHEET_BOTTOM_RADIUS, SHEET_INSET, SHEET_PADDING, SHEET_RADIUS } from "./sheet-geometry";
import { Text } from "./Text";

/** Vaul's drawer motion, from the tokens: one curve, quick off the mark with
 * a long soft landing, for opening, closing and settling back. */
const OPEN = timing(motion.sheet.open);
const CLOSE = timing(motion.sheet.close);
const HAND_OFF = timing(motion.sheet.handOff);
const SETTLE = timing(motion.sheet.settle);
/** One sheet whose steps trade places in it, as Family's trays do (owner,
 * 2026-11-08: "copy that directly", after a sheet that emptied and then
 * filled read as disappearing and reappearing). The numbers are from Emil
 * Kowalski's rebuild of the trays (emilkowal.ski/ui/family-tray-system): the
 * height eases over 270ms while, in the same 270ms, the old step fades out
 * and the new one fades in, each between full size and 96%. Steps hang from
 * the sheet's top edge, so they travel with it instead of being uncovered by
 * it. A step whose content changes (a list loading in) eases the height. */
const TRAY_HEIGHT = timing(motion.sheet.resize);
const TRAY_STEP = timing({ duration: 270, curve: [0.26, 0.08, 0.25, 1] });
const TRAY_STEP_SCALE = 0.96;
/** Let go past this share of the sheet's height, or flick down faster than
 * this, and it closes. */
const CLOSE_SHARE = motion.sheet.closeShare;
const CLOSE_SPEED = motion.sheet.closeSpeed;
/** Room above a step's first line, under the grab bar, which is also where a
 * drag usually starts: `SHEET_TOP` in ui/kit-trial.ts, while it's being
 * judged (24 today). */

interface SheetContextValue {
  close: () => void;
  /** Close quickly, because the next thing is waiting (useSheet). */
  handOff: () => void;
  /** Set while a step has something to lose: a swipe or a tap behind the
   * sheet runs it instead of closing. */
  guard: RefObject<(() => void) | null>;
  drag: PanGesture;
  /** How far the step's list is scrolled; the sheet only follows a drag down from the top. */
  scrollY: SharedValue<number>;
  /** How many lists the sheet holds; with one, a drag up scrolls instead of nudging the sheet. */
  lists: SharedValue<number>;
  offset: SharedValue<number>;
  /** Each step reports its height here: the first opens the sheet. */
  measure: (height: number) => void;
  /** Set once the sheet has laid out: the step it opened with doesn't fade in. */
  opened: RefObject<boolean>;
  /** The tallest a step can be: the screen below the status bar. */
  maxHeight: number;
  /** Closes unless a step's guard asks first. */
  dismiss: () => void;
  /** The grab bar is the sheet's, so a step says whether it wants one. */
  showGrabber: (shown: boolean) => void;
}

const SheetContext = createContext<SheetContextValue | null>(null);

function useSheetContext() {
  const sheet = useContext(SheetContext);
  if (!sheet) throw new Error("Sheet parts used outside a Sheet");
  return sheet;
}

/** Closes the sheet it's inside: slides it away, then runs onClosed. */
export function useSheet() {
  const { close, handOff } = useSheetContext();
  return { close, handOff };
}

/** While `active`, swiping the sheet away or tapping behind it runs
 * `onBlocked` (say, to ask about unsaved changes) and the sheet settles back.
 * `close()` from useSheet always closes. */
export function useSheetGuard(active: boolean, onBlocked: () => void) {
  const { guard } = useSheetContext();
  const latest = useRef(onBlocked);
  useEffect(() => {
    latest.current = onBlocked;
  });
  useEffect(() => {
    if (!active) return;
    guard.current = () => latest.current();
    return () => {
      guard.current = null;
    };
  }, [active, guard]);
}

export interface SheetProps {
  /** Runs once the sheet has slid away. */
  onClosed: () => void;
  /** Off, the page behind stays bright: onboarding's questions keep the feed
   * in view as its jobs arrive. */
  dim?: boolean;
  children: ReactNode;
}

/**
 * Pinkslip's own sheet, in place of the system's: it floats 8pt in from the
 * screen's edges with 40pt corners, sizes to each step, and wears a grab bar
 * instead of a close button (Paper "Filters and Apply"). Its steps trade
 * places in it: the sheet eases to each step's height while the old step
 * fades out and the new one fades in. Drag or
 * flick it down to close, or tap the page behind it; a list only hands the
 * drag to the sheet when it was already at its top. A step with unsaved
 * changes can ask first (useSheetGuard). What a sheet holds is a plain menu
 * (Choices); paper objects stay on their pages.
 */
export function Sheet({ onClosed, dim = true, children }: SheetProps) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const offset = useSharedValue(height);
  const shade = useSharedValue(0);
  /** The height of the step in front, which sets how far a drag has to go. */
  const cardHeight = useSharedValue(height);
  const scrollY = useSharedValue(0);
  const lists = useSharedValue(0);
  const anchor = useSharedValue(0);
  const fromTop = useSharedValue(true);
  const opened = useRef(false);
  const trayHeight = useSharedValue(0);
  const [grabber, showGrabber] = useState(true);
  const guard = useRef<(() => void) | null>(null);
  const maxHeight = height - insets.top - SHEET_INSET;

  // The first step to lay out opens the sheet, rising its own height.
  const measure = useCallback((contentHeight: number) => {
    cardHeight.value = contentHeight;
    if (opened.current) {
      trayHeight.value = withTiming(contentHeight, TRAY_HEIGHT);
      return;
    }
    opened.current = true;
    trayHeight.value = contentHeight;
    offset.value = contentHeight + SHEET_INSET;
    offset.value = withTiming(0, OPEN);
    shade.value = withTiming(1, OPEN);
  }, [cardHeight, trayHeight, offset, shade]);

  const leave = useCallback((over: typeof CLOSE) => {
    shade.value = withTiming(0, over);
    offset.value = withTiming(cardHeight.value + SHEET_INSET + 24, over, (done) => {
      if (done) scheduleOnRN(onClosed);
    });
  }, [cardHeight, offset, shade, onClosed]);
  const close = useCallback(() => leave(CLOSE), [leave]);
  const handOff = useCallback(() => leave(HAND_OFF), [leave]);

  // A swipe, a tap behind or VoiceOver's escape: a guarded step gets asked
  // instead, and the sheet settles back where it was.
  const dismiss = useCallback(() => {
    const blocked = guard.current;
    if (!blocked) {
      close();
      return;
    }
    offset.value = withTiming(0, SETTLE);
    shade.value = withTiming(1, SETTLE);
    blocked();
  }, [close, offset, shade]);

  const drag = useMemo(() => Gesture.Pan().activeOffsetY([-10, 10]).onStart(() => {
    anchor.value = 0;
    // A swipe that starts down a list only scrolls it, even once it reaches
    // the top; the sheet waits for the next one (as iOS and Vaul do).
    fromTop.value = scrollY.value <= 0.5;
  }).onUpdate((event) => {
    if (!fromTop.value) return;
    // Scrolled back down within this drag: the sheet follows again from the top.
    if (scrollY.value > 0.5) {
      anchor.value = event.translationY;
      return;
    }
    const travel = event.translationY - anchor.value;
    // Down follows the finger; up stretches like a rubber band (or the list scrolls).
    offset.value = travel > 0 ? travel : lists.value > 0 ? 0 : -rubberBand(-travel, cardHeight.value);
    shade.value = 1 - Math.min(Math.max(offset.value, 0) / cardHeight.value, 1);
  }).onEnd((event) => {
    if (offset.value > CLOSE_SHARE * cardHeight.value || (offset.value > 0 && event.velocityY > CLOSE_SPEED)) {
      scheduleOnRN(dismiss);
    } else {
      offset.value = withTiming(0, SETTLE);
      shade.value = withTiming(1, SETTLE);
    }
  }), [anchor, fromTop, scrollY, lists, offset, shade, cardHeight, dismiss]);

  // A step with a field (Report's note) rises with the keyboard, standing
  // the same 8 above it as above the screen's edge.
  const keyboard = useAnimatedKeyboard();
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value - keyboard.height.value }] }));
  const scrim = useAnimatedStyle(() => ({ opacity: shade.value }));
  const traySize = useAnimatedStyle(() => ({ height: trayHeight.value }));
  const value = useMemo(() => ({ close, handOff, guard, dismiss, drag, scrollY, lists, offset, measure, opened, maxHeight, showGrabber }),
    [close, handOff, dismiss, drag, scrollY, lists, offset, measure, maxHeight]);

  return <SheetContext.Provider value={value}>
    <View style={styles.fill}>
      <Animated.View style={[styles.scrim, !dim && styles.clear, scrim]}>
        <Pressable style={styles.fill} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Close" />
      </Animated.View>
      <GestureDetector gesture={drag}>
        {/* The steps stand on the bottom edge of a stage as tall as a step
            can be; it rises, drags and closes as one, and taps around the
            card reach the page behind. */}
        <Animated.View pointerEvents="box-none" style={[styles.stage, { height: maxHeight }, lift]}
          accessibilityViewIsModal onAccessibilityEscape={dismiss}>
          <Animated.View style={[styles.card, traySize]}>
            {children}
            {grabber ? <Grabber onClose={dismiss} /> : null}
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  </SheetContext.Provider>;
}

export interface SheetModalProps extends SheetProps {
  open: boolean;
  /** Once its modal has really left the screen. iOS shows one modal at a
   * time, so a modal opened after this sheet (the in-app browser after
   * Apply's sheet) waits for this. */
  onGone?: () => void;
}

/** A Sheet over everything on screen, the tab bar included. The page you
 * were on stays in view behind it. */
export function SheetModal({ open, onClosed, onGone, dim, children }: SheetModalProps) {
  const { attempt, onShow } = useShownOrAskedAgain(open);
  if (onGone) {
    // Kept mounted while closing, so iOS can say when its modal is gone.
    return <Modal key={attempt} transparent visible={open} animationType="none" statusBarTranslucent onRequestClose={onClosed}
      onShow={onShow} onDismiss={onGone}>
      {open ? <GestureHandlerRootView style={styles.fill}>
        <Sheet onClosed={onClosed} dim={dim}>{children}</Sheet>
      </GestureHandlerRootView> : null}
    </Modal>;
  }
  if (!open) return null;
  return <Modal key={attempt} transparent visible animationType="none" statusBarTranslucent onRequestClose={onClosed} onShow={onShow}>
    <GestureHandlerRootView style={styles.fill}>
      <Sheet onClosed={onClosed} dim={dim}>{children}</Sheet>
    </GestureHandlerRootView>
  </Modal>;
}

/** How long iOS gets to show a modal before it's asked again, and how often. */
const SHOW_WAIT_MS = 600;
const SHOW_TRIES = 3;

/**
 * iOS shows one modal at a time and quietly drops one asked for while
 * another is still leaving, a system one as much as ours: the Files picker
 * after you pick a PDF, Safari after you close it. A sheet opened then never
 * appeared, so importing a resume seemed to do nothing (2026-10-22). Until
 * iOS says it has shown the modal, it's asked again, a few times at most.
 */
function useShownOrAskedAgain(open: boolean) {
  const [attempt, setAttempt] = useState(0);
  const shown = useRef(false);
  const tries = useRef(0);
  useEffect(() => {
    if (!open) {
      shown.current = false;
      tries.current = 0;
      return;
    }
    if (shown.current || tries.current >= SHOW_TRIES) return;
    const timer = setTimeout(() => {
      if (shown.current) return;
      tries.current += 1;
      setAttempt((current) => current + 1);
    }, SHOW_WAIT_MS);
    return () => clearTimeout(timer);
  }, [open, attempt]);
  return { attempt, onShow: () => { shown.current = true; } };
}

export interface SheetStepProps {
  /** Changes when the step does, so the old step leaves and the new arrives. */
  id: string;
  /** A sheet with its own header and close button has no grab bar (owner,
   * 2026-10-15, audit Q7): "Did you apply?", Apply at, the queue. */
  grabber?: boolean;
  children: ReactNode;
}

/** A step arrives from a little smaller, fading up... */
function trayStepIn() {
  return () => {
    "worklet";
    return {
      initialValues: { opacity: 0, transform: [{ scale: TRAY_STEP_SCALE }] },
      animations: { opacity: withTiming(1, TRAY_STEP), transform: [{ scale: withTiming(1, TRAY_STEP) }] },
    };
  };
}

/** ...while the one it replaces goes the same way, in the same moment. */
function trayStepOut() {
  return () => {
    "worklet";
    return {
      initialValues: { opacity: 1, transform: [{ scale: 1 }] },
      animations: { opacity: withTiming(0, TRAY_STEP), transform: [{ scale: withTiming(TRAY_STEP_SCALE, TRAY_STEP) }] },
    };
  };
}

/** One step of a sheet: what it holds, at the height of what it holds. */
export function SheetStep({ id, grabber = true, children }: SheetStepProps) {
  return <TrayStep key={id} grabber={grabber}>{children}</TrayStep>;
}

function TrayStep({ grabber, children }: { grabber: boolean; children: ReactNode }) {
  const { measure, opened, maxHeight, showGrabber } = useSheetContext();
  // The step the sheet opens with rises with it; only later steps fade in.
  const [initial] = useState(() => !opened.current);
  useLayoutEffect(() => showGrabber(grabber), [grabber, showGrabber]);
  const top = SHEET_TOP[useKitTrial("sheetTop")];
  return <Animated.View entering={initial ? undefined : trayStepIn()} exiting={trayStepOut()}
    onLayout={(event) => measure(event.nativeEvent.layout.height)}
    style={[styles.step, styles.fromTop, { maxHeight, paddingTop: top }]}>
    {children}
  </Animated.View>;
}

/** Drag it down to close; VoiceOver can close it from here. */
function Grabber({ onClose }: { onClose: () => void }) {
  return <View style={styles.grabber} accessible accessibilityRole="button" accessibilityLabel="Close" onAccessibilityTap={onClose} />;
}

/**
 * A list inside a step that scrolls when the step is taller than the
 * screen allows. Dragging down from its top moves the sheet instead, so
 * it closes the way a short sheet does.
 */
export function SheetScroll({ children, ...props }: Pick<ScrollViewProps, "children" | "contentContainerStyle" | "style">) {
  const { drag, scrollY, lists, offset } = useSheetContext();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const native = useMemo(() => Gesture.Native().simultaneousWithExternalGesture(drag), [drag]);
  useEffect(() => {
    lists.value += 1;
    return () => {
      lists.value -= 1;
      scrollY.value = 0;
    };
  }, [lists, scrollY]);
  const onScroll = useAnimatedScrollHandler((event) => {
    // While the sheet is pulled down the list holds still at its top.
    if (offset.value > 0) {
      scrollTo(ref, 0, 0, false);
      scrollY.value = 0;
    } else {
      scrollY.value = event.contentOffset.y;
    }
  });
  return <GestureDetector gesture={native}>
    <Animated.ScrollView ref={ref} {...props} onScroll={onScroll} scrollEventThrottle={16} bounces={false} showsVerticalScrollIndicator={false}>
      {children}
    </Animated.ScrollView>
  </GestureDetector>;
}

export interface SheetHeaderProps {
  title: string;
}

/** The step's title. The grab bar above it closes the sheet. Its size is
 * being judged (ui/kit-trial.ts): 28 today. */
export function SheetHeader({ title }: SheetHeaderProps) {
  const size = useKitTrial("sheetTitle");
  if (size === "bar") return <Text weight="medium" align="center" accessibilityRole="header">{title}</Text>;
  return <Text role={size === "title2" ? "title2" : size === "section" ? "section" : "title1"} accessibilityRole="header">{title}</Text>;
}

/** Back from a step inside the sheet: a round button at the bottom, to the
 * left of the step's Done (owner, 2026-10-13). Its chevron is 2pt, as the lit
 * tab's icon is, so it holds its own beside a Medium label (owner,
 * 2026-10-15). */
export function SheetBack({ onPress }: { onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Back"
    style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
    <Icon name="back" size={20} tone="ink" stroke={2} />
  </Pressable>;
}

const styles = StyleSheet.create((theme) => ({
  fill: { flex: 1 },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.ui.color.scrim },
  clear: { backgroundColor: "transparent" },
  stage: { position: "absolute", left: SHEET_INSET, right: SHEET_INSET, bottom: SHEET_INSET },
  card: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: SHEET_RADIUS,
    borderBottomLeftRadius: SHEET_BOTTOM_RADIUS,
    borderBottomRightRadius: SHEET_BOTTOM_RADIUS,
    borderCurve: "continuous",
    overflow: "hidden",
    // The page's Mist in light, so groups in it sit white on gray as cards
    // do on a page (owner, 2026-10-15, Paper "Sheets · three ways" A).
    backgroundColor: theme.ui.color.sheet,
    boxShadow: theme.ui.shadow.pill,
  },
  step: {
    position: "absolute",
    left: 0,
    right: 0,
    gap: theme.ui.space["5"],
    paddingHorizontal: SHEET_PADDING,
    paddingBottom: SHEET_PADDING,
  },
  fromTop: { top: 0 },
  grabber: {
    position: "absolute",
    top: 8,
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.ui.color["ink-4"],
  },
  back: {
    width: theme.ui.size.button,
    height: theme.ui.size.button,
    borderRadius: theme.ui.radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.ui.color.fill,
  },
  pressed: { opacity: 0.6 },
}));
