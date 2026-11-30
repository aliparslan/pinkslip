import { useSyncExternalStore } from "react";

/** Whether the ⌘K palette is open; shared by the key and the host that draws it. */
let open = false;
const listeners = new Set<() => void>();

export function setPaletteOpen(next: boolean) {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export const togglePalette = () => setPaletteOpen(!open);

export function usePaletteOpen(): boolean {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => open, () => false);
}
