import { Menu as BaseMenu } from "@base-ui/react/menu";
import { CaretRight, Check } from "@phosphor-icons/react";
import type { ComponentType, ReactElement, ReactNode } from "react";
import { Tooltip } from "./Tooltip";
import styles from "./Menu.module.css";

export interface MenuProps {
  /** What opens it: a chip, an icon button, a heading. Its own element is kept. */
  trigger: ReactElement;
  align?: "start" | "center" | "end";
  /** The open menu's name for screen readers. */
  label?: string;
  /** A tooltip on the trigger, for an icon-only one. */
  tip?: { content: string; shortcut?: string };
  /** At least as wide as the trigger, for one that looks like a field (`MenuField`). */
  fitTrigger?: boolean;
  children: ReactNode;
}

/**
 * A menu grown out of what opened it, on the app's sheet colour with its
 * lift. The app's are iOS's own, big rows with the icon at the end; on a
 * computer it takes Matter's desktop menu instead (owner, 2026-11-29):
 * compact 32 rows at 13.5 (docs/web-matter-audit-2026-11-30.md), each with its icon first and any key at the end,
 * in groups split by a hairline, the pointed-at row on a rounded fill.
 */
export function Menu({ trigger, align = "start", label, tip, fitTrigger, children }: MenuProps) {
  const opener = <BaseMenu.Trigger render={trigger} />;
  return <BaseMenu.Root>
    {tip ? <Tooltip content={tip.content} shortcut={tip.shortcut}>{opener}</Tooltip> : opener}
    <BaseMenu.Portal>
      <BaseMenu.Positioner className={styles.positioner} side="bottom" align={align} sideOffset={6} collisionPadding={12} positionMethod="fixed">
        <BaseMenu.Popup className={styles.popup} data-fit={fitTrigger || undefined} aria-label={label}>{children}</BaseMenu.Popup>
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
  /** The key that does the same from the page ("H"), shown at the end. */
  shortcut?: string;
  onSelect: () => void;
  children: ReactNode;
}

/** An action: its icon, its words, and its key if it has one. */
export function MenuItem({ icon: Glyph, tone = "default", disabled, shortcut, onSelect, children }: MenuItemProps) {
  return <BaseMenu.Item className={styles.item} data-tone={tone} disabled={disabled} onClick={onSelect}>
    {Glyph && <span className={styles.icon}><Glyph size={16} aria-hidden /></span>}
    <span className={styles.label}>{children}</span>
    {shortcut && <kbd className={styles.shortcut}>{shortcut}</kbd>}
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

export interface MenuSubmenuProps {
  icon?: MenuGlyph;
  /** The row's words: "Move to". */
  label: string;
  children: ReactNode;
}

/** A row that opens a second menu beside it ("Move to ▸"), in a `Menu` or a
 * `ContextMenu`. */
export function MenuSubmenu({ icon: Glyph, label, children }: MenuSubmenuProps) {
  return <BaseMenu.SubmenuRoot>
    <BaseMenu.SubmenuTrigger className={styles.item}>
      {Glyph && <span className={styles.icon}><Glyph size={16} aria-hidden /></span>}
      <span className={styles.label}>{label}</span>
      <CaretRight size={12} className={styles.shortcut} aria-hidden />
    </BaseMenu.SubmenuTrigger>
    <BaseMenu.Portal>
      <BaseMenu.Positioner className={styles.positioner} side="right" align="start" sideOffset={4} collisionPadding={12}>
        <BaseMenu.Popup className={styles.popup} aria-label={label}>{children}</BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  </BaseMenu.SubmenuRoot>;
}
