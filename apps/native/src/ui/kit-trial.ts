import { useSyncExternalStore } from "react";
import { storage } from "../platform/storage";

/**
 * The Dec 8 kit points: six things about parts every screen uses, each with
 * today's look and the ways it could change, side by side. Today's is on
 * until another is picked in Kit → Kit points, kept on this phone. When the
 * owner picks, the pick becomes the part's own value (a colour moves to
 * `packages/tokens/src/tokens.ts`) and its entry here goes.
 */
export const KIT_TRIALS = {
  sheetTitle: {
    title: "Sheet title",
    options: [
      { id: "today", label: "28", detail: "Today: the size of a screen's own title, one step under the page's 34." },
      { id: "title2", label: "22", detail: "A heading one step down, two under the page's title." },
      { id: "section", label: "18", detail: "The size of a section's name on a page." },
      { id: "bar", label: "17 mid", detail: "As the system's sheets: body in Medium, centred under the grab bar." },
    ],
  },
  sheetTop: {
    title: "Room above a sheet's first line",
    options: [
      { id: "today", label: "24", detail: "Today: the first line starts 24 from the sheet's top, 11 under the grab bar." },
      { id: "32", label: "32", detail: "19 under the grab bar." },
      { id: "40", label: "40", detail: "27 under the grab bar, and the depth of the sheet's corner." },
    ],
  },
  secondaryFill: {
    title: "Gray button",
    options: [
      { id: "today", label: "5.5%", detail: "Today: ink at 5.5% in light, one step off the sheet in dark." },
      { id: "9", label: "9%", detail: "Ink at 9% in light, a step lighter in dark." },
      { id: "12", label: "12%", detail: "Ink at 12% in light, two steps lighter in dark. About the system's gray button." },
    ],
  },
  logoEdge: {
    title: "Logo tile edge",
    options: [
      { id: "today", label: "Today", detail: "White tiles and full squares get a hairline; a coloured letter tile gets none." },
      { id: "even", label: "Every tile", detail: "The same hairline over every tile, in both themes." },
      { id: "ring", label: "Two lines", detail: "A stronger hairline, and in dark a dark line inside it, so a white tile has an edge too." },
    ],
  },
  dividerEnd: {
    title: "Lines in a gray card",
    options: [
      { id: "today", label: "Both ends", detail: "Today: a line stops 16 short of the card's right edge as well as its left." },
      { id: "leading", label: "Left only", detail: "As the system's lists: inset on the left, running to the right edge." },
    ],
  },
  lastLine: {
    title: "A paragraph's last line",
    options: [
      { id: "today", label: "Today", detail: "The system's line breaking, which can leave one word alone." },
      { id: "bound", label: "Two words", detail: "The last two words stay together, so the last line is never one word." },
    ],
  },
} as const;

export type KitTrial = keyof typeof KIT_TRIALS;
export type KitTrialPick<T extends KitTrial> = (typeof KIT_TRIALS)[T]["options"][number]["id"];

const key = (id: KitTrial) => `kit-point-${id}`;
const picked = new Map<KitTrial, string>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** What's picked for a point; today's unless Kit says otherwise. Read once
 * from the phone and kept, so a part that draws a thousand times (Text) can
 * ask without a subscription. */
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

/** The gray button's candidates, by theme. Today's is the `fill` token. */
export const SECONDARY_FILL: Record<Exclude<KitTrialPick<"secondaryFill">, "today">, { light: string; dark: string }> = {
  "9": { light: "rgba(17, 17, 20, 0.09)", dark: "#2d2d31" },
  "12": { light: "rgba(17, 17, 20, 0.12)", dark: "#37373b" },
};

/** The logo edge's candidates, by theme: the line over the tile, and for
 * `ring` in dark a dark line just inside it. */
export const LOGO_EDGE: Record<Exclude<KitTrialPick<"logoEdge">, "today">, { light: string; dark: string; darkInner?: string }> = {
  even: { light: "rgba(0, 0, 0, 0.1)", dark: "rgba(255, 255, 255, 0.14)" },
  ring: { light: "rgba(0, 0, 0, 0.14)", dark: "rgba(255, 255, 255, 0.24)", darkInner: "rgba(0, 0, 0, 0.18)" },
};

/** Room above a sheet's first line. */
export const SHEET_TOP: Record<KitTrialPick<"sheetTop">, number> = { today: 24, "32": 32, "40": 40 };
