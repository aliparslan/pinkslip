import { BookmarkSimple, Ghost } from "@phosphor-icons/react";
import styles from "./StageMark.module.css";

export type StageMarkKind = "saved" | "applied" | "assessment" | "interview" | "offer" | "closed" | "rejected" | "withdrawn" | "ghosted";

// On a 14-unit box. The ring's fill: a quarter, a half, three quarters.
const fills: Partial<Record<StageMarkKind, string>> = {
  applied: "M7 7V3.2A3.8 3.8 0 0 1 10.8 7Z",
  assessment: "M7 3.2A3.8 3.8 0 0 1 7 10.8Z",
  interview: "M7 7V3.2A3.8 3.8 0 1 1 3.2 7Z",
};

// Lines inside an ending's ring: Closed's dash, Rejected's ✕, Withdrawn's arrow back.
const lines: Partial<Record<StageMarkKind, string>> = {
  closed: "M4.5 7h5",
  rejected: "M5.1 5.1L8.9 8.9M8.9 5.1L5.1 8.9",
  withdrawn: "M9.3 7H4.8M6.6 5.2L4.8 7L6.6 8.8",
};

/** The app's icon line, 1.75 on a 24 box, on the mark's 14. */
const STROKE = (14 * 1.75) / 24;

/**
 * `StageMark` from the app's kit (apps/native/src/ui/StageMark.tsx):
 * Pinkslip's ring, which fills as an application advances: a quarter at
 * Applied, half at Assessment (amber), three quarters while interviewing
 * (blue), full at Offer (green). Saved is the bookmark, Ghosted the ghost;
 * the other endings are grey rings holding an ✕, an arrow back or a dash.
 * Decorative: the stage's name always sits beside it.
 */
export function StageMark({ stage, size = 14 }: { stage: StageMarkKind; size?: number }) {
  if (stage === "saved") return <BookmarkSimple className={styles.root} data-stage={stage} size={size} aria-hidden />;
  if (stage === "ghosted") return <Ghost className={styles.root} data-stage={stage} size={size} aria-hidden />;
  const fill = fills[stage];
  const line = lines[stage];
  return <svg className={styles.root} data-stage={stage} width={size} height={size} viewBox="0 0 14 14" aria-hidden>
    <circle cx={7} cy={7} r={5.5} fill="none" stroke="currentColor" strokeWidth={STROKE} />
    {fill && <path d={fill} fill="currentColor" />}
    {stage === "offer" && <circle cx={7} cy={7} r={3.8} fill="currentColor" />}
    {line && <path d={line} fill="none" stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" />}
  </svg>;
}
