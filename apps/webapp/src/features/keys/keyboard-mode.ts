/**
 * Keyboard mode, Matter's `kbd-nav` (docs/web-matter-audit-2026-11-30.md):
 * stepping through the list with J, K or the arrows puts `data-list-keys` on
 * the page, so the open row takes the brighter "keys" fill, hover is ignored
 * and the row's actions stay hidden. Moving the mouse ends it. CSS reads
 * `:root[data-list-keys]`.
 */
const STEP_KEYS = new Set(["j", "k", "ArrowUp", "ArrowDown"]);

/** Starts listening; call once from the shell. Returns the way to stop. */
export function installKeyboardMode(): () => void {
  const root = document.documentElement;
  const onKey = (event: KeyboardEvent) => {
    // Shift still steps (it picks as it goes); other modifiers are shortcuts.
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // Typing a J in a field isn't stepping.
    if ((event.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (STEP_KEYS.has(key)) root.dataset.listKeys = "";
  };
  const onMove = () => {
    if ("listKeys" in root.dataset) delete root.dataset.listKeys;
  };
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("mousemove", onMove, { passive: true });
  return () => {
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("mousemove", onMove);
    delete root.dataset.listKeys;
  };
}
