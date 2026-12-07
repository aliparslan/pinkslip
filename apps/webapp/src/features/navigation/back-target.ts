import type { PageMetadata } from "./pages";

type JobRoot = "/jobs" | "/today" | "/search" | "/library/saved" | "/library/applied" | `/companies/${string}`;

export function jobRoot(search: Record<string, unknown>): JobRoot {
  if (search.from === "today") return "/today";
  if (search.from === "search") return "/search";
  if (search.from === "library-saved") return "/library/saved";
  if (search.from === "library-applied") return "/library/applied";
  if (search.from === "company" && typeof search.company === "string" && search.company) return `/companies/${search.company}`;
  return "/jobs";
}

export function backTarget(page: PageMetadata, pathname: string, search: Record<string, unknown>): string {
  if (pathname.startsWith("/tailor/")) {
    const jobId = pathname.slice("/tailor/".length);
    const origin = jobRoot(search);
    const from = origin === "/search" ? "search" : origin === "/today" ? "today" : origin === "/library/saved" ? "library-saved" : origin === "/library/applied" ? "library-applied"
      : origin.startsWith("/companies/") ? `company&company=${origin.slice("/companies/".length)}` : "";
    return `/jobs/${jobId}${from ? `?from=${from}` : ""}`;
  }
  if (page.place === "today" && page.depth > 0) return "/today";
  if (pathname.startsWith("/tracker/")) return "/tracker";
  if (page.root === "jobs") return jobRoot(search);
  if (page.shell === "admin" && pathname !== "/admin" && pathname !== "/admin/") return "/admin";
  return "/you";
}
