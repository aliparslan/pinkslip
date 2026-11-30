import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Check } from "@phosphor-icons/react";
import type { ComponentType, ReactElement, ReactNode } from "react";
import styles from "./Menu.module.css";

export interface MenuProps {
  /** What opens it: a chip, an icon button, a heading. Its own element is kept. */
  trigger: ReactElement;
  align?: "start" | "center" | "end";
  /** The open menu's name for screen readers. */
  label?: string;
  children: ReactNode;
}

/**
 * The app's menus are iOS's own: a rounded sheet of rows grown out of what
 * opened it. This is that look for the web: the sheet colour, a 12 corner, a
 * lift, rows at the list-row height in Body, a check before what's chosen.
 */
export function Menu({ trigger, align = "start", label, children }: MenuProps) {
  return <BaseMenu.Root>
    <BaseMenu.Trigger render={trigger} />
    <BaseMenu.Portal>
      <BaseMenu.Positioner className={styles.positioner} side="bottom" align={align} sideOffset={6} collisionPadding={12} positionMethod="fixed">
        <BaseMenu.Popup className={styles.popup} aria-label={label}>{children}</BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  </BaseMenu.Root>;
}

/** A Phosphor icon, or Pinkslip's own drawn mark (BotMark) wrapped to fit. */
export type MenuGlyph = ComponentType<{ size?: number; "aria-hidden"?: boolean }>;

export interface MenuItemProps {
  icon?: MenuGlyph;
  tone?: "default" | "danger";
  disabled?: boolean;
  onSelect: () => void;
  children: ReactNode;
}

/** An action. Its icon sits at the row's end, as iOS draws it. */
export function MenuItem({ icon: Glyph, tone = "default", disabled, onSelect, children }: MenuItemProps) {
  return <BaseMenu.Item className={styles.item} data-tone={tone} disabled={disabled} onClick={onSelect}>
    <span className={styles.label}>{children}</span>
    {Glyph && <Glyph size={18} aria-hidden />}
  </BaseMenu.Item>;
}

export interface MenuChoiceProps {
  on: boolean;
  onSelect: () => void;
  /** Stays open after a pick, for choosing several (Location, Role). */
  keepOpen?: boolean;
  children: ReactNode;
}

/** A choice, ticked when it's on, as in the app's chip menus. */
export function MenuChoice({ on, onSelect, keepOpen, children }: MenuChoiceProps) {
  return <BaseMenu.CheckboxItem className={styles.item} data-choice="" checked={on} onCheckedChange={() => onSelect()} closeOnClick={!keepOpen}>
    <span className={styles.tick} aria-hidden>{on && <Check size={16} weight="bold" />}</span>
    <span className={styles.label}>{children}</span>
  </BaseMenu.CheckboxItem>;
}

export function MenuSeparator() {
  return <BaseMenu.Separator className={styles.separator} />;
}
