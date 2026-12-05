import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SPLIT_COOKIE } from "../../platform/request-hints";

/** Wide enough for a job list beside the open job. Matches `Split.module.css`. */
export const SPLIT_QUERY = "(min-width: 1100px)";

/** The query cache entry the server fills with the visitor's last layout
 * (routes/__root.tsx), handed to the browser with the page. */
export const SPLIT_HINT_KEY = ["request-hint", "split"] as const;

const subscribe = (query: string) => (onChange: () => void) => {
  const list = window.matchMedia(query);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
};

const subscribeSplit = subscribe(SPLIT_QUERY);

/** Whether a media query matches. False on the server and during hydration,
 * so the first browser render matches the server's. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(subscribe(query), () => window.matchMedia(query).matches, () => false);
}

/** Whether the list sits beside the open job. The server can't measure the
 * window, so it draws the layout this browser last had (a cookie), and the
 * browser's first frame agrees; then the real width takes over. Usually
 * they match, so nothing moves (owner, 2026-12-05). */
export function useWideLayout(): boolean {
  const hint = useQueryClient().getQueryData<boolean>(SPLIT_HINT_KEY) ?? false;
  const wide = useSyncExternalStore(subscribeSplit, () => window.matchMedia(SPLIT_QUERY).matches, () => hint);
  // Keep the cookie current for the next load.
  useEffect(() => {
    try {
      document.cookie = `${SPLIT_COOKIE}=${wide ? "1" : "0"}; Path=/; Max-Age=31536000; SameSite=Lax`;
    } catch { /* the next load guesses narrow */ }
  }, [wide]);
  return wide;
}
