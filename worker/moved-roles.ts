import type { JobListing } from "./adapters/types";

/**
 * A company that moves to another board (from YC's pages to its own Ashby
 * board, say) lists the same roles under new IDs. Matched by ID alone, every
 * stored role from the old board went missing and closed, and a saved one
 * told its owner it had closed while it was still up (2026-11-29: Interfere's
 * three saved roles after the Nov 27 moves). Here a stored role from another
 * site that the board no longer lists by ID is matched to its new posting by
 * title and takes the new ID: it stays the same job, saves and applications
 * included, and the poller then keeps it open, or reopens it, as listed.
 *
 * A role is matched only when its link is on a site the board's postings
 * aren't, so a role reposted on the same board stays a new job; and only to a
 * posting no stored job has, whose title no other stored role or posting
 * shares, so two roles can never swap.
 */

/** How long after a move a role it closed can still be matched and reopened. */
export const MOVED_ROLE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export interface StoredRole {
  external_id: string;
  title: string;
  url: string;
  closed_at: string | null;
  missed_polls: number;
}

export interface MovedRole {
  from: string;
  to: JobListing;
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};
const titleKey = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function movedRoles(
  stored: readonly StoredRole[],
  snapshot: readonly JobListing[],
  closeAfterMisses: number,
  now: Date,
): MovedRole[] {
  const boardHosts = new Set(snapshot.map((job) => host(job.url)).filter(Boolean));
  if (boardHosts.size === 0) return [];
  const storedIds = new Set(stored.map((row) => row.external_id));
  const since = now.getTime() - MOVED_ROLE_WINDOW_MS;
  const fromElsewhere = stored.filter((row) =>
    !boardHosts.has(host(row.url))
    && !snapshot.some((job) => job.externalId === row.external_id)
    && (row.closed_at === null || (row.missed_polls >= closeAfterMisses && Date.parse(row.closed_at) >= since)));

  const unclaimed = new Map<string, JobListing[]>();
  for (const job of snapshot) {
    if (storedIds.has(job.externalId)) continue;
    const key = titleKey(job.title);
    unclaimed.set(key, [...(unclaimed.get(key) ?? []), job]);
  }
  const wanting = new Map<string, number>();
  for (const row of fromElsewhere) {
    const key = titleKey(row.title);
    wanting.set(key, (wanting.get(key) ?? 0) + 1);
  }

  return fromElsewhere.flatMap((row) => {
    const key = titleKey(row.title);
    const postings = unclaimed.get(key) ?? [];
    return key && postings.length === 1 && wanting.get(key) === 1 ? [{ from: row.external_id, to: postings[0]! }] : [];
  });
}
