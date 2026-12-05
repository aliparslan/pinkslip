import { createIsomorphicFn } from "@tanstack/react-start";

/** The browser's last layout, kept in a cookie so the server draws the same
 * one on the next load (features/split/media.ts). */
export const SPLIT_COOKIE = "ps_split";

/** Jobs' "Get jobs that fit you" was dismissed (features/feed/Feed.tsx). A
 * cookie, so the server leaves it out too. */
export const SETUP_DISMISSED_COOKIE = "ps_setup_dismissed";

export interface RequestHints {
  /** The window was wide enough for the list beside a job. */
  split: boolean;
  /** "Get jobs that fit you" was dismissed. */
  setupDismissed: boolean;
  /** The server drew the page with the visitor's session (routes/__root.tsx),
   * so the browser's first render may use it too. */
  sessionDrawn?: boolean;
}

/** What the server can tell about the visitor before drawing, from cookies
 * the browser keeps: their last layout, and what they've dismissed. Read on
 * the server only; the browser has the real values. */
export const readRequestHints = createIsomorphicFn()
  .server(async (): Promise<RequestHints> => {
    const { getCookie } = await import("@tanstack/react-start/server");
    return { split: getCookie(SPLIT_COOKIE) === "1", setupDismissed: getCookie(SETUP_DISMISSED_COOKIE) === "1" };
  })
  .client(async (): Promise<RequestHints> => ({ split: false, setupDismissed: false }));

/** The query cache entry the server fills with these (routes/__root.tsx),
 * handed to the browser with the page. */
export const REQUEST_HINTS_KEY = ["request-hints"] as const;

/** The end-to-end tests fake the API in the browser only, so their server
 * draws every page signed out, as before (playwright.config.ts). */
export const SERVER_RENDERS_SIGNED_OUT = import.meta.env.VITE_SERVER_RENDERS_SIGNED_OUT === "1";
