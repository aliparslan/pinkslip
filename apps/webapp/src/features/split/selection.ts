import { createContext, useCallback, useContext, useMemo, useState } from "react";

/**
 * Several jobs picked in the Jobs list (task 2, part B of
 * docs/web-people-and-tasks-2026-11-12.md). The open job is always one of
 * them; Shift with the arrows or J and K reaches down or up from it as in
 * Mail, and a modified click adds or drops a row. With one job, nothing is
 * picked and the page is as it was.
 */
export interface Selection {
  /** The picked jobs in list order; empty unless two or more. */
  ids: readonly string[];
  has: (id: string) => boolean;
  /** Whether a modified click can pick: a job is open beside the list. */
  available: boolean;
  /** Adds or drops one row. */
  toggle: (id: string) => void;
  /** Everything from the open job to this row. */
  reach: (id: string) => void;
  /** Moves the far end one row down (1) or up (-1) from the open job. */
  extend: (step: 1 | -1) => void;
  clear: () => void;
  /** X: marks the open job as picked, or drops the marks (⌘A and Shift reach on from it). */
  mark: () => void;
  /** ⌘A: every loaded job. */
  all: () => void;
}

const none: Selection = { ids: [], has: () => false, available: false, toggle: () => undefined, reach: () => undefined, extend: () => undefined, clear: () => undefined, mark: () => undefined, all: () => undefined };

export const SelectionContext = createContext<Selection>(none);
export const useSelection = () => useContext(SelectionContext);

interface Picks {
  /** The open job these were made from; another job opening drops them. */
  from: string | undefined;
  /** The far end of the range from the open job. */
  cursor: string | null;
  /** Rows added by clicks, outside the range. */
  extras: readonly string[];
  /** The open job picked by X while it's still the only one. */
  marked: boolean;
}

const empty = (from: string | undefined): Picks => ({ from, cursor: null, extras: [], marked: false });

export function useSelectionState({ order, openId, enabled }: { order: readonly string[]; openId: string | undefined; enabled: boolean }): Selection {
  const [stored, setStored] = useState<Picks>(empty(openId));
  const picks = stored.from === openId ? stored : empty(openId);
  const live = enabled && openId !== undefined;

  const ids = useMemo(() => {
    if (!live || openId === undefined) return [];
    const open = order.indexOf(openId);
    if (open < 0) return [];
    const picked = new Set<string>(picks.extras);
    const far = picks.cursor ? order.indexOf(picks.cursor) : -1;
    if (far >= 0) for (let at = Math.min(open, far); at <= Math.max(open, far); at += 1) picked.add(order[at]!);
    if (picked.size > 0) picked.add(openId);
    const inOrder = order.filter((id) => picked.has(id));
    return inOrder.length >= 2 ? inOrder : [];
  }, [live, order, openId, picks]);

  const set = useCallback((next: Omit<Picks, "from" | "marked"> & { marked?: boolean }) => setStored({ from: openId, marked: false, ...next }), [openId]);
  const clear = useCallback(() => set({ cursor: null, extras: [] }), [set]);
  const mark = useCallback(() => {
    if (!live) return;
    // With others picked X lets go of them all; alone it flips the open job's mark.
    if (ids.length >= 2) set({ cursor: null, extras: [] });
    else set({ cursor: null, extras: [], marked: !picks.marked });
  }, [live, ids, picks.marked, set]);
  const all = useCallback(() => {
    if (live && openId !== undefined) set({ cursor: null, extras: order.filter((id) => id !== openId) });
  }, [live, openId, order, set]);

  const toggle = useCallback((id: string) => {
    if (!live || openId === undefined || id === openId) return;
    // Turns the range into plain picks, so any one of them can be dropped.
    const picked = new Set(ids);
    if (picked.has(id)) picked.delete(id);
    else picked.add(id);
    picked.delete(openId);
    set({ cursor: null, extras: [...picked] });
  }, [live, ids, openId, set]);

  const reach = useCallback((id: string) => { if (live) set({ cursor: id, extras: [] }); }, [live, set]);

  const extend = useCallback((step: 1 | -1) => {
    if (!live || openId === undefined) return;
    const from = order.indexOf(picks.cursor ?? openId);
    if (from < 0) return;
    const to = Math.min(Math.max(from + step, 0), order.length - 1);
    set({ cursor: order[to]!, extras: picks.extras, marked: picks.marked });
  }, [live, order, picks, openId, set]);

  const marked = live && picks.marked && ids.length < 2;
  return useMemo(() => ({ ids, has: (id: string) => ids.includes(id) || (marked && id === openId), available: live, toggle, reach, extend, clear, mark, all }),
    [ids, live, marked, openId, toggle, reach, extend, clear, mark, all]);
}
