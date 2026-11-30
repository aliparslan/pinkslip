import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "plain" | "text";
export type ButtonSize = "large" | "small";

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
  type?: "button" | "submit";
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

/**
 * `Button` from the app's kit (apps/native/src/ui/Button.tsx): a capsule.
 * `primary` is the pink with white words, the one action a view exists for;
 * `secondary` the gray fill for everything else; `plain` the quiet way out in
 * ink-2; `text` a tappable word in ink, inside a line of text. A disabled
 * button turns gray, never faded pink. Large is Apple's 50;
 * small is a toolbar's, Matter's 30 (docs/web-matter-audit-2026-11-30.md).
 */
export function Button({ variant = "secondary", size = "large", icon: Glyph, iconAfter, iconFilled, fullWidth, type = "button", ref, children, ...rest }: ButtonProps) {
  const glyph = Glyph ? <Glyph size={size === "large" ? 20 : 16} weight={iconFilled ? "fill" : "regular"} aria-hidden /> : null;
  return <button ref={ref} type={type} className={styles.root} data-variant={variant} data-size={size} data-full={fullWidth || undefined} {...rest}>
    {!iconAfter && glyph}
    <span className={styles.label}>{children}</span>
    {iconAfter && glyph}
  </button>;
}
