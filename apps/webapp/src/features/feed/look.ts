const VISIT_GAP_MS = 30 * 60 * 1000;

export interface Look {
  since: number | null;
  seen: number;
}

export function recordLook(stored: Look | null, now: number): Look {
  if (!stored) return { since: null, seen: now };
  return { since: now - stored.seen > VISIT_GAP_MS ? stored.seen : stored.since, seen: now };
}
