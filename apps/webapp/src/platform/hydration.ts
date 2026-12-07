import { useSyncExternalStore } from "react";

const subscribeNever = () => () => undefined;

/**
 * The time zone dates render in: the server's ("UTC") on the server and while
 * the page hydrates, so both draw the same text, then the visitor's own. A
 * date drawn in the visitor's zone from the start read a day apart from the
 * server's in US evenings and threw React #418 (Dec 2026).
 */
export function useRenderTimeZone(): string | undefined {
  return useSyncExternalStore(subscribeNever, () => true, () => false) ? undefined : "UTC";
}
