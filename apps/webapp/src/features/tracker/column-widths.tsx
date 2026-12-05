import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import styles from "./Tracker.module.css";

const KEY = "tracker-column-widths";
/** No column narrower than this, so its header and a short value still fit. */
const NARROWEST = 72;
/** One arrow key's step. */
const STEP = 16;

export interface ColumnWidths {
  /** A column's width in pixels when it's been resized; otherwise its share. */
  of: (column: string) => number | undefined;
  set: (column: string, width: number) => void;
  /** Back to its share of the table. */
  reset: (column: string) => void;
  /** Keep the widths for this browser. */
  save: () => void;
}

/** Tracker's column widths, resized by dragging a header's edge and kept for
 * this browser (owner, 2026-12-05: Tracker as an editor). */
export function useColumnWidths(): ColumnWidths {
  const [widths, setWidths] = useState<Record<string, number>>({});
  const latest = useRef(widths);
  latest.current = widths;
  // Read after the first render, so the server's and the browser's agree.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
      setWidths(Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, number] => typeof entry[1] === "number")));
    } catch { /* their shares */ }
  }, []);
  const save = useCallback(() => {
    try { localStorage.setItem(KEY, JSON.stringify(latest.current)); } catch { /* kept until reload */ }
  }, []);
  return {
    of: (column) => widths[column],
    set: (column, width) => {
      const next = { ...latest.current, [column]: Math.max(NARROWEST, Math.round(width)) };
      latest.current = next;
      setWidths(next);
    },
    reset: (column) => {
      const { [column]: _gone, ...rest } = latest.current;
      latest.current = rest;
      setWidths(rest);
      save();
    },
    save,
  };
}

/** The handle on a header's end edge: drag it, or focus it and use the
 * arrow keys; a double-click puts the column back. */
export function ColumnResizer({ label, column, widths }: { label: string; column: string; widths: ColumnWidths }) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const headerWidth = (element: HTMLElement) => element.closest("th")?.getBoundingClientRect().width ?? NARROWEST;

  const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width: headerWidth(event.currentTarget) };
  };
  const onPointerMove = (event: PointerEvent<HTMLSpanElement>) => {
    if (!drag.current) return;
    widths.set(column, drag.current.width + event.clientX - drag.current.x);
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    widths.save();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const now = widths.of(column) ?? headerWidth(event.currentTarget);
    widths.set(column, now + (event.key === "ArrowRight" ? STEP : -STEP));
    widths.save();
  };

  return <span className={styles.resizer} role="separator" aria-orientation="vertical" tabIndex={0}
    aria-label={`Resize ${label}`} aria-valuenow={widths.of(column)} aria-valuemin={NARROWEST}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
    onKeyDown={onKeyDown} onDoubleClick={() => widths.reset(column)} onClick={(event) => event.stopPropagation()} />;
}
