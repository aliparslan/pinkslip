import { ArrowSquareOut, BookmarkSimple, Check } from "@phosphor-icons/react";
import { Button } from "./Button";
import styles from "./ApplyButton.module.css";

/** Where an application stands, as the job page's one button shows it. The
 * website's subset of the app's (`apps/native/src/ui/apply-state.ts`); Apply
 * for me's states come with task 2. */
export type ApplyState =
  /** You apply on the employer's site. */
  | { kind: "apply"; company: string; closed?: boolean; noLink?: boolean }
  | { kind: "applied"; date: string | null }
  /** Later stages: where it stands. */
  | { kind: "stage"; label: string };

export interface ApplyButtonProps {
  state: ApplyState;
  saved: boolean;
  /** Absent when there's no account to save to. */
  onSave?: () => void;
  onPress?: () => void;
  describedBy?: string;
}

function words(state: ApplyState): string {
  switch (state.kind) {
    case "apply":
      if (state.closed) return "Listing closed";
      if (state.noLink) return "Link unavailable";
      return `Apply on ${state.company}’s site`;
    case "applied": return state.date ? `Applied ${state.date}` : "Applied";
    case "stage": return state.label;
  }
}

/**
 * The job page's one button, from the app's (apps/native/src/ui/ApplyButton.tsx):
 * it changes state instead of adding buttons. Pink only when the next move
 * is yours; done is gray. Save sits beside it until the job is applied, as
 * in the app. On the website Apply says where it goes, since it leaves
 * Pinkslip for the employer's site (owner, 2026-11-13).
 */
export function ApplyButton({ state, saved, onSave, onPress, describedBy }: ApplyButtonProps) {
  const open = state.kind === "apply" && !state.closed && !state.noLink;
  return <div className={styles.row}>
    {state.kind === "apply" && onSave && <Button icon={BookmarkSimple} iconFilled={saved} aria-pressed={saved}
      aria-label={saved ? "Saved. Remove from saved jobs" : "Save job"} onClick={onSave}>{saved ? "Saved" : "Save"}</Button>}
    <Button variant={open ? "primary" : "secondary"} fullWidth icon={open ? ArrowSquareOut : state.kind === "applied" ? Check : undefined}
      iconAfter={open} disabled={!open} aria-describedby={describedBy} onClick={open ? onPress : undefined}>{words(state)}</Button>
  </div>;
}
