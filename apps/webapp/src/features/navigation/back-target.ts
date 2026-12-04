import type { PageMetadata } from "./pages";

type JobRoot = "/jobs" | "/today" | "/search" | "/library/saved" | "/library/applied";

/** Where a job's Back goes: the list it was opened from. Only the known
 * origins (Today, the search and the two Library tabs) change it. */
export function jobRoot(search: Record<string, unknown>): JobRoot {
  if (search.from === "today") return "/today";
  if (search.from === "search") return "/search";
  if (search.from === "library-saved") return "/library/saved";
  if (search.from === "library-applied") return "/library/applied";
  return "/jobs";
}

export function backTarget(page: PageMetadata, pathname: string, search: Record<string, unknown>): string {
  if (pathname.startsWith("/tailor/")) {
    const jobId = pathname.slice("/tailor/".length);
    const origin = jobRoot(search);
    const from = origin === "/search" ? "search" : origin === "/today" ? "today" : origin === "/library/saved" ? "library-saved" : origin === "/library/applied" ? "library-applied" : "";
    return `/jobs/${jobId}${from ? `?from=${from}` : ""}`;
  }
  if (page.place === "today" && page.depth > 0) return "/today";
  if (pathname.startsWith("/tracker/")) return "/tracker";
  if (page.root === "jobs") return jobRoot(search);
  if (page.shell === "admin" && pathname !== "/admin" && pathname !== "/admin/") return "/admin";
  return "/you";
}
