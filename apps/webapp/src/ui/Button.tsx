import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import styles from "./Button.module.css";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "plain" | "text" | "danger";
export type ButtonSize = "large" | "small" | "compact";

export interface ButtonProps extends Pick<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "disabled" | "aria-label" | "aria-pressed" | "aria-describedby" | "title"> {
  /** One pink button per screen: `primary` is the thing to do. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: PhosphorIcon;
  /** The icon after the words, for ↗ (the button leaves Pinkslip). */
  iconAfter?: boolean;
  /** A filled icon, as a saved bookmark is. */
  iconFilled?: boolean;
  fullWidth?: boolean;
  /** The action is running: the icon becomes a spinner and the button stops
   * taking presses, but keeps focus so a submit doesn't drop it. */
  pending?: boolean;
  type?: "button" | "submit";
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

/**
 * `Button` from the app's kit (apps/native/src/ui/Button.tsx): a capsule.
 * `primary` is the pink with white words, the one action a view exists for;
 * `secondary` the gray fill for everything else; `plain` the quiet way out in
 * ink-2; `text` a tappable word in ink, inside a line of text. A disabled
 * button turns gray, never faded pink. `danger` is red words on the gray, for
 * an action that can't be taken back. Large is Apple's 50; small is a
 * toolbar's, Matter's 30 (docs/web-matter-audit-2026-11-30.md); compact is
 * 26, to sit in a row of 30-high controls.
 */
export function Button({ variant = "secondary", size = "large", icon: Glyph, iconAfter, iconFilled, fullWidth, pending, type = "button", ref, onClick, children, ...rest }: ButtonProps) {
  const glyphSize = size === "large" ? 20 : size === "compact" ? 14 : 16;
  const glyph = pending ? <Spinner size={glyphSize} />
    : Glyph ? <Glyph size={glyphSize} weight={iconFilled ? "fill" : "regular"} aria-hidden /> : null;
  return <button ref={ref} type={type} className={styles.root} data-variant={variant} data-size={size} data-full={fullWidth || undefined}
    data-pending={pending || undefined} aria-busy={pending || undefined} aria-disabled={pending || undefined}
    onClick={pending ? (event) => event.preventDefault() : onClick} {...rest}>
    {(!iconAfter || pending) && glyph}
    <span className={styles.label}>{children}</span>
    {iconAfter && !pending && glyph}
  </button>;
}
