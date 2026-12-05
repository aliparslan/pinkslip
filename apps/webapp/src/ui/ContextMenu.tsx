import { ContextMenu as BaseContextMenu } from "@base-ui/react/context-menu";
import type { ReactElement, ReactNode } from "react";
import styles from "./Menu.module.css";

export interface ContextMenuProps {
  /** What a right-click (or a long press) opens it on: a table row, a card.
   * Its own element is kept. */
  trigger: ReactElement;
  /** The open menu's name for screen readers. */
  label?: string;
  /** `MenuItem`, `MenuChoice`, `MenuSubmenu` and `MenuSeparator`, as in `Menu`. */
  children: ReactNode;
}

/** The menu a right-click opens where the pointer is, in `Menu`'s look and
 * with its parts (owner, 2026-12-05: Tracker as an editor). */
export function ContextMenu({ trigger, label, children }: ContextMenuProps) {
  return <BaseContextMenu.Root>
    <BaseContextMenu.Trigger render={trigger} />
    <BaseContextMenu.Portal>
      <BaseContextMenu.Positioner className={styles.positioner} collisionPadding={12}>
        <BaseContextMenu.Popup className={styles.popup} aria-label={label}>{children}</BaseContextMenu.Popup>
      </BaseContextMenu.Positioner>
    </BaseContextMenu.Portal>
  </BaseContextMenu.Root>;
}
