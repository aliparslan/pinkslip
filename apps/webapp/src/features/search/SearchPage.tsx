import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { useFeed, usePreferences, usePublicJobs } from "@pinkslip/data";
import { EmptyState, Spinner, VisuallyHidden, toast } from "../../kit";
import { IconButton, RecentList, SearchField, Segmented, Text, Tooltip } from "../../ui";
import { availableStages, feedParams, profileLocations } from "../feed/criteria";
import { rememberedFeedSearch } from "../feed/criteria";
import { JobList, type ListSection } from "../jobs/JobList";
import type { JobRowJob } from "../jobs/JobRow";
import { useJobActions } from "../jobs/useJobActions";
import { useSplit } from "../jobs/split";
import { PageFailure } from "../states/LoadStates";
import { effectiveSearch, type PageSearch } from "./page-search";
import { addRecentSearch, recentSearches, removeRecentSearch } from "./recent";
import styles from "./SearchPage.module.css";

const SEARCH_DEBOUNCE_MS = 220;

/** Visitors see the public preview; their search runs over it locally. */
function matches(job: JobRowJob, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return !needle || [job.title, job.company_name, job.location].some((field) => field?.toLowerCase().includes(needle));
}

export interface SearchPageProps {
  search: PageSearch;
  onSearchChange: (search: PageSearch) => void;
  selectedId?: string;
  /** Reports the visible order, for next/previous beside an open job. */
  onOrderChange?: (ids: string[]) => void;
}

/**
 * Search as its own page, after Matter's (owner, 2026-11-30): the list pane's
 * toolbar is the field, a switch under it says whether the saved search's
 * places and stages still apply, and the job you open stays beside it. With
 * nothing typed it offers the searches you ran before.
 */
