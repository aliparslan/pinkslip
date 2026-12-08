// intentional: the vertical dots are listed only so they draw bold like the shared "more" dots.
import { DotsThree, DotsThreeVertical, type Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from "react";
import styles from "./IconButton.module.css";

/** `filled` is the app's: a 44 circle on the gray fill. `quiet` is a toolbar's: a thin icon in a rounded square with no fill until hovered or open (owner, 2026-11-29: no circles, after Matter). `soft` is the quiet button on the gray fill, for one that sits in a row of filled buttons. */
export type IconButtonLook = "filled" | "quiet" | "soft";

export interface IconButtonProps extends Pick<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "disabled" | "aria-pressed"> {
  icon: PhosphorIcon;
  /** Required: the button has no words. */
  label: string;
  look?: IconButtonLook;
  /** `small` is 26 square, for a tight row such as a field's remove button. Quiet and soft only. */
  size?: "default" | "small";
  /** Draws the icon filled: the state it stands for is on (a saved job). */
  on?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

const glyphSize = (look: IconButtonLook) => (look === "filled" ? 20 : 16);
/** Glyphs made of dots, not strokes. At the regular weight a dot is thinner
 * than its neighbours' strokes look, so these are always drawn bold. */
const DOTS: ReadonlySet<PhosphorIcon> = new Set([DotsThree, DotsThreeVertical]);
const glyphWeight = (glyph: PhosphorIcon, look: IconButtonLook, on: boolean) =>
  (on ? "fill" : look === "filled" || DOTS.has(glyph) ? "bold" : "regular");

/** `IconButton` from the app's kit (apps/native/src/ui/IconButton.tsx): a
 * round button with one icon. Menus pass their own props through it. */
export function IconButton({ icon: Glyph, label, look = "filled", size = "default", on = false, ref, ...rest }: IconButtonProps) {
  return <button ref={ref} type="button" className={styles.root} data-look={look} data-size={size} aria-label={label} {...rest}>
    <Glyph size={glyphSize(look)} weight={glyphWeight(Glyph, look, on)} aria-hidden />
  </button>;
}

export interface IconLinkProps extends Pick<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "onClick"> {
  icon: PhosphorIcon;
  label: string;
  look?: IconButtonLook;
  ref?: Ref<HTMLAnchorElement>;
}

/** The icon button's look on a link, for a way back that is a page (the
 * screen bar's Back): it opens in a new tab and reads as a link. Its icon is
 * full ink, as primary navigation is. */
export function IconLink({ icon: Glyph, label, look = "quiet", ref, ...rest }: IconLinkProps) {
  return <a ref={ref} className={styles.root} data-look={look} data-link aria-label={label} {...rest}>
    <Glyph size={glyphSize(look)} weight={glyphWeight(Glyph, look, false)} aria-hidden />
  </a>;
}
