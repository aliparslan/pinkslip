import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ButtonHTMLAttributes, Ref } from "react";
import styles from "./IconButton.module.css";

export interface IconButtonProps extends Pick<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "disabled" | "aria-pressed"> {
  icon: PhosphorIcon;
  /** Required: the button has no words. */
  label: string;
  /** `filled` is the app's: a 44 circle on the gray fill. `quiet` has no fill until hovered, for a row's menu. */
  look?: "filled" | "quiet";
  ref?: Ref<HTMLButtonElement>;
}

/** `IconButton` from the app's kit (apps/native/src/ui/IconButton.tsx): a
 * round button with one icon. Menus pass their own props through it. */
export function IconButton({ icon: Glyph, label, look = "filled", ref, ...rest }: IconButtonProps) {
  return <button ref={ref} type="button" className={styles.root} data-look={look} aria-label={label} {...rest}>
    <Glyph size={20} weight="bold" aria-hidden />
  </button>;
}
