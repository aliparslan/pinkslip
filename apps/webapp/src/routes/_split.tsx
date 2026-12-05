import { createFileRoute } from "@tanstack/react-router";
import { feedQueryOptions, preferencesQueryOptions, queryKeys, statsQueryOptions, type Session } from "@pinkslip/data";
import { availableStages, feedParams, profileLocations, validateFeedSearch, type FeedSearch } from "../features/feed/criteria";
import { SplitLayout } from "../features/split/SplitLayout";

// Jobs, Library and a job: the list stays mounted while jobs open beside it.
export const Route = createFileRoute("/_split")({
  ssr: true,
  // On the server only: the saved search and the first page of Jobs, made the
  // same way the list makes them (features/feed/Feed.tsx), so Jobs and a job
  // with Jobs beside it are drawn with their rows and chips from the first
  // frame, not "No jobs right now" and then the list (owner, 2026-12-05).
  // Search, Library and Today load in the browser as before.
  loader: async ({ context, location }) => {
    if (typeof window !== "undefined") return;
    const session = context.queryClient.getQueryData<Session>(queryKeys.session());
    const reader = session?.state === "guest" || session?.state === "authenticated" || session?.state === "anonymous";
    const feedList = location.pathname === "/jobs" || (location.pathname.startsWith("/jobs/")
      && !["search", "today", "library-saved", "library-applied"].includes(String((location.search as Record<string, unknown>).from)));
    if (!reader || !feedList) return;
    try {
      const preferences = await context.queryClient.fetchQuery(preferencesQueryOptions(context.api));
      const profile = preferences.search_profile;
      const search: FeedSearch = location.pathname === "/jobs" ? validateFeedSearch(location.search as Record<string, unknown>) : {};
      const params = feedParams(search, availableStages(profile?.target_levels), profileLocations(profile));
      // The list's stale note reads the stats: loaded with it, so it doesn't
      // push the rows down when it arrives.
      await Promise.all([
        context.queryClient.prefetchInfiniteQuery(feedQueryOptions(context.api, params)),
        context.queryClient.prefetchQuery(statsQueryOptions(context.api)),
      ]);
    } catch {
      // The browser loads them as before.
    }
  },
  component: SplitLayout,
});
