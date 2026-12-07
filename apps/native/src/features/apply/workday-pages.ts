import { useSession } from "@pinkslip/data";
import { useSyncExternalStore } from "react";
import { storage } from "../../platform/storage";

/**
 * Filling Workday page by page, dropdowns included. On for admins so the
 * owner's phone runs it (owner, 2026-12-07); off for everyone else until a
 * real application has gone through. Kit's switch overrides it, kept on this
 * phone.
 */
const KEY = "kit-workday-pages";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function setWorkdayPages(on: boolean) {
  storage.set(KEY, on ? "on" : "off");
  for (const listener of listeners) listener();
}

/** What the phone's switch says, or the default when it was never touched. */
function workdayPagesOn(stored: string | undefined, admin: boolean): boolean {
  return stored === "on" || (stored !== "off" && admin);
}

export function useWorkdayPages(): boolean {
  const admin = Boolean(useSession().data?.me?.is_admin);
  const stored = useSyncExternalStore(subscribe, () => storage.getString(KEY));
  return workdayPagesOn(stored, admin);
}
