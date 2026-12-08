import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { ArrowClockwise, ArrowSquareOut, BookmarkSimple, CaretDown, Check, Clock, Eye } from "@phosphor-icons/react";
import type { ApplyState } from "@pinkslip/core/apply-state";
import { BotFace, BotMark, type BotMood } from "./BotMark";
import { Button } from "./Button";
import { CheckDraw } from "./CheckDraw";
import { Roll } from "./Roll";
import { Swap } from "./Swap";
import { Menu, MenuItem } from "./Menu";
import styles from "./ApplyButton.module.css";

export type { ApplyState };

export interface ApplyButtonProps {
  state: ApplyState;
  saved: boolean;
  /** Absent when there's no account to save to. */
  onSave?: () => void;
  onPress?: () => void;
  /** Apply for me's caret: apply yourself instead. */
  onApplyMyself?: () => void;
  /** Apply for me's caret: fill everything but stop short of Submit. */
  onCheckFirst?: () => void;
  describedBy?: string;
  /** `small` for a toolbar: the capsule sizes to its words, 30 high, as the
   * small Button. `large` fills its row at the app's 50. */
  size?: "large" | "small";
  /** What the button will say isn't known yet (the session is loading): it
   * keeps its room unseen rather than saying "Apply" and then changing
   * (owner, 2026-12-05). */
  pending?: boolean;
  /** The small size's insides move (owner, 2026-12-06): while Pinkslip works
   * it's a status row at one width, the bot and the words at the start and
   * a rolling count at the end; it grows toward the start once as Save folds
   * away at the same rate, and draws back to its words for Applied, where
   * the bot becomes a check. Words change by `Swap`. */
  animated?: boolean;
}

/** Pink when the next move is yours; gray while Pinkslip is doing it or it's done. */
const PINK: ReadonlySet<ApplyState["kind"]> = new Set(["applyForMe", "needsYou", "checked", "code", "finishOnPhone"]);
const isPink = (state: ApplyState) => (state.kind === "apply" && !state.closed && !state.noLink) || PINK.has(state.kind);
/** Pinkslip's browser is on it, so the button carries the bot mark and fills. */
const WORKING: ReadonlySet<ApplyState["kind"]> = new Set(["applyForMe", "queued", "opening", "applying", "sending"]);
/** Save goes once a job is queued or applied: it's in Tracker by then. */
const hasSave = (state: ApplyState) => state.kind === "apply" || state.kind === "applyForMe";

/** The words are the app's (apps/native/src/ui/ApplyButton.tsx). */
function words(state: ApplyState): string {
  switch (state.kind) {
    case "apply":
      if (state.closed) return "Listing closed";
      if (state.noLink) return "Link unavailable";
      // Just "Apply" (owner, 2026-12-05); the link itself says where it goes.
      return "Apply";
    case "applyForMe": return "Apply for me";
    case "queued": return state.ahead > 0 ? `Queued · ${state.ahead} ahead` : "Queued · next";
    // The bot mark already says Pinkslip is applying (owner, 2026-12-05).
    case "opening": return "Opening the form";
    case "applying": return `${state.filled} of ${state.of} filled`;
    case "sending": return `Sending to ${state.company}`;
    case "needsYou": return `Answer ${state.questions} question${state.questions === 1 ? "" : "s"} to finish`;
    case "checked": return "Review and send";
    case "code": return "Enter Greenhouse's code";
    case "finishOnPhone": return `${state.reason === "captcha" ? "Hit a captcha" : "Got stuck"} · Over to you`;
    case "didntSend": return "Didn't send · Try again";
    case "sent": return `Sent · waiting for ${state.company}`;
    case "applied": return state.date ? `Applied ${state.date}` : "Applied";
    case "stage": return state.label;
  }
}

/** How much of the button is filled while Pinkslip's browser works: a sliver
 * while the form opens, field by field, then all of it while it sends. */
