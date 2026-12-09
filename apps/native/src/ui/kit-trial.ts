import { useSyncExternalStore } from "react";
import { storage } from "../platform/storage";

/**
 * Kit parts being judged: each has today's look and the ways it could
 * change, side by side. Today's is on until another is picked in Kit →
 * Lists and menus, kept on this phone. When the owner picks, the pick
 * becomes the part's own look and its entry here goes.
 */
export const KIT_TRIALS = {
  headerCount: {
    title: "A section header's number and caret",
    options: [
      { id: "today", label: "Far right", detail: "Today: the number and the caret at the row's far end, in the header's own ink." },
      { id: "beside", label: "Beside", detail: "The number in gray right after the words, then the caret: one thing to read, not two ends of a row." },
    ],
  },
  groupCount: {
    title: "The number beside a group's label",
    options: [
      { id: "today", label: "Beside", detail: "Today: the number right after the words, the same size, in gray." },
      { id: "badge", label: "Badge", detail: "A small gray pill after the words, the way a tab or an inbox counts." },
      { id: "far", label: "Far right", detail: "At the row's far end in gray, where a list app puts a count." },
      { id: "none", label: "None", detail: "No number: the rows under the label are the count." },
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
