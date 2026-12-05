import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ButtonHTMLAttributes, Ref } from "react";
import styles from "./IconButton.module.css";

export interface IconButtonProps extends Pick<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "disabled" | "aria-pressed"> {
  icon: PhosphorIcon;
  /** Required: the button has no words. */
  label: string;
  /** `filled` is the app's: a 44 circle on the gray fill. `quiet` is a toolbar's: a thin icon in a rounded square with no fill until hovered or open (owner, 2026-11-29: no circles, after Matter). */
  look?: "filled" | "quiet";
  /** Draws the icon filled: the state it stands for is on (a saved job). */
  on?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** `IconButton` from the app's kit (apps/native/src/ui/IconButton.tsx): a
 * round button with one icon. Menus pass their own props through it. */
export function IconButton({ icon: Glyph, label, look = "filled", on = false, ref, ...rest }: IconButtonProps) {
  return <button ref={ref} type="button" className={styles.root} data-look={look} aria-label={label} {...rest}>
    <Glyph size={look === "quiet" ? 16 : 20} weight={on ? "fill" : look === "quiet" ? "regular" : "bold"} aria-hidden />
  </button>;
}
