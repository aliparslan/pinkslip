import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import type { ReactElement } from "react";
import styles from "./Tooltip.module.css";

export interface TooltipProps {
  /** Should match the trigger's accessible name: tooltips are visual only. */
  content: string;
  /** The key that does the same ("J"), shown after the name. */
  shortcut?: string;
  side?: "top" | "bottom" | "left" | "right";
  /** A part that passes props and ref through (IconButton). */
  children: ReactElement;
}

/**
 * A name for an icon-only button, on hover and focus, after Matter's
 * (owner, 2026-11-29): a small ink label with the button's key beside it.
 * Base UI turns tooltips off for touch, so nothing essential lives only
 * here. Shares the root's TooltipProvider, so neighbours open at once.
 */
export function Tooltip({ content, shortcut, side = "bottom", children }: TooltipProps) {
  return <BaseTooltip.Root>
    <BaseTooltip.Trigger render={children} />
    <BaseTooltip.Portal>
      <BaseTooltip.Positioner className={styles.positioner} side={side} sideOffset={6} collisionPadding={12}>
        <BaseTooltip.Popup className={styles.popup}>
          {content}
          {shortcut && <kbd className={styles.key}>{shortcut}</kbd>}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  </BaseTooltip.Root>;
}
