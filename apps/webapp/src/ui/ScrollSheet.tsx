import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import styles from "./ScrollSheet.module.css";

/**
 * A phone bottom sheet moved by scrolling rather than by script, so Safari
 * runs it at 120Hz on ProMotion iPhones (owner, 2026-12-04, after Rida
 * F'kih's "Bypassing iOS Safari's 60 FPS Limit"): Safari caps touch events
 * and requestAnimationFrame at 60Hz, but not scrolling or CSS animations.
 *
 * The viewport is a full-screen scroller with two snap points: an empty
 * screen-tall spacer (closed) and the sheet (open). Opening scrolls to the
 * sheet; dragging it down is scrolling back up, with the system's own
 * momentum and snap; landing on the spacer closes it. The scrim dims with
 * the scroll through a scroll-linked animation. Base UI's Dialog keeps the
 * focus trap, Escape and the labels.
 *
 * On for every phone-sized window (owner, 2026-12-04: "switch on the
 * 120hz"). A phone can go back to the old drawer with `?kit=drawer-sheets`,
 * and return with `?kit=scroll-sheets`; the choice is kept in that browser.
 */
const OFF = "pinkslip.kit.drawer-sheets";
const PHONE = "(max-width: 40rem)";

function readFlag(): boolean {
  try {
    const param = new URLSearchParams(window.location.search).get("kit");
    if (param === "drawer-sheets") localStorage.setItem(OFF, "on");
    if (param === "scroll-sheets") localStorage.removeItem(OFF);
    return localStorage.getItem(OFF) !== "on";
  } catch {
    return true;
  }
}

/** Whether this window uses scroll sheets: phone-sized, and not switched
 * back to the drawer. False on the server and during hydration. */
export function useScrollSheets(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(PHONE);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => readFlag() && window.matchMedia(PHONE).matches,
    () => false,
  );
}

/** Within this many pixels of the top counts as closed. */
const CLOSED_AT = 4;
/** How long the scroll must be still to count as settled. */
const REST_MS = 90;

export interface ScrollSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** While true, scrolling it away is held back (a save is in flight). */
  busy?: boolean;
  /** The sheet's own class: the card or the filter sheet's look. */
  className: string;
  children: ReactNode;
}

export function ScrollSheet({ open, onOpenChange, busy, className, children }: ScrollSheetProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const shown = useRef(false);

  // Opening: from the closed snap point, scroll to the sheet. Smooth
  // scrolling runs on the compositor, so the entrance is 120Hz too.
  useLayoutEffect(() => {
    const node = scroller.current;
    if (!open || !node) return;
    shown.current = false;
    node.scrollTop = 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = requestAnimationFrame(() => node.scrollTo({ top: node.scrollHeight, behavior: still ? "instant" : "smooth" }));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Settling on the spacer closes it; a busy sheet goes back up instead.
  // "Settling" is the scroll at rest for a moment, so a finger passing over
  // the top on its way back up doesn't close it.
  const rest = useRef(0);
  const settle = () => {
    const node = scroller.current;
    if (!node) return;
    if (node.scrollTop >= node.scrollHeight - node.clientHeight - CLOSED_AT) shown.current = true;
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => {
      if (!shown.current || node.scrollTop > CLOSED_AT) return;
      if (busy) node.scrollTo({ top: node.scrollHeight, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      else onOpenChange(false);
    }, REST_MS);
  };

  return <BaseDialog.Root open={open} onOpenChange={(next) => (!next && busy ? undefined : onOpenChange(next))}>
    <BaseDialog.Portal>
      <BaseDialog.Viewport ref={scroller} className={styles.scroller} onScroll={settle}>
        <div className={styles.dim} aria-hidden />
        <div className={styles.spacer} aria-hidden onClick={() => !busy && onOpenChange(false)} />
        <BaseDialog.Popup className={`${className} ${styles.sheet}`}>{children}</BaseDialog.Popup>
      </BaseDialog.Viewport>
    </BaseDialog.Portal>
  </BaseDialog.Root>;
}

export const ScrollSheetTitle = BaseDialog.Title;
export const ScrollSheetDescription = BaseDialog.Description;
export const ScrollSheetClose = BaseDialog.Close;
