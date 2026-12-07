import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { CaretUp } from "@phosphor-icons/react";
import { CheckDraw } from "./CheckDraw";
import { CompanyLogo } from "./CompanyLogo";
import { Roll } from "./Roll";
import { Swap } from "./Swap";
import { VisuallyHidden } from "./VisuallyHidden";
import styles from "./LivePill.module.css";

/** One send of a run, as its logo's ring and its row in the tray. */
export interface LivePillSend {
  id: string;
  company: string;
  domain?: string | null;
  /** The ring: ink as it fills, green when sent, pink where it stopped,
   * dimmed while queued; off for one that ended without sending. */
  state: "queued" | "going" | "stuck" | "done" | "off";
  /** How far its form got, 0 to 1. */
  share: number;
  /** What its row says: Queued, Opening, Sending, Applied. */
  says: string;
  /** Its fields, rolled in its row while it fills. */
  count?: { value: number; of: number };
  /** What it stopped on, in its row. */
  question?: string;
}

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
  /** Several sends: a ringed logo each, and a tray of rows. */
  sends?: LivePillSend[];
  /** The send the words are about. */
  focus?: string;
}

const OUT_MS = 150;
/** Past this many sends the logos move past a window as wide. A fourth
 * logo left the words 106px, and "Applying to Acme" needs 113. */
const ALL_SHOWN = 3;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Ring({ send, now }: { send: LivePillSend; now: boolean }) {
  return <span className={styles.ring} data-send={send.id} data-state={send.state} data-now={now || undefined}
    style={{ "--_ring": send.state === "done" ? 1 : send.share } as CSSProperties}>
    <span className={styles.ringLogo}><CompanyLogo name={send.company} domain={send.domain} size="stack" /></span>
  </span>;
}

function TrayRow({ send, onOpen }: { send: LivePillSend; onOpen?: () => void }) {
  const read = send.count ? `${send.count.value} of ${send.count.of} filled` : send.question ? `has a question: ${send.question}` : send.says.toLowerCase();
  return <li className={styles.trayItem} data-send={send.id}>
    <button type="button" className={styles.trayRow} disabled={!onOpen} onClick={onOpen}
      aria-label={`${send.company}, ${read}.${onOpen ? " Open the job." : ""}`}>
      <span className={styles.ringLogo}><CompanyLogo name={send.company} domain={send.domain} size="stack" /></span>
      <span className={styles.trayBody}>
        <span className={styles.trayTop}>
          <span className={styles.trayName}>{send.company}</span>
          <span className={styles.trayState} data-state={send.state}>
            {send.count ? <span className={styles.trayCount}><Roll value={send.count.value} /> of {send.count.of}</span> : send.says}
            {send.state === "done" && <CheckDraw size={14} />}
          </span>
        </span>
        {send.state === "stuck"
          ? <span className={styles.question}>{send.question ?? "Open the job to answer it."}</span>
          : <span className={styles.line} data-done={send.state === "done" || undefined}
            style={{ "--_fill": send.state === "done" ? 1 : send.share } as CSSProperties} aria-hidden />}
      </span>
    </button>
  </li>;
}

/**
 * The live line as a pill at the foot of the window. One send: its words, a
 * rolling count of its fields, a thin line, the one thing that needs you,
 * then what happened. Several: a ringed logo for each, the words about the
 * one running; pressing it opens a tray with a row for each send. A send
 * that stops turns its ring pink and the run goes on. It keeps its last
 * words while it leaves.
 */
