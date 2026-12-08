import { useSyncExternalStore } from "react";
import { storage } from "../platform/storage";

/**
 * Kit parts being judged: each has today's look and the ways it could
 * change, side by side. Today's is on until another is picked in Kit →
 * Lists and menus, kept on this phone. When the owner picks, the pick
 * becomes the part's own look and its entry here goes.
 */
export const KIT_TRIALS = {
  groupLabel: {
    title: "The label above a group of rows",
    options: [
      { id: "today", label: "Today", detail: "Today: 13 Medium in dark gray, its number in a lighter gray beside it." },
      { id: "caption", label: "Caption", detail: "13 Regular in one light gray, the number in the same style after it; more room above than below." },
      { id: "row", label: "Row header", detail: "The row's own size in Medium ink, the number beside it in gray; twice the room above as below." },
      { id: "header", label: "Kit header", detail: "The header Today and Tracker use: 18, the number at the far right in the same size and colour." },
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
