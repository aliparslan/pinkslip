import type { UiTypeRole } from "@pinkslip/tokens/types";
import { createContext, useContext, type ReactNode } from "react";
import { Text as RNText, type TextProps as RNTextProps } from "react-native";
import { ui } from "@pinkslip/tokens/native";
import { StyleSheet } from "react-native-unistyles";
import { face } from "./fonts";

export type TextRole = UiTypeRole;

/** An apostrophe between letters, as Apple sets it: "don’t", not "don't".
 * Only the words on screen change; what a field holds, or what's sent, keeps
 * whatever was typed. */
export function typeset(text: string): string {
  return text.replace(/([A-Za-z\u00C0-\u024F])'(?=[A-Za-z\u00C0-\u024F])/g, "$1\u2019");
}

const setChildren = (node: ReactNode): ReactNode =>
  typeof node === "string" ? typeset(node) : Array.isArray(node) ? node.map(setChildren) : node;

const NO_BREAK_SPACE = "\u00A0";
/** The fewest words a text needs before its last two are tied: a label or a
 * row's title has no last line to tidy. */
const RUNNING_TEXT = 6;
/** Two long words tied together would leave a hole on the line before. */
const LONGEST_PAIR = 22;

/** Ties a paragraph's last two words together, so its last line is never one
 * word (owner, 2026-12-08). The system's own line breaking
 * (`lineBreakStrategyIOS`) is meant to do this and doesn't always. */
export function bindLastWords(text: string): string {
  const body = text.trimEnd();
  const last = body.lastIndexOf(" ");
  if (last < 0 || body.split(" ").length < RUNNING_TEXT) return text;
  const before = body.lastIndexOf(" ", last - 1);
  if (body.length - before - 1 > LONGEST_PAIR) return text;
  return `${body.slice(0, last)}${NO_BREAK_SPACE}${body.slice(last + 1)}${text.slice(body.length)}`;
}

/** The last words are in the last string a text holds, after any run-in. */
function bindEnd(node: ReactNode): ReactNode {
  if (typeof node === "string") return bindLastWords(node);
  if (!Array.isArray(node)) return node;
  const at = node.findLastIndex((child) => typeof child === "string" && child.trim().length > 0);
  return at < 0 ? node : node.map((child, index) => (index === at ? bindLastWords(child as string) : child));
}

/** The role of the text a run sits in. A run without a role of its own takes
 * it, so a Medium lead in a paragraph keeps the paragraph's size and line
 * height instead of falling back to body's. */
const ParentRole = createContext<TextRole | null>(null);

/** A typeface for the text inside, in place of the app's: Kit's list of
 * typefaces draws each one's row in itself. */
const FaceScope = createContext<{ regular: string; medium: string } | null>(null);
export function TypefaceScope({ regular, medium, children }: { regular: string; medium: string; children: ReactNode }) {
  return <FaceScope.Provider value={{ regular, medium }}>{children}</FaceScope.Provider>;
}

/** `ink-4` is missing on purpose: it's for strokes and disabled marks, never text. */
export type TextTone = "ink" | "ink-2" | "ink-3" | "accent" | "accent-ink" | "good" | "bad" | "bg";
export type TextWeight = "regular" | "medium";

export interface TextProps extends Pick<RNTextProps, "accessibilityRole" | "accessibilityLabel" | "selectable" | "onPress" | "testID"> {
  role?: TextRole;
  tone?: TextTone;
  /** Text roles only; display roles are always the display face's semibold. */
  weight?: TextWeight;
  lines?: number;
  align?: "left" | "center" | "right";
  /** Shrinks in a row instead of pushing its neighbours (a title beside an age). */
  flex?: boolean;
  children: ReactNode;
}

/** Text on Apple's text styles in the app's faces (Untitled Sans, ui/fonts.ts),
 * the system font for tab labels. It scales with Dynamic Type, breaks lines
 * as UIKit's labels do (no word left alone on the last line), and curls
 * apostrophes. */
export function Text({ role: own, tone = "ink", weight = "regular", lines, align, flex, children, ...rest }: TextProps) {
  const parent = useContext(ParentRole);
  const role = own ?? parent ?? "body";
  // From the tokens, not the theme: sizes are the same in every theme, and
  // reading the theme re-rendered every text in the app on a change.
  const type = ui.type[role];
  const display = type.face === "display";
  const scoped = useContext(FaceScope);
  // Each role's face (ui/fonts.ts); tab labels are always the system font.
  const { fontFamily: family, fontWeight } = type.face === "system"
    ? { fontFamily: undefined, fontWeight: weight === "medium" ? "500" as const : "400" as const }
    : scoped ? { fontFamily: display || weight === "medium" ? scoped.medium : scoped.regular, fontWeight: undefined }
    : display ? face.display : weight === "medium" ? face.textMedium : face.text;
  const set = setChildren(lines === 1 ? children : bindEnd(children));
  return <RNText {...rest} numberOfLines={lines} maxFontSizeMultiplier={display ? 1.5 : 2} lineBreakStrategyIOS="standard"
    style={[styles.root(tone), {
      fontFamily: family, fontWeight, fontSize: type.size, lineHeight: type.line, letterSpacing: type.tracking,
    }, align && { textAlign: align }, flex && styles.flex]}>
    {typeof children === "string" ? set : <ParentRole.Provider value={role}>{set}</ParentRole.Provider>}
  </RNText>;
}

const styles = StyleSheet.create((theme) => ({
  root: (tone: TextTone) => ({ color: theme.ui.color[tone] }),
  flex: { flex: 1, minWidth: 0 },
}));
