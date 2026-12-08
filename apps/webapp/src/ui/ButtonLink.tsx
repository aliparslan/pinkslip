import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ReactElement, ReactNode } from "react";
import { buttonGlyph, type ButtonSize, type ButtonVariant } from "./Button";
import buttonStyles from "./Button.module.css";
import styles from "./ButtonLink.module.css";

/** What the link's own element gets, so a screen picks the router's `Link` or a plain anchor. */
export interface ButtonLinkElementProps {
  className: string;
  "data-variant": ButtonVariant;
  "data-size": ButtonSize;
  children: ReactNode;
}

export interface ButtonLinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: PhosphorIcon;
  iconAfter?: boolean;
  children: ReactNode;
  render: (props: ButtonLinkElementProps) => ReactElement;
}

/** `Button`'s look on a link: where it goes is a page, not an action, so it
 * has to be an anchor (opens in a new tab, can be copied, is read as a link). */
export function ButtonLink({ variant = "secondary", size = "large", icon: Glyph, iconAfter, children, render }: ButtonLinkProps) {
  const glyph = Glyph ? <Glyph size={buttonGlyph[size]} weight="bold" aria-hidden /> : null;
  return render({
    className: `${buttonStyles.root} ${styles.root}`,
    "data-variant": variant,
    "data-size": size,
    children: <>
      {!iconAfter && glyph}
      <span className={buttonStyles.label}>{children}</span>
      {iconAfter && glyph}
    </>,
  });
}
