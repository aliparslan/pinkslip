import { useSyncExternalStore } from "react";
import { storage } from "../platform/storage";

/**
 * Kit parts being judged: each has today's look and the ways it could
 * change, side by side. Today's is on until another is picked in Kit →
 * Lists and menus, kept on this phone. When the owner picks, the pick
 * becomes the part's own look and its entry here goes.
 */
export const KIT_TRIALS = {
  topEdge: {
    title: "The top of a tab, once it scrolls",
    options: [
      { id: "today", label: "Blur", detail: "Today: iOS's thin material behind the clock, fading in on a timer once anything is under it. It lifts to gray on the dark page." },
      { id: "fade", label: "Fade", detail: "No material: rows dissolve into the page's own colour over a long tail as they go under the clock, and the tab's name arrives with the scroll, not on a timer." },
    ],
  },
  pinnedName: {
    title: "A tab's name, once it scrolls",
    options: [
      { id: "today", label: "Left", detail: "Today: the big name scrolls away and a small one fades in under the clock, on the page's left margin." },
      { id: "centre", label: "Centred", detail: "The same, with the small name in the middle of the bar, as an iPhone's own bars have it." },
      { id: "shrink", label: "Shrinks", detail: "One name: it rides up with the page, stops under the clock and shrinks from 28 to 17 as you scroll." },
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