function filledShare(state: ApplyState): number | null {
  switch (state.kind) {
    case "opening": return 0.04;
    case "applying": return state.filled / Math.max(state.of, 1);
    case "sending": return 1;
    default: return null;
  }
}

/** An icon is 20 in the app's 50-high button and 16 in a toolbar's 30, the
 * small Button's own icon size, so Save and Apply sit as one row. Every one
 * is bold, as the words beside it are medium. */
const glyphSize = (size: "large" | "small") => (size === "small" ? 16 : 20);

function icon(state: ApplyState, glyph: number) {
  if (WORKING.has(state.kind)) return <BotMark size={glyph} weight="bold" />;
  switch (state.kind) {
    case "apply": return isPink(state) ? <ArrowSquareOut size={glyph} weight="bold" aria-hidden /> : null;
    case "didntSend": return <ArrowClockwise size={glyph} weight="bold" aria-hidden />;
    case "sent": return <Clock size={glyph} weight="bold" aria-hidden />;
    case "applied": return <Check size={glyph} weight="bold" aria-hidden className={styles.good} />;
    default: return null;
  }
}

const BotGlyph = ({ size }: { size?: number }) => <BotMark size={size} />;

/** While Pinkslip's browser has the form: one width, the count at the end. */
const ANCHORED: ReadonlySet<ApplyState["kind"]> = new Set(["opening", "applying", "sending"]);
/** The capsule's glide between widths; Save folds away at the same rate. */
const GROW_MS = 460;
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The moving button's words: an id that changes only when the words do (the
 * count rolls inside "applying"), the words as drawn, and as read aloud. */
function movingWords(state: ApplyState): { id: string; drawn: string; spoken: string } {
  if (state.kind === "applying") {
    return { id: "applying", drawn: "Filling in the form", spoken: `Filling in the form, ${state.filled} of ${state.of}` };
  }
  // Sent with nothing to confirm it says when, never "waiting" (one push,
  // ever: worker/apply/sent-push.ts).
  const plain = state.kind === "sent" && state.date ? `Sent ${state.date}` : words(state);
  return { id: `${state.kind}:${plain}`, drawn: plain, spoken: plain };
}

/** The moving button's icon, and an id that changes only when the icon does. */
function movingIcon(state: ApplyState, drawCheck: boolean, glyph: number): { id: string; node: ReactNode } {
  if (WORKING.has(state.kind)) {
    const mood: BotMood = state.kind === "sending" ? "send" : state.kind === "applying" ? "work" : "rest";
    const blink = state.kind === "applying" ? Math.ceil(state.filled / 2) : 0;
    return { id: "bot", node: <BotFace size={glyph} weight="bold" mood={mood} blink={blink} /> };
  }
  if (state.kind === "applied") return { id: "check", node: drawCheck ? <CheckDraw size={glyph} /> : icon(state, glyph) };
  return { id: state.kind, node: icon(state, glyph) };
}

/** Eases the capsule from the width it had to the width its new words need. */
function useGlide(node: React.RefObject<HTMLDivElement | null>, key: string, on: boolean) {
  const last = useRef<number | null>(null);
  const growing = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const element = node.current;
    if (!on || !element) return;
    const running = growing.current?.playState === "running";
    const from = running ? element.getBoundingClientRect().width : last.current;
    growing.current?.cancel();
    const to = element.offsetWidth;
    last.current = to;
    if (from === null || Math.abs(from - to) < 1 || reduced()) return;
    growing.current = element.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: GROW_MS, easing: EASE_OUT });
  }, [node, key, on]);
}

/**
 * The job page's one button, from the app's (apps/native/src/ui/ApplyButton.tsx):
 * it changes state instead of adding buttons. Pink only when the next move is
 * yours (Apply, Apply for me, Answer); everything Pinkslip is doing for you is
 * gray, and fills across as the form does. Save sits beside it until the job
 * is queued or applied, as in the app. Apply for me carries a caret with
 * Check first and Apply myself. Plain Apply opens the employer's site; it
 * once said so in its words, now just "Apply" (owner, 2026-12-05).
 */
