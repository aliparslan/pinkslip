import { useEffect, useRef, useSyncExternalStore } from "react";

export interface Action {
  label: string;
  run: () => void;
}

export interface JobCommands {
  company: string;
  apply?: () => void;
  save?: Action;
  notInterested?: () => void;
  openPosting?: () => void;
  share: () => void;
}

export interface PickedCommands {
  count: number;
  apply?: Action;
  save?: Action;
  notInterested?: () => void;
  clear: () => void;
}

export interface TrackerCommands {
  count: number;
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

export function useCommandSlot<S extends Slot>(slot: S): Slots[S] | undefined {
  useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => version, () => 0);
  return (providers[slot] as Array<() => Slots[S]>).at(-1)?.();
}
