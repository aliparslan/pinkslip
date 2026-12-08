import { CaretRight, CheckCircle } from "@phosphor-icons/react";
import { fallTime, stubPose } from "@pinkslip/core/stub-motion";
import { TEAR_STRIP, tornEdge } from "@pinkslip/core/torn-edge";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import styles from "./Ticket.module.css";

export interface TicketFact {
  label: string;
  value: string;
  /** A check after the value: it matches your saved search. */
  matched?: boolean;
  /** A quieter line under the value ("Seattle, Austin and 3 more"). */
  detail?: string;
  /** Makes the detail line a button with a chevron (the full list of places). */
  onPress?: () => void;
}

export interface TicketProps {
  /** One or two facts per row (Level and Experience, Location, Pay and Visa). */
  rows: TicketFact[][];
  /** The stub under the perforation: posted, and where from. */
  stub?: string;
  /** After Apply the stub has torn off into Tracker; the ticket keeps a torn
   * edge. Turning true while the ticket is on screen tears the stub off. */
  torn?: boolean;
  /** Beside the list on the website the stub stays after Apply and an ink
   * stamp, "Applied" and the date, lands on it instead (owner, 2026-12-06).
   * Turning on while the ticket is on screen stamps it; mounted on, it's
   * just there. Ignored once torn. */
  stamp?: { date: string | null };
  /** Printed above the facts, on the same paper: the landing page's tickets
   * carry their company and title here. */
  head?: ReactNode;
}

/** How far the stub drops: the app's fall with nothing to catch it. */
const SHORT_DROP = 56;

/**
 * `Ticket` from the app's kit (apps/native/src/ui/Ticket.tsx): the job's
 * facts printed on paper with a faint grain, a slight lift, and a stub
 * punched along its perforation, a notch bitten out of each side. On Apply
 * the stub tears off as in the app (Peel, `stub-motion` in @pinkslip/core):
 * from its left end round its top right, then it falls and fades, leaving
 * the ticket a torn edge of half-holes and half-notches. Reduced motion: it
 * just goes. The page behind shows through the holes, so it belongs on
 * `--ui-bg`.
 */
export function Ticket({ rows, stub, torn = false, stamp, head }: TicketProps) {
  const root = useRef<HTMLDivElement>(null);
  const width = useWidth(root);
  const held = useRef<HTMLDivElement>(null);
  const piece = useRef<HTMLDivElement>(null);
  const [flight, setFlight] = useState<{ top: number; height: number } | null>(null);
  const before = useRef(torn);
  const lastStubSpot = useRef<{ top: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (held.current) lastStubSpot.current = { top: held.current.offsetTop + TEAR_STRIP, height: held.current.offsetHeight - TEAR_STRIP };
  });

  useLayoutEffect(() => {
    if (before.current === torn) return;
    before.current = torn;
    const spot = lastStubSpot.current;
    lastStubSpot.current = null;
    if (!torn || !spot || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setFlight(null);
    setFlight(spot);
  }, [torn]);

  // The flight, sampled from the app's own path so the two tear alike.
  useLayoutEffect(() => {
    const node = piece.current;
    if (!flight || !node) return;
    const { offsetWidth: w, offsetHeight: h } = node;
    const end = fallTime(SHORT_DROP, w, h);
    const steps = Math.max(2, Math.ceil(end * 60));
    const frames = Array.from({ length: steps + 1 }, (_, index) => {
      const pose = stubPose((end * index) / steps, w, h);
      return {
        transform: `translate(${pose.x}px, ${pose.y}px) rotate(${pose.angle}deg) scale(${pose.scale})`,
        opacity: 1 - (index / steps) ** 3,
      };
    });
    const animation = node.animate(frames, { duration: end * 1000, easing: "linear", fill: "forwards" });
    animation.onfinish = () => setFlight(null);
    return () => animation.cancel();
  }, [flight]);

  const cut = torn || flight !== null;
  const landing = useStampLanding(root, Boolean(stamp));
  const ink = `ticket-ink-${useId().replace(/[^\w-]/g, "")}`;
  return <div ref={root} className={styles.ticket} data-torn={cut || undefined}>
    {head && <div className={styles.head}>{head}</div>}
    {rows.map((row, index) => <dl key={index} className={styles.row}>
      {row.map((fact) => <div key={fact.label} className={styles.fact}>
        <dt className={styles.label}>{fact.label}</dt>
        <dd className={styles.value}>
          <span>{fact.value}</span>
          {fact.matched && <CheckCircle size={16} weight="bold" className={styles.matched} role="img" aria-label="Matches your search" />}
        </dd>
        {fact.detail && <dd className={styles.detailItem}>
          {fact.onPress
            ? <button type="button" className={styles.detail} onClick={fact.onPress} aria-label={`${fact.detail}, show all`}>
              <span>{fact.detail}</span><CaretRight size={12} aria-hidden />
            </button>
            : <span className={styles.detail}>{fact.detail}</span>}
        </dd>}
      </div>)}
    </dl>)}
    {stub && !cut && <div ref={held}>
      <div className={styles.perforation} aria-hidden />
      <p className={styles.stub}>{stub}</p>
      {stamp && <>
        <span className={styles.stamp} data-land={landing || undefined} style={{ "--_ink": `url("#${ink}")` } as CSSProperties}>
          <span>Applied</span>{stamp.date && <span className={styles.stampDate}>{stamp.date}</span>}
        </span>
        <svg className={styles.defs} width={0} height={0} aria-hidden>
          <filter id={ink} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={4} result="grain" />
            <feDisplacementMap in="SourceGraphic" in2="grain" scale={1.6} />
          </filter>
        </svg>
      </>}
    </div>}
    {stub && flight && <div ref={piece} className={styles.piece} aria-hidden style={{ "--_top": `${flight.top}px`, "--_height": `${flight.height}px` } as CSSProperties}>
      <TornEdge width={width} className={styles.pieceTear} />
      <span className={`${styles.pieceNotch} ${styles.notchLeft}`} />
      <span className={`${styles.pieceNotch} ${styles.notchRight}`} />
      <p className={styles.stub}>{stub}</p>
    </div>}
    {cut && <>
      <TornEdge width={width} className={styles.tear} />
      <span className={`${styles.halfNotch} ${styles.notchLeft}`} aria-hidden />
      <span className={`${styles.halfNotch} ${styles.notchRight}`} aria-hidden />
    </>}
  </div>;
}

/** The stamp lands only when it turns on in front of you: the phone's
 * stamp timing, and the ticket gives a point and a half under it. */
function useStampLanding(root: RefObject<HTMLElement | null>, stamped: boolean): boolean {
  const before = useRef(stamped);
  const [landing, setLanding] = useState(false);
  useLayoutEffect(() => {
    if (before.current === stamped) return;
    before.current = stamped;
    if (!stamped || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setLanding(false);
    setLanding(true);
    root.current?.animate([{ translate: "0 0" }, { translate: "0 1.5px" }, { translate: "0 0" }], { duration: 200, delay: 150, easing: "ease-out" });
  }, [root, stamped]);
  return landing;
}

/** The sliver of paper torn along the perforation, grain and all. */
function TornEdge({ width, className }: { width: number; className: string }) {
  if (width <= 0) return null;
  const d = tornEdge(width);
  return <svg className={className} width={width} height={TEAR_STRIP} aria-hidden>
    <path d={d} className={styles.paperFill} />
    <path d={d} className={styles.grainFill} />
  </svg>;
}

function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    setWidth(node.offsetWidth);
    const observer = new ResizeObserver(() => setWidth(node.offsetWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