export function ApplyButton({ state, saved, onSave, onPress, onApplyMyself, onCheckFirst, describedBy, size = "large", pending = false, animated = false }: ApplyButtonProps) {
  const moving = animated && size === "small";
  const pink = isPink(state);
  const label = words(state);
  const share = filledShare(state);
  const live = state.kind === "apply" ? pink && Boolean(onPress) : Boolean(onPress);
  const caret = state.kind === "applyForMe" && onApplyMyself;
  const capsule = useRef<HTMLDivElement>(null);
  const anchored = moving && ANCHORED.has(state.kind);
  const said = movingWords(state);
  useGlide(capsule, anchored ? "working" : said.id, moving);
  // A job applied before this page opened shows a still check; one that
  // lands while it's open draws its check.
  const arrived = useRef(state.kind);
  const counted = useRef({ filled: 0, of: 0 });
  if (state.kind === "applying") counted.current = { filled: state.filled, of: state.of };
  const save = onSave && <Button size={size} icon={BookmarkSimple} iconFilled={saved} aria-pressed={saved}
    aria-label={saved ? "Saved. Remove from saved jobs" : "Save job"} onClick={onSave}>{saved ? "Saved" : "Save"}</Button>;
  const glyph = glyphSize(size);
  const shown = moving ? movingIcon(state, arrived.current !== "applied", glyph) : null;
  const still = shown ? null : icon(state, glyph);
  return <div className={styles.row} data-size={size} data-moving={moving || undefined} data-pending={pending || undefined} aria-busy={pending || undefined}>
    {moving
      ? save && <span className={styles.saveSlot} data-out={!hasSave(state) || undefined} inert={!hasSave(state)}><span className={styles.saveClip}>{save}</span></span>
      : hasSave(state) && save}
    <div ref={capsule} className={styles.capsule} data-pink={pink || undefined} data-quiet={state.kind === "apply" && !pink || undefined}
      data-anchored={anchored || undefined} style={share === null ? undefined : { "--_fill": share } as CSSProperties}>
      {/* Moving, the fill stays mounted on gray so it can fade out as a
          send lands; never under pink, where it would only be in the way. */}
      {moving ? !pink && <span className={styles.fill} data-on={share !== null || undefined} aria-hidden />
        : share !== null && <span className={styles.fill} aria-hidden />}
      <button type="button" className={styles.main} disabled={!live} aria-describedby={describedBy} onClick={live ? onPress : undefined}
        aria-label={moving && said.spoken !== said.drawn ? said.spoken : undefined}>
        {shown ? <Swap id={shown.id}>{shown.node && <span className={styles.icon}>{shown.node}</span>}</Swap>
          : still && <span className={styles.icon}>{still}</span>}
        {moving ? <Swap id={said.id}><span className={styles.label}>{said.drawn}</span></Swap>
          : <span className={styles.label}>{label}</span>}
      </button>
      {moving && (state.kind === "applying" || state.kind === "sending") && counted.current.of > 0
        && <span className={styles.count} data-out={state.kind === "sending" || undefined} aria-hidden>
          <Roll value={counted.current.filled} /> of {counted.current.of}
        </span>}
      {caret && <>
        <span className={styles.divider} aria-hidden />
        <Menu align="end" label="Ways to apply" trigger={<button type="button" className={styles.caret} aria-label="More ways to apply">
          <CaretDown size={16} weight="bold" aria-hidden />
        </button>}>
          <MenuItem icon={BotGlyph} onSelect={() => onPress?.()}>Apply for me</MenuItem>
          {onCheckFirst && <MenuItem icon={Eye} onSelect={onCheckFirst}>Check first</MenuItem>}
          <MenuItem icon={ArrowSquareOut} onSelect={onApplyMyself}>Apply myself</MenuItem>
        </Menu>
      </>}
    </div>
  </div>;
}
