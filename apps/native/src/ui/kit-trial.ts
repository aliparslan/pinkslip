import { useSyncExternalStore } from "react";
import { storage } from "../platform/storage";

/**
 * Kit parts being judged: each has today's look and the ways it could
 * change, side by side. Today's is on until another is picked in Kit →
 * Lists and menus, kept on this phone; `?fadeCurve=early` on a Kit link
 * picks one too (`useKitTrialLinks`). When the owner picks, the pick
 * becomes the part's own look and its entry here goes.
 */
export const KIT_TRIALS = {
  tabTop: {
    title: "the top of a tab (Tracker only, to try it)",
    options: [
      { id: "today", label: "Ours", detail: "Today: the page's colour fades over the rows, set by the fade settings under this." },
      { id: "system", label: "iOS's bar", detail: "The iPhone's own bar over the list: its blur and dimming, as Settings has them, and its glass button. The name, its size and its place stay the kit's." },
    ],
  },
  fadeBegin: {
    title: "where a row begins to dim under a pinned name",
    options: [
      { id: "today", label: "42", detail: "Today: about half a row under the bar. Apple's begins at 46." },
      { id: "60", label: "60", detail: "Most of a row under the bar." },
      { id: "80", label: "80", detail: "A whole row under the bar." },
      { id: "100", label: "100", detail: "A row and a bit: the first row under the bar is always a little dimmed." },
    ],
  },
  fadeLength: {
    title: "how far the dimming runs",
    options: [
      { id: "today", label: "32", detail: "Today: a line and a half, then the page's colour is solid." },
      { id: "64", label: "64", detail: "Three lines." },
      { id: "84", label: "84", detail: "A whole row: what Apple's runs." },
      { id: "110", label: "110", detail: "Past the bar and into the clock's row." },
      { id: "140", label: "140", detail: "From well under the bar to the top of the screen." },
    ],
  },
  fadeCurve: {
    title: "where along the fade the covering happens",
    options: [
      { id: "today", label: "Late", detail: "Today: text stays readable through most of the fade and is covered quickly at the top." },
      { id: "even", label: "Even", detail: "Covered at a steady rate from bottom to top." },
      { id: "smooth", label: "Smooth", detail: "Eases in at the bottom and out at the top, as Apple's does." },
      { id: "early", label: "Early", detail: "Text dims soon after it enters and is nearly gone well before the top." },
    ],
  },
} as const;

/** Whole fades to start from: a pick for each of its settings. */
export const FADE_STARTS = [
  { id: "today", label: "Today", picks: { fadeBegin: "today", fadeLength: "today", fadeCurve: "today" } },
  { id: "long", label: "Long", picks: { fadeBegin: "80", fadeLength: "84", fadeCurve: "smooth" } },
  { id: "longer", label: "Longer", picks: { fadeBegin: "80", fadeLength: "110", fadeCurve: "smooth" } },
  { id: "longest", label: "Longest", picks: { fadeBegin: "100", fadeLength: "140", fadeCurve: "smooth" } },
] as const satisfies readonly { id: string; label: string; picks: { [T in FadeTrial]: KitTrialPick<T> } }[];

export type KitTrial = keyof typeof KIT_TRIALS;
/** The fade's own settings, which a whole fade sets together. */
export type FadeTrial = "fadeBegin" | "fadeLength" | "fadeCurve";
export const FADE_TRIALS: readonly FadeTrial[] = ["fadeBegin", "fadeLength", "fadeCurve"];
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
