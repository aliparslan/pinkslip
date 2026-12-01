import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * What the ⌘K palette can do with the page you're on. A screen hands over
 * the same functions its buttons call (`useProvideCommands`); the palette
 * reads them when it opens, so nothing here re-renders the screen.
 */
export interface Action {
  label: string;
  run: () => void;
}

/** The open job. A missing action is one this job or person can't do. */
export interface JobCommands {
  company: string;
  apply?: () => void;
  save?: Action;
  notInterested?: () => void;
  openPosting?: () => void;
  share: () => void;
}

/** Two or more picked jobs (the selection view). */
export interface PickedCommands {
  count: number;
  apply?: Action;
  save?: Action;
  notInterested?: () => void;
  clear: () => void;
}

/** Applications picked in Tracker's table. */
export interface TrackerCommands {
  count: number;
  /** The stages Move to offers; running one moves every picked application. */
  moveTo: readonly { label: string; run: () => void }[];
  remove: () => void;
  clear: () => void;
}

interface Slots {
  job: JobCommands;
  picked: PickedCommands;
  tracker: TrackerCommands;
}
type Slot = keyof Slots;

const providers: { [S in Slot]: Array<() => Slots[S]> } = { job: [], picked: [], tracker: [] };
const listeners = new Set<() => void>();
let version = 0;
const emit = () => { version += 1; for (const listener of listeners) listener(); };

/** Offers a screen's commands while it's mounted; the latest render's values are read. */
export function useProvideCommands<S extends Slot>(slot: S, value: Slots[S] | null) {
  const latest = useRef(value);
  latest.current = value;
  const present = value !== null;
  useEffect(() => {
    if (!present) return;
    const read = () => latest.current as Slots[S];
    (providers[slot] as Array<() => Slots[S]>).push(read);
    emit();
    return () => {
      const list = providers[slot] as Array<() => Slots[S]>;
      list.splice(list.indexOf(read), 1);
      emit();
    };
  }, [slot, present]);
}

/** The slot's current commands, if a screen offers any. */
export function useCommandSlot<S extends Slot>(slot: S): Slots[S] | undefined {
  useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => version, () => 0);
  return (providers[slot] as Array<() => Slots[S]>).at(-1)?.();
}
