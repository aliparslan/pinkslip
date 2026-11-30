import { useSyncExternalStore } from "react";

/**
 * Whether Jobs' list pane is searching (owner, 2026-11-29, after Matter):
 * search is its own mode, opened from the rail's Search or "/", and the
 * list's toolbar becomes the search field until it's closed. Kept here so
 * the rail (in the shell) and the list (in the split) share it.
 */
let open = false;
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };

export function setSearching(next: boolean) {
  if (open === next) return;
  open = next;
  emit();
}

export function useSearching(): boolean {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => open, () => false);
}
