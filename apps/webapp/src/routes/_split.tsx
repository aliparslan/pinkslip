import { createFileRoute } from "@tanstack/react-router";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { ApiClient, JobsListParams, TodayResponse } from "@pinkslip/core/api";
import { feedQueryOptions, preferencesQueryOptions, publicJobsQueryOptions, queryKeys, statsQueryOptions, todayQueryOptions, type Session } from "@pinkslip/data";
import { availableStages, feedParams, profileLocations, validateFeedSearch, type FeedSearch } from "../features/feed/criteria";
import { effectiveSearch, validatePageSearch } from "../features/search/page-search";
import { SplitLayout } from "../features/split/SplitLayout";
import { websitePlan } from "../features/today/plan";
import { drawLogoShapes } from "../platform/logo-shapes";

type ListShown = "feed" | "search" | "today" | null;

/** The list beside the page, as SplitLayout picks it. Library's lists still
 * load in the browser. */
function listShown(pathname: string, search: Record<string, unknown>): ListShown {
  const from = String(search.from);
  if (pathname === "/today" || pathname.startsWith("/applications/") || from === "today") return "today";
  if (pathname === "/search") return "search";
  if (pathname === "/jobs" || (pathname.startsWith("/jobs/") && !["search", "library-saved", "library-applied"].includes(from))) return "feed";
  return null;
}

/** The first page of the feed for this search, made the way the list makes
 * it (features/feed/Feed.tsx, features/search/SearchPage.tsx). */
type FeedPage = Awaited<ReturnType<ApiClient["jobs"]["list"]>>;

async function firstFeedPage(queryClient: QueryClient, api: ApiClient, search: FeedSearch): Promise<FeedPage | undefined> {
  const preferences = await queryClient.fetchQuery(preferencesQueryOptions(api));
  const profile = preferences.search_profile;
  const params: JobsListParams = feedParams(search, availableStages(profile?.target_levels), profileLocations(profile));
  const options = feedQueryOptions(api, params);
  await queryClient.prefetchInfiniteQuery(options);
  return queryClient.getQueryData<InfiniteData<FeedPage>>(options.queryKey)?.pages[0];
}

function todayDomains(today: TodayResponse | undefined): (string | null | undefined)[] {
  if (!today) return [];
  const plan = websitePlan(today);
  return [...plan.needsYou, ...plan.changed, ...plan.comingUp]
    .flatMap((item) => [item.logo, ...(item.logos ?? [])].map((logo) => logo?.domain));
}

export const Route = createFileRoute("/_split")({
  ssr: true,
  // On the server only: the list beside the page with its first rows, and
  // its logos' shapes, so Jobs, Search and Today are drawn whole from the
  // first frame rather than empty and then filled (owner, 2026-12-05).
  loader: async ({ context, location }) => {
    if (typeof window !== "undefined") return;
    const { queryClient, api } = context;
    const session = queryClient.getQueryData<Session>(queryKeys.session());
    // Drawn signed out (the session didn't load, or the end-to-end tests'
    // server), the browser loads its own lists, as before.
    if (!session) return;
    const reader = session?.state === "guest" || session?.state === "authenticated" || session?.state === "anonymous";
    const personal = session?.state === "guest" || session?.state === "authenticated";
    const search = location.search as Record<string, unknown>;
    try {
      switch (listShown(location.pathname, search)) {
        case "feed": {
          if (!reader) return;
          const [page] = await Promise.all([
            firstFeedPage(queryClient, api, location.pathname === "/jobs" ? validateFeedSearch(search) : {}),
            queryClient.prefetchQuery(statsQueryOptions(api)),
          ]);
          await drawLogoShapes(queryClient, api, page?.jobs.map((job) => job.company_domain) ?? []);
          return;
        }
        case "search": {
          const pageSearch = validatePageSearch(search);
          if (!pageSearch.q?.trim()) return;
          if (reader) {
            const page = await firstFeedPage(queryClient, api, effectiveSearch(pageSearch));
            await drawLogoShapes(queryClient, api, page?.jobs.map((job) => job.company_domain) ?? []);
          } else {
            const preview = await queryClient.fetchQuery(publicJobsQueryOptions(api));
            await drawLogoShapes(queryClient, api, preview.jobs.map((job) => job.company_domain));
          }
          return;
        }
        case "today": {
          if (!personal) return;
          const today = await queryClient.fetchQuery(todayQueryOptions(api));
          await drawLogoShapes(queryClient, api, todayDomains(today));
          return;
        }
        default:
      }
    } catch {
    }
  },
  component: SplitLayout,
});
