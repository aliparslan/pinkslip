import type { Application, ApplicationStage } from "@pinkslip/core/api";
import { plainText } from "@pinkslip/core/job-facts";

/**
 * Tracker's words and orders, as the app says them
 * (apps/native/src/features/redesign/tracker-facts.ts): the six stage groups
 * in the order an application moves, and the endings' own names.
 */
export type StageGroup = "saved" | "applied" | "assessment" | "interview" | "offer" | "closed";

export const STAGE_GROUPS: readonly StageGroup[] = ["saved", "applied", "assessment", "interview", "offer", "closed"];

export const stageGroupLabels: Record<StageGroup, string> = {
  saved: "Saved",
  applied: "Applied",
  assessment: "Assessment",
  interview: "Interviewing",
  offer: "Offer",
  closed: "Closed",
};

export const isStageGroup = (value: unknown): value is StageGroup => STAGE_GROUPS.includes(value as StageGroup);

export function groupOf(stage: ApplicationStage): StageGroup {
  return stage === "rejected" || stage === "withdrawn" || stage === "ghosted" ? "closed" : stage;
}

/** What the Stage column says: the group, or for Closed how it ended. */
export const stageLabel = (stage: ApplicationStage): string =>
  stage === "rejected" ? "Rejected" : stage === "withdrawn" ? "Withdrawn" : stage === "ghosted" ? "Ghosted" : stageGroupLabels[groupOf(stage)];

/** The stages Move to offers, with the app's words. */
export const MOVE_TO: readonly { stage: ApplicationStage; label: string }[] = [
  { stage: "saved", label: "Saved" },
  { stage: "applied", label: "Applied" },
  { stage: "assessment", label: "Assessment" },
  { stage: "interview", label: "Interviewing" },
  { stage: "offer", label: "Offer" },
  { stage: "rejected", label: "Rejected" },
  { stage: "withdrawn", label: "Withdrawn" },
  { stage: "ghosted", label: "Ghosted" },
];

export const companyName = (application: Application) => plainText(application.company_name);
export const jobTitle = (application: Application) => plainText(application.title);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long since it moved, in one short word: now, 12m, 9h, 3d, 5w, 4mo. */
export function movedAge(iso: string, now = Date.now()): string {
  const ms = Math.max(0, now - Date.parse(iso));
  if (ms < MINUTE) return "now";
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)}m`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h`;
  if (ms < 14 * DAY) return `${Math.floor(ms / DAY)}d`;
  if (ms < 60 * DAY) return `${Math.floor(ms / (7 * DAY))}w`;
  if (ms < 365 * DAY) return `${Math.floor(ms / (30 * DAY))}mo`;
  return `${Math.floor(ms / (365 * DAY))}y`;
}

/** "Oct 2", with the year when it isn't this one. */
export function shortDate(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

const DAY_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A stage date as a local date: a calendar day is that day where you are. */
export function stageDateValue(value: string): Date {
  const day = DAY_ONLY.exec(value);
  return day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(value);
}

const nextWords: Partial<Record<ApplicationStage, string>> = {
  applied: "Hear back",
  assessment: "Assessment due",
  interview: "Interview",
  offer: "Reply to offer",
};

/** The next step: its label and date; nothing when the stage has none to wait on. */
export function nextStep(application: Application, now = new Date()): { label: string; date: string; at: number } | null {
  const label = nextWords[application.stage];
  if (!label || !application.stage_date) return null;
  const at = stageDateValue(application.stage_date);
  return { label, date: shortDate(at.toISOString(), now), at: at.getTime() };
}

export type SortKey = "company" | "role" | "stage" | "moved" | "next" | "applied";
export type SortDirection = "asc" | "desc";

/** Dates start with the newest (the soonest for the next step); words from A. */
export const firstDirection = (key: SortKey): SortDirection => (key === "moved" || key === "applied" ? "desc" : "asc");

const endingRank = { rejected: 0, withdrawn: 1, ghosted: 2 } as const;
const stageRank = (stage: ApplicationStage) =>
  STAGE_GROUPS.indexOf(groupOf(stage)) * 10 + (stage in endingRank ? endingRank[stage as keyof typeof endingRank] : 0);

/** Sorts a copy. Empty dates always come last, whichever way it runs. */
export function sortApplications(list: readonly Application[], key: SortKey, direction: SortDirection): Application[] {
  const sign = direction === "asc" ? 1 : -1;
  const value = (application: Application): string | number | null => {
    switch (key) {
      case "company": return companyName(application).toLowerCase();
      case "role": return jobTitle(application).toLowerCase();
      case "stage": return stageRank(application.stage);
      case "moved": return Date.parse(application.stage_changed_at);
      case "applied": return application.applied_at ? Date.parse(application.applied_at) : null;
      case "next": return nextStep(application)?.at ?? null;
    }
  };
  return [...list].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const order = typeof x === "string" && typeof y === "string" ? x.localeCompare(y) : Number(x) - Number(y);
    // Ties fall back to the latest move, so the order is steady.
    return order !== 0 ? sign * order : Date.parse(b.stage_changed_at) - Date.parse(a.stage_changed_at);
  });
}