export function SearchPage({ search, onSearchChange, selectedId, onOrderChange }: SearchPageProps) {
  const { actions, dialog, onOpen, access } = useJobActions("feed");
  const reader = access.canRead;
  const navigate = useNavigate();
  const wide = useSplit();
  const query = search.q?.trim() ?? "";

  const preferences = usePreferences(reader);
  const profile = preferences.data?.search_profile;
  const available = useMemo(() => availableStages(profile?.target_levels), [profile?.target_levels]);
  const defaults = useMemo(() => profileLocations(profile), [profile]);
  const params = useMemo(() => feedParams(effectiveSearch(search), available, defaults), [search, available, defaults]);
  // Nothing is asked until there's something to look for.
  const feed = useFeed(params, reader && preferences.isSuccess && Boolean(query));
  const preview = usePublicJobs();

  // The field answers each keystroke; the URL and the request follow once
  // typing pauses (or at once on Enter).
  const [text, setText] = useState(search.q ?? "");
  const [lastQuery, setLastQuery] = useState(search.q);
  if (search.q !== lastQuery) {
    setLastQuery(search.q);
    setText(search.q ?? "");
  }
  const timer = useRef<number | null>(null);
  // The pause's timer outlives the render that set it; it commits against
  // the URL as it is then.
  const current = useRef({ search, onSearchChange });
  current.current = { search, onSearchChange };
  const commit = (value: string) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const { search: latest, onSearchChange: change } = current.current;
    const next = { ...latest };
    if (value.trim()) next.q = value;
    else delete next.q;
    if ((next.q ?? "") !== (latest.q ?? "")) change(next);
  };
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  // Matter's recents: shown with nothing typed, and added to when a search
  // is finished (Enter, a job opened, or the page closed).
  const [recents, setRecents] = useState<string[]>([]);
  useEffect(() => setRecents(recentSearches()), []);
  const remember = (value: string) => setRecents(addRecentSearch(value));

  const close = () => {
    remember(text);
    void navigate({ to: "/jobs", search: rememberedFeedSearch() });
  };

  const personalJobs = useMemo(() => feed.data?.pages.flatMap((page) => page.jobs), [feed.data]);
  const previewJobs = useMemo(() => (preview.data?.jobs ?? []).filter((job) => matches(job, search.q ?? "")), [preview.data, search.q]);
  const showPersonal = reader && Boolean(query) && (personalJobs !== undefined || feed.isError);
  const jobs: readonly JobRowJob[] = !query ? [] : showPersonal ? (personalJobs ?? []) : previewJobs;
  const total = showPersonal ? Math.max(feed.data?.pages[0]?.meta.total ?? 0, jobs.length) : jobs.length;
  const waiting = reader && Boolean(query) && !showPersonal && feed.isPending;
  const sections = useMemo<readonly ListSection[]>(() => [{ title: "Results", start: 0, count: total }], [total]);

  useEffect(() => { onOrderChange?.(jobs.map((job) => job.id)); }, [jobs, onOrderChange]);

  // Load the next page as the end of the list comes near.
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !showPersonal || !hasNextPage) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting) || isFetchingNextPage) return;
      fetchNextPage().then((result) => {
        if (result.isFetchNextPageError) {
          toast.error("Couldn't load more jobs.", { dedupeKey: "search-load-more", action: { label: "Retry", run: () => void fetchNextPage() } });
        }
      }, () => undefined);
    }, { rootMargin: "280px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [showPersonal, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const pick = (value: string) => {
    setText(value);
    commit(value);
  };

  return <section className={styles.root} aria-labelledby="search-title" data-pane={wide || undefined}>
    <div className={styles.bar} role="search">
      <VisuallyHidden><h1 id="search-title">Search</h1></VisuallyHidden>
      <div className={styles.field}>
        <SearchField
          aria-label="Search jobs or companies"
          placeholder="Search jobs or companies"
          look="bare"
          autoFocus
          value={text}
          onChange={(event) => {
            const value = event.target.value;
            setText(value);
            if (timer.current !== null) window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => commit(value), SEARCH_DEBOUNCE_MS);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.preventDefault(); close(); return; }
            if (event.key !== "Enter") return;
            event.preventDefault();
            commit(event.currentTarget.value);
            remember(event.currentTarget.value);
          }}
        />
      </div>
      <Tooltip content="Close search" shortcut="Esc"><IconButton icon={X} label="Close search" look="quiet" onClick={close} /></Tooltip>
    </div>

    {reader && <div className={styles.scope}>
      <Segmented label="Search in" value={search.in === "all" ? "all" : "matching"}
        options={[{ value: "matching", label: "Matching your search" }, { value: "all", label: "All jobs" }]}
        onChange={(value) => {
          const next = { ...search };
          if (value === "all") next.in = "all";
          else delete next.in;
          onSearchChange(next);
        }} />
    </div>}

    <VisuallyHidden><span role="status" aria-live="polite" aria-atomic="true">
      {query && !waiting ? `${total} ${total === 1 ? "job" : "jobs"} found.` : ""}
    </span></VisuallyHidden>

    {!query ? <div className={styles.idle}>
      <Text role="subhead" tone="ink-3">Search titles, companies and places</Text>
      {recents.length > 0 && <RecentList label="Recent searches" items={recents} onPick={pick}
        onRemove={(item) => setRecents(removeRecentSearch(item))} />}
    </div> : <div className={styles.list} aria-busy={feed.isFetching || undefined}>
      {waiting ? <div className={styles.waiting}><Spinner label="Searching" /></div>
        : showPersonal && feed.isError && !feed.data ? <PageFailure title="Search didn't load" onRetry={() => void feed.refetch()} retrying={feed.isFetching} />
        : jobs.length === 0 ? <EmptyState icon={MagnifyingGlass} title="No matches"
          message={search.in === "all" ? "Try a different company, title or city." : "Try a different company, title or city, or search all jobs."} />
        : <>
          <JobList jobs={jobs} total={total} label="Search results" selectedId={selectedId} from="search" density={wide ? "two" : undefined}
            onOpen={(job) => { remember(text); onOpen?.(job); }} actions={actions} sections={sections} />
          {showPersonal && hasNextPage
            ? <div ref={sentinel} className={styles.more}>{isFetchingNextPage && <Spinner label="Loading more jobs" />}</div>
            : null}
        </>}
    </div>}

    {dialog}
  </section>;
}
