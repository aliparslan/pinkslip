import { useSyncExternalStore } from "react";
import { storage } from "../platform/storage";

/**
 * Kit parts being judged: each has today's look and the ways it could
 * change, side by side. Today's is on until another is picked in Kit →
 * Lists and menus, kept on this phone. When the owner picks, the pick
 * becomes the part's own look and its entry here goes.
 */
export const KIT_TRIALS = {
  tabTitle: {
    title: "A tab's name at the top of its screen",
    options: [
      { id: "today", label: "Large", detail: "Today: the name at 34 on a line of its own, under a row kept for the tab's button." },
      { id: "line", label: "One line", detail: "The name at 28 on the same line as the tab's button. The empty row above it goes." },
      { id: "small", label: "Small", detail: "The name at 22 on the same line as the tab's button: a label for the screen, not a headline." },
      { id: "centre", label: "Centred", detail: "The name at 17 in the middle of the bar, as a pushed page's title sits on an iPhone." },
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
