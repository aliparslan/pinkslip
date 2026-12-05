import type { CSSProperties } from "react";
import { ArrowClockwise, ArrowSquareOut, BookmarkSimple, CaretDown, Check, Clock, Eye } from "@phosphor-icons/react";
import type { ApplyState } from "@pinkslip/core/apply-state";
import { BotMark } from "./BotMark";
import { Button } from "./Button";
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

function icon(state: ApplyState) {
  if (WORKING.has(state.kind)) return <BotMark size={20} />;
  switch (state.kind) {
    case "apply": return isPink(state) ? <ArrowSquareOut size={20} aria-hidden /> : null;
    case "didntSend": return <ArrowClockwise size={20} aria-hidden />;
    case "sent": return <Clock size={20} aria-hidden />;
    case "applied": return <Check size={20} aria-hidden className={styles.good} />;
    default: return null;
  }
}

const BotGlyph = ({ size }: { size?: number }) => <BotMark size={size} />;

/**
 * The job page's one button, from the app's (apps/native/src/ui/ApplyButton.tsx):
 * it changes state instead of adding buttons. Pink only when the next move is
 * yours (Apply, Apply for me, Answer); everything Pinkslip is doing for you is
 * gray, and fills across as the form does. Save sits beside it until the job
 * is queued or applied, as in the app. Apply for me carries a caret with
 * Check first and Apply myself. Plain Apply opens the employer's site; it
 * once said so in its words, now just "Apply" (owner, 2026-12-05).
 */
export function ApplyButton({ state, saved, onSave, onPress, onApplyMyself, onCheckFirst, describedBy, size = "large", pending = false }: ApplyButtonProps) {
  const pink = isPink(state);
  const label = words(state);
  const share = filledShare(state);
  const live = state.kind === "apply" ? pink && Boolean(onPress) : Boolean(onPress);
  const caret = state.kind === "applyForMe" && onApplyMyself;
  return <div className={styles.row} data-size={size} data-pending={pending || undefined} aria-busy={pending || undefined}>
    {hasSave(state) && onSave && <Button size={size} icon={BookmarkSimple} iconFilled={saved} aria-pressed={saved}
      aria-label={saved ? "Saved. Remove from saved jobs" : "Save job"} onClick={onSave}>{saved ? "Saved" : "Save"}</Button>}
    <div className={styles.capsule} data-pink={pink || undefined} data-quiet={state.kind === "apply" && !pink || undefined}
      style={share === null ? undefined : { "--_fill": share } as CSSProperties}>
      {share !== null && <span className={styles.fill} aria-hidden />}
      <button type="button" className={styles.main} disabled={!live} aria-describedby={describedBy} onClick={live ? onPress : undefined}>
        {icon(state)}
        <span className={styles.label}>{label}</span>
      </button>
      {caret && <>
        <span className={styles.divider} aria-hidden />
        <Menu align="end" label="Ways to apply" trigger={<button type="button" className={styles.caret} aria-label="More ways to apply">
          <CaretDown size={16} aria-hidden />
        </button>}>
          <MenuItem icon={BotGlyph} onSelect={() => onPress?.()}>Apply for me</MenuItem>
          {onCheckFirst && <MenuItem icon={Eye} onSelect={onCheckFirst}>Check first</MenuItem>}
          <MenuItem icon={ArrowSquareOut} onSelect={onApplyMyself}>Apply myself</MenuItem>
        </Menu>
      </>}
    </div>
  </div>;
}