export function LivePill({ view, onOpen, onAction, onOpenSend }: {
  view: LivePillView | null;
  /** One send: opens its job. */
  onOpen?: () => void;
  onAction?: () => void;
  /** Several: a row opens its job. */
  onOpenSend?: (id: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLUListElement>(null);
  const trayId = useId();
  const last = useRef<LivePillView | null>(view);
  if (view) last.current = view;
  const [closing, setClosing] = useState(false);
  const [mounted, setMounted] = useState(view !== null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (view) { setMounted(true); setClosing(false); return; }
    setOpen(false);
    if (!mounted) return;
    setClosing(true);
    const gone = window.setTimeout(() => { setMounted(false); setClosing(false); }, reduced() ? 0 : OUT_MS);
    return () => window.clearTimeout(gone);
  }, [view === null]);

  const drawn = view ?? last.current;
  const several = Boolean(drawn?.sends && drawn.sends.length > 1);
  const needs = drawn?.mode === "needs";
  useEffect(() => { if (!several) setOpen(false); }, [several]);
  useEffect(() => {
    if (!open) return;
    // The tray takes the key: the page under it would close its job too.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
    };
    // A press anywhere else closes it, and still does what it was for.
    const onPress = (event: PointerEvent) => {
      if (!node.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [open]);
  // One small hop when it has something to ask.
  useEffect(() => {
    if (!needs || reduced()) return;
    node.current?.animate([{ translate: "0 0" }, { translate: "0 -6px", offset: 0.35 }, { translate: "0 0" }],
      { duration: 420, delay: 120, easing: "ease-out" });
  }, [needs]);
  // A long tray keeps the send the words are about in view, unless you're
  // reading it. While questions wait it stays at its top, where they are:
  // following the one running scrolled them out of sight.
  const focus = drawn?.focus;
  const waiting = drawn?.sends?.filter((send) => send.state === "stuck").length ?? 0;
  const onStuck = drawn?.sends?.find((send) => send.id === focus)?.state === "stuck";
  useEffect(() => {
    const box = tray.current;
    if (!open || !box || box.matches(":hover") || box.scrollHeight <= box.clientHeight) return;
    const behavior = reduced() ? "auto" : "smooth";
    // A code interrupts for a send that isn't one of them: its row wins.
    const row = waiting > 0 && (drawn?.mode !== "needs" || onStuck) ? null : box.querySelector<HTMLElement>(`[data-send="${CSS.escape(focus ?? "")}"]`);
    // Measured from the tray itself, wherever on the page the pill sits.
    const top = row ? row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop : 0;
    if (row) box.scrollTo({ top: top - (box.clientHeight - row.offsetHeight) / 2, behavior });
    else if (waiting > 0) box.scrollTo({ top: 0, behavior });
  }, [open, focus, waiting]);

  // The count stays a moment once the fields are done, so it can fade.
  const counted = useRef<{ value: number; of: number } | null>(null);
  if (drawn?.count) counted.current = drawn.count;
  else if (drawn?.mode !== "going") counted.current = null;

  if (!mounted || !drawn) return null;
  const { id, mode, company, domain, words, count, share, detail, question, action } = drawn;
  const sends = drawn.sends ?? [];
  const many = sends.length > ALL_SHOWN;
  const stuck = sends.filter((send) => send.state === "stuck");
  const at = Math.max(0, sends.findIndex((send) => send.id === focus));
  // Past three: three move past, the one the words are about in the middle,
  // and the last three stay once it ends. A long run that asks shows only
  // what it asks about: what stopped, or the one that needs a code.
  const asking = sends.find((send) => send.id === focus);
  const ringed = many && needs ? (asking && asking.state !== "stuck" ? [asking] : stuck.slice(0, 3)) : sends;
  const shift = many && !needs ? (mode === "done" ? sends.length - 3 : Math.min(Math.max(at - 1, 0), sends.length - 3)) : 0;
  // What needs you leads a long list, so it's never fifteen rows down.
  const listed = many ? [...stuck, ...sends.filter((send) => send.state !== "stuck")] : sends;
  const place = many && mode === "going" ? { value: at + 1, of: sends.length } : null;
  const asks = stuck.length === 1 ? "1 question" : `${stuck.length} questions`;

  const said = several
    ? [words, place ? `${place.value} of ${place.of}` : "", place && stuck.length > 0 ? asks : "", detail ?? ""].filter(Boolean).join(", ")
    : count ? `${words}, ${count.value} of ${count.of}` : detail ? `${words}, ${detail}` : words;
  const label = several ? `${said}. ${open ? "Hide" : "Show"} each application.` : onOpen ? `${said}. Open the job.` : said;
  const press = several ? () => setOpen((was) => !was) : onOpen;
  // The question shows in the pill until the tray, which has it, is open.
  const showsQuestion = needs && Boolean(question) && !open;

  return <div ref={node} className={styles.root} data-several={several || undefined} data-needs={needs || undefined}
    data-open={open || undefined} data-closing={closing || undefined}>
    <div className={styles.bar}>
      <button type="button" className={styles.main} disabled={!press} onClick={press} aria-label={label}
        data-link={(!several && Boolean(onOpen)) || undefined}
        aria-expanded={several ? open : undefined} aria-controls={several ? trayId : undefined}>
        {several
          ? <span className={styles.rings} data-many={(many && !needs) || undefined}>
            <span className={styles.rail} style={{ "--_shift": shift } as CSSProperties}>
              {ringed.map((send) => <Ring key={send.id} send={send} now={mode !== "done" && send.id === focus} />)}
            </span>
          </span>
          : company && <span className={styles.logo}>
            <Swap id={company}><CompanyLogo name={company} domain={domain} size="stack" /></Swap>
          </span>}
        <span className={styles.body}>
          <span className={styles.row}>
            <Swap id={id}><span className={styles.words}>{words}</span></Swap>
            <span className={styles.end}>
              {!several && counted.current && <span className={styles.count} data-out={!count || undefined}>
                <Roll value={counted.current.value} /> of {counted.current.of}
              </span>}
              {detail && <span className={styles.detail}>{detail}</span>}
              {mode === "done" && <CheckDraw size={16} />}
            </span>
          </span>
          {several
            ? place && <span className={styles.sub} aria-hidden>
              <span className={styles.subCount}><Roll value={place.value} /> of {place.of}</span>
              {stuck.length > 0 && <span className={styles.subAsk}>· {asks}</span>}
            </span>
            : <span className={styles.under}>
              <span className={styles.line} data-done={mode === "done" || undefined} data-off={needs || undefined}
                style={{ "--_fill": mode === "done" ? 1 : share ?? 0 } as CSSProperties} aria-hidden />
            </span>}
          <span className={styles.unfold} data-open={showsQuestion || undefined}>
            <span className={styles.question}>{question}</span>
          </span>
        </span>
        {/* Beside both lines, in the middle of the pill, not up on the first. */}
        {several && <span className={styles.caret} data-open={open || undefined} aria-hidden><CaretUp size={14} weight="bold" /></span>}
      </button>
      {needs && action && <button type="button" className={styles.action} data-pink onClick={onAction ?? onOpen}>{action}</button>}
    </div>
    {/* After its button, so Tab goes from the pill into the rows; drawn above it. */}
    {several && <div className={styles.unfold} data-open={open || undefined} inert={!open}>
      <div className={styles.trayBox}>
        <ul ref={tray} id={trayId} className={styles.tray} data-many={many || undefined} aria-label="Applications in this run">
          {listed.map((send) => <TrayRow key={send.id} send={send}
            onOpen={onOpenSend ? () => { setOpen(false); onOpenSend(send.id); } : undefined} />)}
        </ul>
      </div>
    </div>}
    <span role="status"><VisuallyHidden>{mode === "going" ? "" : question ? `${words}: ${question}` : said}</VisuallyHidden></span>
  </div>;
}
