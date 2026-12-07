import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { Drawer } from "@base-ui/react/drawer";
import { useCallback, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { X } from "@phosphor-icons/react";
import { Button } from "./Button";
import { cx } from "./cx";
import headingStyles from "./Heading.module.css";
import iconButtonStyles from "./IconButton.module.css";
import styles from "./Dialog.module.css";
import { ScrollSheet, ScrollSheetClose, ScrollSheetDescription, ScrollSheetTitle, useScrollSheets } from "./ScrollSheet";

interface OverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** While true the overlay can't be dismissed (a save is in flight). */
  busy?: boolean;
  children: ReactNode;
}

function guardedChange(busy: boolean | undefined, onOpenChange: (open: boolean) => void) {
  return (next: boolean) => {
    if (!next && busy) return;
    onOpenChange(next);
  };
}

function CloseButton({ label, busy, size = 20 }: { label: string; busy?: boolean; size?: 18 | 20 }) {
  return <Drawer.Close className={cx(iconButtonStyles.root, styles.close)} data-look="quiet" aria-label={label} disabled={busy}>
    <X size={size} weight="bold" aria-hidden focusable="false" />
  </Drawer.Close>;
}

export interface DialogProps extends OverlayProps {
  subtitle?: string;
  /** sm 340px (confirmations), md 380px, lg 560px. */
  size?: "sm" | "md" | "lg";
  /** The control it comes from: it grows out of it and closes back into it
   * (Check first from the apply button, owner 2026-12-06). */
  from?: RefObject<HTMLElement | null>;
}

/** Points the card's scale at the middle of `from`, measured from the
 * card's untransformed box. Measured as it opens and again as it closes,
 * since what's in it can change its height and so where it sits. */
function useGrowFrom(from: RefObject<HTMLElement | null> | undefined, open: boolean) {
  const card = useRef<HTMLElement | null>(null);
  const aim = useCallback(() => {
    const element = card.current;
    const source = from?.current?.getBoundingClientRect();
    const frame = element?.offsetParent?.getBoundingClientRect();
    if (!element || !source || !frame) return;
    element.style.setProperty("--_ox", `${source.left + source.width / 2 - frame.left - element.offsetLeft}px`);
    element.style.setProperty("--_oy", `${source.top + source.height / 2 - frame.top - element.offsetTop}px`);
  }, [from]);
  useLayoutEffect(() => { if (!open) aim(); }, [open, aim]);
  return useCallback((element: HTMLElement | null) => { card.current = element; aim(); }, [aim]);
}

export function Dialog({ open, onOpenChange, title, subtitle, busy, size = "md", from, children }: DialogProps) {
  const grow = useGrowFrom(from, open);
  if (useScrollSheets()) {
    return <ScrollSheet open={open} onOpenChange={onOpenChange} busy={busy} className={styles.card}>
      <div className={styles.handle} aria-hidden />
      <div className={styles.header}>
        <ScrollSheetTitle className={cx(headingStyles.root, styles.title)} data-variant="display-md">{title}</ScrollSheetTitle>
        {subtitle && <ScrollSheetDescription className={styles.subtitle}>{subtitle}</ScrollSheetDescription>}
      </div>
      {children}
      <ScrollSheetClose className={cx(iconButtonStyles.root, styles.close)} data-look="quiet" aria-label="Close" disabled={busy}>
        <X size={20} weight="bold" aria-hidden focusable="false" />
      </ScrollSheetClose>
    </ScrollSheet>;
  }
  return <Drawer.Root open={open} onOpenChange={guardedChange(busy, onOpenChange)} disablePointerDismissal={busy}>
    <Drawer.Portal>
      <Drawer.Backdrop className={styles.backdrop} data-variant="dialog" />
      <Drawer.Viewport className={styles.viewport} data-variant="dialog">
        <Drawer.Popup ref={grow} className={styles.card} data-size={size} data-from={from ? "" : undefined}>
          <Drawer.Content>
            <div className={styles.handle} aria-hidden />
            <div className={styles.header}>
              <Drawer.Title className={cx(headingStyles.root, styles.title)} data-variant="display-md">{title}</Drawer.Title>
              {subtitle && <Drawer.Description className={styles.subtitle}>{subtitle}</Drawer.Description>}
            </div>
            {children}
          </Drawer.Content>
          <CloseButton label="Close" busy={busy} />
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  </Drawer.Root>;
}

