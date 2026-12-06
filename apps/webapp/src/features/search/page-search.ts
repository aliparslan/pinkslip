import { validateFeedSearch, withoutRefinements, type FeedSearch } from "../feed/criteria";

export type PageSearch = FeedSearch & { in?: "all" };

export function validatePageSearch(search: Record<string, unknown>): PageSearch {
  const result: PageSearch = validateFeedSearch(search);
  if (search.in === "all") result.in = "all";
  return result;
}

export function effectiveSearch({ in: scope, ...filters }: PageSearch): FeedSearch {
  return scope === "all" ? withoutRefinements(filters) : filters;
}

export function filtersOnly({ q: _q, ...rest }: FeedSearch): PageSearch {
  return rest;
}

let last: PageSearch = {};

export const rememberPageSearch = (search: PageSearch) => { last = search; };
export const rememberedPageSearch = (): PageSearch => last;
