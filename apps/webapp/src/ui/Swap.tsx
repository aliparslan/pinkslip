import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./Swap.module.css";

/**
 * Words or an icon that change in place (owner, 2026-12-06): the old leaves
 * upward as the new arrives from below, with a 2-point blur. The old one is
 * out of the flow, so the box is only ever the new one's size and nothing
 * beside it shifts. `quick` is for words that change every half second:
 * shorter, no blur. Nothing moves the first time, and with reduced motion
 * it just changes.
 */
export function Swap({ id, quick = false, children }: { id: string; quick?: boolean; children: ReactNode }) {
  const [seen, setSeen] = useState(id);
  const [swaps, setSwaps] = useState(0);
  const [leaving, setLeaving] = useState<{ id: string; node: ReactNode } | null>(null);
  const last = useRef<ReactNode>(children);
  if (seen !== id) {
    setSeen(id);
    setSwaps((count) => count + 1);
    setLeaving({ id: seen, node: last.current });
  }
  useEffect(() => { last.current = children; });
  useEffect(() => {
    if (!leaving) return;
    const gone = window.setTimeout(() => setLeaving(null), 150);
    return () => window.clearTimeout(gone);
  }, [leaving]);
  return <span className={styles.swap}>
    {leaving && <span key={`out-${leaving.id}`} className={styles.out} data-quick={quick || undefined} aria-hidden>{leaving.node}</span>}
    <span key={id} className={swaps === 0 ? styles.still : styles.in} data-quick={quick || undefined}>{children}</span>
  </span>;
}