export interface SheetProps extends OverlayProps {
  closeLabel?: string;
  /** Pinned actions under the scrolling body, e.g. Reset and Apply. */
  footer?: ReactNode;
}

/** The feed filter sheet: a bottom sheet at every width, with a fixed
 * header and footer around a scrolling body. */
export function Sheet({ open, onOpenChange, title, busy, closeLabel = "Close", footer, children }: SheetProps) {
  if (useScrollSheets()) {
    return <ScrollSheet open={open} onOpenChange={onOpenChange} busy={busy} className={styles.sheet}>
      <div className={styles.handle} aria-hidden />
      <div className={styles.sheetHeader}>
        <ScrollSheetTitle className={headingStyles.root} data-variant="display-md">{title}</ScrollSheetTitle>
        <ScrollSheetClose className={iconButtonStyles.root} data-look="quiet" aria-label={closeLabel} disabled={busy}>
          <X size={18} weight="bold" aria-hidden focusable="false" />
        </ScrollSheetClose>
      </div>
      <div className={styles.sheetBody}>{children}</div>
      {footer && <div className={styles.sheetFooter}>{footer}</div>}
    </ScrollSheet>;
  }
  return <Drawer.Root open={open} onOpenChange={guardedChange(busy, onOpenChange)} disablePointerDismissal={busy}>
    <Drawer.Portal>
      <Drawer.Backdrop className={styles.backdrop} data-variant="sheet" />
      <Drawer.Viewport className={styles.viewport} data-variant="sheet">
        <Drawer.Popup className={styles.sheet}>
          <div className={styles.handle} aria-hidden />
          <div className={styles.sheetHeader}>
            <Drawer.Title className={headingStyles.root} data-variant="display-md">{title}</Drawer.Title>
            <Drawer.Close className={iconButtonStyles.root} data-look="quiet" aria-label={closeLabel} disabled={busy}>
              <X size={18} weight="bold" aria-hidden focusable="false" />
            </Drawer.Close>
          </div>
          <Drawer.Content className={styles.sheetBody}>{children}</Drawer.Content>
          {footer && <div className={styles.sheetFooter}>{footer}</div>}
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  </Drawer.Root>;
}

export interface AlertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** `danger` for destructive actions (delete account). */
  tone?: "primary" | "danger";
  /** The confirm action is running: both buttons disable and it can't close. */
  pending?: boolean;
  onConfirm: () => void;
}

/** A yes/no confirmation. Unlike `Dialog` it doesn't close on an outside
 * click or a swipe: the person has to choose. */
export function AlertDialog({
  open, onOpenChange, title, description, confirmLabel, cancelLabel = "Cancel", tone = "primary", pending, onConfirm,
}: AlertDialogProps) {
  return <BaseAlertDialog.Root open={open} onOpenChange={guardedChange(pending, onOpenChange)}>
    <BaseAlertDialog.Portal>
      <BaseAlertDialog.Backdrop className={styles.backdrop} data-variant="dialog" />
      <BaseAlertDialog.Viewport className={styles.viewport} data-variant="dialog">
        <BaseAlertDialog.Popup className={styles.card} data-size="sm">
          <div className={styles.header}>
            <BaseAlertDialog.Title className={cx(headingStyles.root, styles.title)} data-variant="display-md">{title}</BaseAlertDialog.Title>
            <BaseAlertDialog.Description className={styles.subtitle}>{description}</BaseAlertDialog.Description>
          </div>
          <div className={styles.actions}>
            <Button size="small" disabled={pending} onClick={() => onOpenChange(false)}>{cancelLabel}</Button>
            <Button size="small" variant={tone} pending={pending} onClick={onConfirm}>{confirmLabel}</Button>
          </div>
        </BaseAlertDialog.Popup>
      </BaseAlertDialog.Viewport>
    </BaseAlertDialog.Portal>
  </BaseAlertDialog.Root>;
}
