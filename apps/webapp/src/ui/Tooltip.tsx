import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";
import styles from "./Tooltip.module.css";

/** Matter draws these two as plain text; every other key gets a cap. */
const PLAIN_KEYS: ReadonlySet<string> = new Set(["/", "Esc"]);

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
          {shortcut && <kbd className={styles.key} data-plain={PLAIN_KEYS.has(shortcut) || undefined}>{shortcut}</kbd>}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  </BaseTooltip.Root>;
}

/** Mount once at the root so neighbouring tooltips open at once after the
 * first: moving to the next within 600ms skips the delay, as Matter's rail
 * and toolbars do (`.tip.instant`). */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return <BaseTooltip.Provider delay={500} closeDelay={0} timeout={600}>{children}</BaseTooltip.Provider>;
}
