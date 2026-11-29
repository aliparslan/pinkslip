/** Away this long, coming back is a new visit. */
const VISIT_GAP_MS = 30 * 60 * 1000;

export interface Look {
  /** Where this visit's "new since" starts; null on a first visit. */
  since: number | null;
  /** When Jobs was last on screen. */
  seen: number;
}

/** Jobs is on screen now. Returns where this visit's "new since" starts: the
 * last time it was on screen before a gap long enough to be a new visit. */
export function recordLook(stored: Look | null, now: number): Look {
  if (!stored) return { since: null, seen: now };
  return { since: now - stored.seen > VISIT_GAP_MS ? stored.seen : stored.since, seen: now };
}
