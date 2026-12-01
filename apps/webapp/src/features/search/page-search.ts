import { validateFeedSearch, withoutRefinements, type FeedSearch } from "../feed/criteria";

/** The search page's URL: the Jobs filters it was opened with, the text, and
 * `in=all` once the switch says to look through every job. */
export type PageSearch = FeedSearch & { in?: "all" };

export function validatePageSearch(search: Record<string, unknown>): PageSearch {
  const result: PageSearch = validateFeedSearch(search);
  if (search.in === "all") result.in = "all";
  return result;
}

/** What the request asks for. "All jobs" drops the saved search's
 * refinements (its places, stages, pay) but keeps the text; they stay in
 * the URL, so switching back brings them with it. */
export function effectiveSearch({ in: scope, ...filters }: PageSearch): FeedSearch {
  return scope === "all" ? withoutRefinements(filters) : filters;
}

/** The Jobs filters, without any search text, for a link to the search page. */
export function filtersOnly({ q: _q, ...rest }: FeedSearch): PageSearch {
  return rest;
}

let last: PageSearch = {};

/** The search stays put while a job opens beside it, and the rail's Search
 * returns to it, as Jobs does with its filters (feed/criteria.ts). */
export const rememberPageSearch = (search: PageSearch) => { last = search; };
export const rememberedPageSearch = (): PageSearch => last;
