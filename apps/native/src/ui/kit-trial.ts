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
  fadeSolid: {
    title: "The fade under a pinned name: where it starts",
    options: [
      { id: "high", label: "36", detail: "Solid only behind the name's own row. Rows begin to show beside the lower edge of the tab's button." },
      { id: "today", label: "46", detail: "Today: solid to 6 points under the tab's button, so nothing readable touches it." },
      { id: "low", label: "56", detail: "Solid 16 points under the tab's button: a clear band before any row shows." },
    ],
  },
  fadeLength: {
    title: "The fade: how far it runs",
    options: [
      { id: "16", label: "16", detail: "Under one line of text: a row is cut quickly." },
      { id: "24", label: "24", detail: "About one line of text." },
      { id: "today", label: "32", detail: "Today: a line and a half." },
      { id: "48", label: "48", detail: "Two lines: more of a row is dimmed at once." },
      { id: "64", label: "64", detail: "Most of a row is dimmed at once." },
    ],
  },
  fadeCurve: {
    title: "The fade: where it does its covering",
    options: [
      { id: "today", label: "Late", detail: "Today: text stays readable through most of the fade and is covered quickly at the top." },
      { id: "even", label: "Even", detail: "Covered at a steady rate from bottom to top." },
      { id: "smooth", label: "Smooth", detail: "Eases in at the bottom and out at the top, with most of the covering in the middle." },
      { id: "early", label: "Early", detail: "Text dims soon after it enters and is nearly gone well before the top." },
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
