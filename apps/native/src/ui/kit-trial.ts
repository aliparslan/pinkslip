import { useSyncExternalStore } from "react";
import { storage } from "../platform/storage";

/**
 * Kit parts being judged: each has today's look and the ways it could
 * change, side by side. Today's is on until another is picked in Kit →
 * Lines and boxes, kept on this phone. When the owner picks, the pick
 * becomes the part's own value (a colour moves to
 * `packages/tokens/src/tokens.ts`) and its entry here goes.
 */
export const KIT_TRIALS = {
  pageRows: {
    title: "Lists on a page",
    options: [
      { id: "today", label: "Today", detail: "Today: rows in a card, a hairline between them." },
      { id: "bare", label: "No lines", detail: "The card stays and the lines go." },
      { id: "open", label: "No card", detail: "No card and no lines: rows sit on the page, on its margin." },
    ],
  },
  sheetRows: {
    title: "Menus in a sheet",
    options: [
      { id: "today", label: "Today", detail: "Today: a card inside the sheet, a rule between rows." },
      { id: "bare", label: "No lines", detail: "The card stays and the rules go." },
      { id: "open", label: "No card", detail: "No card and no rules: rows sit on the sheet itself, under its title." },
    ],
  },
  feedRows: {
    title: "Rows in a feed",
    options: [
      { id: "today", label: "Today", detail: "Today: a hairline under each row, from the text's edge." },
      { id: "none", label: "No lines", detail: "The logos and the room between rows do the dividing." },
    ],
  },
  caret: {
    title: "A row's caret",
    options: [
      { id: "today", label: "Today", detail: "Today: a thin caret, lighter than the words beside it." },
      { id: "mid", label: "1.75", detail: "A 1.75 line, the weight of the round check's ring." },
      { id: "bold", label: "2", detail: "A 2 line, as the sheet's back button draws its own." },
    ],
  },
  tick: {
    title: "Pick one or pick several",
    options: [
      { id: "today", label: "Today", detail: "Today: the same round check for both." },
      { id: "square", label: "Square", detail: "Pick several is a square box; pick one stays round." },
      { id: "dot", label: "Dot", detail: "Pick one is a ring with a dot; pick several keeps the round check." },
      { id: "both", label: "Both", detail: "Pick one is a ring with a dot and pick several a square box: told apart before a tap." },
    ],
  },
  letterTile: {
    title: "A company without a logo",
    options: [
      { id: "today", label: "Today", detail: "Today: a white tile with a gray letter." },
      { id: "ink", label: "Dark letter", detail: "The white tile, its letter in full ink." },
      { id: "gray", label: "Gray tile", detail: "A quiet tile of its own, so it never outshines a real logo." },
    ],
  },
} as const;

export type KitTrial = keyof typeof KIT_TRIALS;
export type KitTrialPick<T extends KitTrial> = (typeof KIT_TRIALS)[T]["options"][number]["id"];

const key = (id: KitTrial) => `kit-point-${id}`;
const picked = new Map<KitTrial, string>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** What's picked for a part; today's unless Kit says otherwise. */
export function kitTrial<T extends KitTrial>(id: T): KitTrialPick<T> {
  let pick = picked.get(id);
  if (pick === undefined) {
    const kept = storage.getString(key(id));
    pick = KIT_TRIALS[id].options.some((option) => option.id === kept) ? kept! : "today";
    picked.set(id, pick);
  }
  return pick as KitTrialPick<T>;
}

export function setKitTrial<T extends KitTrial>(id: T, pick: KitTrialPick<T>) {
  if (pick === "today") storage.remove(key(id));
  else storage.set(key(id), pick);
  picked.set(id, pick);
  for (const listener of listeners) listener();
}

export function useKitTrial<T extends KitTrial>(id: T): KitTrialPick<T> {
  return useSyncExternalStore(subscribe, () => kitTrial(id));
}

/** A caret's line, in points; today's is the icon's own for its size. */
export const CARET_LINE: Record<Exclude<KitTrialPick<"caret">, "today">, number> = { mid: 1.75, bold: 2 };

/** A row's height once nothing is drawn round it or between rows, on a page
 * and in a sheet: one pitch for every kind of row, since no line hides a
 * difference any more. */
export const OPEN_ROW = 48;
