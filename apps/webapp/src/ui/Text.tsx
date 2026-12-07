import type { ReactNode } from "react";
import styles from "./Text.module.css";

/** The app kit's text roles (`uiType`), without the tab label's, and three
 * from the desktop scale (`uiDesk` type): `desk` 14 for a form's words,
 * `deskMenu` 13.5 for a field's label, `deskMeta` 13 for a line under one. */
export type TextRole = "largeTitle" | "title1" | "title2" | "section" | "body" | "longText" | "subhead" | "footnote" | "desk" | "deskMenu" | "deskMeta";
/** `ink-4` is missing on purpose: it's for strokes and disabled marks, never text. */
export type TextTone = "ink" | "ink-2" | "ink-3" | "accent" | "accent-ink" | "good" | "bad" | "bg";

/** An apostrophe between letters, as the app sets it: "don’t", not "don't". */
export function typeset(text: string): string {
  return text.replace(/([A-Za-z\u00C0-\u024F])'(?=[A-Za-z\u00C0-\u024F])/g, "$1\u2019");
}

const setChildren = (node: ReactNode): ReactNode =>
  typeof node === "string" ? typeset(node) : Array.isArray(node) ? node.map(setChildren) : node;

export interface TextProps {
  role?: TextRole;
  tone?: TextTone;
  /** Text roles only; display roles are always the display face's semibold. */
  weight?: "regular" | "medium";
  /** Cut to this many lines with an ellipsis. */
  lines?: 1 | 2;
  as?: "span" | "p" | "div" | "h1" | "h2" | "h3";
  id?: string;
  children: ReactNode;
}

/** `Text` from the app's kit (apps/native/src/ui/Text.tsx) for the web: the
 * same roles, tones and weights, read from the `--ui-*` tokens. Sizes are in
 * rem, so they follow the browser's text size as the app follows the
 * iPhone's. */
export function Text({ role = "body", tone = "ink", weight = "regular", lines, as: Element = "span", id, children }: TextProps) {
  return <Element id={id} className={styles.root} data-role={role} data-tone={tone} data-weight={weight} data-lines={lines}>
    {setChildren(children)}
  </Element>;
}
