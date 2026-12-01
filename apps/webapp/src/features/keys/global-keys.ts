export type Place = "today" | "jobs" | "tracker" | "companies" | "profile" | "settings";

export interface GlobalKeyHandlers {
  palette: () => void;
  go: (place: Place) => void;
  shortcuts: () => void;
  search: () => void;
}

const SEQUENCE_MS = 1000;
// G then one of these; Settings has ⌘, instead.
const places = { d: "today", j: "jobs", t: "tracker", c: "companies", p: "profile" } as const;

/** A field, menu or dialog has the keyboard: single keys are its own. */
export const holdsKeys = (target: EventTarget | null) =>
  Boolean((target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=menu], [role=dialog], [role=alertdialog]"));

/**
 * The site-wide keys (owner, 2026-11-30, after Matter): ⌘K, ⌘, "?" and "/" (Search), and
 * G then D, J, T, C or P to go to Today, Jobs, Tracker, Companies or Profile. ⌘ keys work anywhere; the
 * single keys wait for no field to have focus. Runs in capture so G's second
 * key doesn't also step the job list. Returns the way to take it off.
 */
export function installGlobalKeys(handlers: () => GlobalKeyHandlers): () => void {
  let pendingUntil = 0;
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const take = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    if ((event.metaKey || event.ctrlKey) && !event.altKey) {
      if (key === "k" && !event.shiftKey) { take(); handlers().palette(); }
      else if (key === ",") { take(); handlers().go("settings"); }
      return;
    }
    const waiting = pendingUntil > Date.now();
    pendingUntil = 0;
    if (event.altKey || holdsKeys(event.target)) return;
    if (key === "?") { take(); handlers().shortcuts(); return; }
    if (key === "/") { take(); handlers().search(); return; }
    if (event.shiftKey) return;
    if (waiting && key in places) { take(); handlers().go(places[key as keyof typeof places]); return; }
    if (key === "g") pendingUntil = Date.now() + SEQUENCE_MS;
  };
  window.addEventListener("keydown", onKey, true);
  return () => window.removeEventListener("keydown", onKey, true);
}
