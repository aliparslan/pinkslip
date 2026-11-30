import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import styles from "./Split.module.css";

const STORAGE_KEY = "pinkslip.listWidth";
/** Matter's list is 380; it stays between these when dragged. The top is a
 * pixel under the two-line row's container query (560, JobRow.module.css),
 * so a full-width drag doesn't flip the rows to their one-line layout. */
const DEFAULT_WIDTH = 380;
const MIN_WIDTH = 320;
const MAX_WIDTH = 559;
const STEP = 16;

const clamp = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));

function remembered(): number | null {
  try {
    const value = Number(window.localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(value) && value > 0 ? clamp(value) : null;
  } catch {
    return null;
  }
}

function remember(width: number | null) {
  try {
    if (width === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // Private windows and blocked storage keep the width for this visit only.
  }
}

/**
 * The divider between Jobs' list and the job: Matter's 1px rule that is also
 * the resize handle (docs/web-matter-audit-2026-11-30.md). Drag it, or step it
 * with the arrow keys; double-click puts it back to 380. It sets `--list-width`
 * on the split's root, which the grid reads (Split.module.css), and keeps the
 * width in localStorage.
 */
export function PaneDivider() {
  const handle = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [dragging, setDragging] = useState(false);

  const apply = (next: number | null) => {
    const root = handle.current?.parentElement;
    if (!root) return;
    if (next === null) root.style.removeProperty("--list-width");
    else root.style.setProperty("--list-width", `${next}px`);
    setWidth(next ?? DEFAULT_WIDTH);
  };

  // After hydration, so the server's markup and the first render agree.
  useEffect(() => {
    const stored = remembered();
    if (stored !== null) apply(stored);
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const root = handle.current?.parentElement;
    if (!dragging || !root) return;
    apply(clamp(event.clientX - root.getBoundingClientRect().left));
  };
  const onPointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    remember(width === DEFAULT_WIDTH ? null : width);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta = event.key === "ArrowLeft" ? -STEP : event.key === "ArrowRight" ? STEP : 0;
    if (!delta) return;
    event.preventDefault();
    const next = clamp(width + delta);
    apply(next);
    remember(next);
  };

  return <div ref={handle} className={styles.divider} role="separator" aria-orientation="vertical" aria-label="Resize the list"
    aria-valuemin={MIN_WIDTH} aria-valuemax={MAX_WIDTH} aria-valuenow={width} tabIndex={0}
    data-dragging={dragging || undefined}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
    onKeyDown={onKeyDown}
    onDoubleClick={() => { apply(null); remember(null); }} />;
}
