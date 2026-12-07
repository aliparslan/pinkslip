import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CheckDraw } from "./CheckDraw";
import { CompanyLogo } from "./CompanyLogo";
import { Roll } from "./Roll";
import { Swap } from "./Swap";
import { VisuallyHidden } from "./VisuallyHidden";
import styles from "./LivePill.module.css";

export interface LivePillView {
  /** Changes when the words do, so they swap in rather than jump. */
  id: string;
  /** Going: a thin line under the words fills. Needs: it widens, says what
   * was asked and stays. Done: the line goes green and a check draws. */
  mode: "going" | "needs" | "done";
  company?: string;
  domain?: string | null;
  words: string;
  /** Fields filled, rolled at the end while it goes. */
  count?: { value: number; of: number } | null;
  /** How far along, 0 to 1. */
  share?: number;
  /** A quieter word at the end. */
  detail?: string;
  /** What the form asked, under the words. */
  question?: string;
  /** The accent button beside it: Answer, Enter, Finish. */
  action?: string;
}

const OUT_MS = 150;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The live line as a pill at the foot of the window: one send, going, asking
 * or just sent. One width while it goes, so nothing in it shifts. Tapping it
 * opens the job. It keeps its last words while it leaves.
 */
export function LivePill({ view, onOpen, onAction }: {
  view: LivePillView | null;
  onOpen?: () => void;
  onAction?: () => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const last = useRef<LivePillView | null>(view);
  if (view) last.current = view;
  const [closing, setClosing] = useState(false);
  const [mounted, setMounted] = useState(view !== null);
  useEffect(() => {
    if (view) { setMounted(true); setClosing(false); return; }
    if (!mounted) return;
    setClosing(true);
    const gone = window.setTimeout(() => { setMounted(false); setClosing(false); }, reduced() ? 0 : OUT_MS);
    return () => window.clearTimeout(gone);
  }, [view === null]);

  const drawn = view ?? last.current;
  const needs = drawn?.mode === "needs";
  // One small hop when it has something to ask.
  useEffect(() => {
    if (!needs || reduced()) return;
    node.current?.animate([{ translate: "0 0" }, { translate: "0 -6px", offset: 0.35 }, { translate: "0 0" }],
      { duration: 420, delay: 120, easing: "ease-out" });
  }, [needs]);

  // The count stays a moment once the fields are done, so it can fade.
  const counted = useRef<{ value: number; of: number } | null>(null);
  if (drawn?.count) counted.current = drawn.count;
  else if (drawn?.mode !== "going") counted.current = null;

  if (!mounted || !drawn) return null;
  const { id, mode, company, domain, words, count, share, detail, question, action } = drawn;
  const spoken = count ? `${words}, ${count.value} of ${count.of}` : detail ? `${words}, ${detail}` : words;
  return <div ref={node} className={styles.root} data-needs={needs || undefined} data-closing={closing || undefined}>
    <div className={styles.bar}>
      <button type="button" className={styles.main} disabled={!onOpen} onClick={onOpen}
        aria-label={onOpen ? `${spoken}. Open the job.` : spoken}>
        {company && <span className={styles.logo}>
          <Swap id={company}><CompanyLogo name={company} domain={domain} size="stack" /></Swap>
        </span>}
        <span className={styles.body}>
          <span className={styles.row}>
            <Swap id={id}><span className={styles.words}>{words}</span></Swap>
            <span className={styles.end}>
              {counted.current && <span className={styles.count} data-out={!count || undefined}>
                <Roll value={counted.current.value} /> of {counted.current.of}
              </span>}
              {detail && <span className={styles.detail}>{detail}</span>}
              {mode === "done" && <CheckDraw size={16} />}
            </span>
          </span>
          <span className={styles.under}>
            <span className={styles.line} data-done={mode === "done" || undefined} data-off={needs || undefined}
              style={{ "--_fill": mode === "done" ? 1 : share ?? 0 } as CSSProperties} aria-hidden />
            <span className={styles.unfold} data-open={(needs && Boolean(question)) || undefined}>
              <span className={styles.question}>{question}</span>
            </span>
          </span>
        </span>
      </button>
      {needs && action && <button type="button" className={styles.action} onClick={onAction ?? onOpen}>{action}</button>}
    </div>
    <span role="status"><VisuallyHidden>{mode === "going" ? "" : question ? `${words}: ${question}` : spoken}</VisuallyHidden></span>
  </div>;
}
