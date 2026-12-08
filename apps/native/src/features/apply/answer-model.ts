import { useSyncExternalStore } from "react";
import { storage } from "../../platform/storage";

/**
 * Claude Haiku answers each page instead of the rules and Jev
 * (docs/answer-models-2026-12-07.md). Off until the owner has tried it; the
 * server honours it for admins only. Kept on this phone.
 */
export type Answerer = "haiku";

const KEY = "kit-answer-model";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function setHaikuAnswers(on: boolean) {
  storage.set(KEY, on ? "haiku" : "rules");
  for (const listener of listeners) listener();
}

export function useAnswerer(): Answerer | undefined {
  return useSyncExternalStore(subscribe, () => storage.getString(KEY)) === "haiku" ? "haiku" : undefined;
}
