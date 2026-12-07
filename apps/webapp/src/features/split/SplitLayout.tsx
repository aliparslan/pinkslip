import { Outlet, useMatches, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { Feed } from "../feed/Feed";
import { rememberedFeedSearch, rememberFeedSearch, type FeedSearch } from "../feed/criteria";
import { Library, type LibraryView } from "../library/Library";
import { rememberedPageSearch, rememberPageSearch, type PageSearch } from "../search/page-search";
import { SearchPage } from "../search/SearchPage";
import { TodayList } from "../today/TodayList";
import { CompanyList } from "../company/CompanyList";
import { SplitContext } from "../jobs/split";
import { useSessionAccess } from "../jobs/useJobActions";
import { VisuallyHidden } from "../../ui";
import { useWideLayout } from "./media";
import { FirstJobContext, ListLengthContext, NeighboursContext, type Neighbours } from "./neighbours";
import { SelectionContext, useSelectionState } from "./selection";
import { PaneDivider } from "./PaneDivider";
import { SelectionView } from "./SelectionView";
import styles from "./Split.module.css";

type Collection = "feed" | "search" | "today" | "company" | LibraryView;

const none = (): Neighbours => ({});
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, index) => id === b[index]);

/** A list's URL state, kept while a job is open beside it so the list
 * doesn't change under the job (and returned to by the rail). */
function useKept<T extends object>(url: T | undefined, remembered: () => T) {
  const [kept, setKept] = useState<T>(() => url ?? remembered());
  const key = url ? JSON.stringify(url) : null;
  const [seen, setSeen] = useState(key);
  if (url && key !== seen) {
    setSeen(key);
    setKept(url);
  }
  return [url ?? kept, setKept] as const;
}

/**
 * Jobs, Library and a job share this layout, so the list stays mounted while
 * jobs open beside it (the current app's shell kept the collection the same
 * way). Wide screens show the list and the job side by side, with "Select a
 * job" until one is open; phones show one at a time. Jobs differs on wide
 * screens (owner, 2026-11-13): its list has the window until a job is picked,
 * then the job docks beside it (`data-lines` in Split.module.css).
 *
 * The feed's filters live in the Jobs URL, and the search's text and scope in
 * the Search URL. While a job is open they're kept here (and in memory for the
 * rail), so the list beside it doesn't change.
 */
export function SplitLayout() {
  const routeId = useMatches({ select: (matches) => matches.at(-1)?.routeId });
  const jobId = useParams({ strict: false, select: (params) => params.jobId });
  const applicationId = useParams({ strict: false, select: (params) => params.applicationId });
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const access = useSessionAccess();
  const wide = useWideLayout();
  const jobOpen = routeId === "/_split/jobs/$jobId";
  // An application opens beside Today's list, as a job opens beside Jobs'.
  const detail = jobOpen || routeId === "/_split/applications/$applicationId";
  const onFeed = routeId === "/_split/jobs/";
  const onSearch = routeId === "/_split/search";
  const onCompany = routeId === "/_split/companies/$slug";
  // The company whose page the list is: its own route's, or the one a job
  // opened from it names.
  const slug = useParams({ strict: false, select: (params) => params.slug });
  const companySlug = onCompany ? slug : "company" in search && typeof search.company === "string" ? search.company : undefined;

  const from = "from" in search ? search.from : undefined;
  const requested: Collection = routeId === "/_split/today" || routeId === "/_split/applications/$applicationId" || from === "today" ? "today"
    : routeId === "/_split/library/saved" || from === "library-saved" ? "saved"
    : routeId === "/_split/library/applied" || from === "library-applied" ? "applied"
      : onSearch || from === "search" ? "search"
        : (onCompany || from === "company") && companySlug ? "company" : "feed";
  // Library and Today need a session; a shared job link opened by a visitor lists Jobs.
  const collection: Collection = (requested === "saved" || requested === "applied" || requested === "today") && detail && !access.personal ? "feed" : requested;

  const [feedSearch, setKept] = useKept<FeedSearch>(onFeed ? (search as FeedSearch) : undefined, rememberedFeedSearch);
  useEffect(() => rememberFeedSearch(feedSearch), [feedSearch]);
  const setFeedSearch = useCallback((next: FeedSearch) => {
    if (onFeed) void navigate({ to: "/jobs", search: next, replace: true, resetScroll: false });
    else setKept(next);
  }, [navigate, onFeed, setKept]);

  const [pageSearch, setKeptPage] = useKept<PageSearch>(onSearch ? (search as PageSearch) : undefined, rememberedPageSearch);
  useEffect(() => rememberPageSearch(pageSearch), [pageSearch]);
  const setPageSearch = useCallback((next: PageSearch) => {
    if (onSearch) void navigate({ to: "/search", search: next, replace: true, resetScroll: false });
    else setKeptPage(next);
  }, [navigate, onSearch, setKeptPage]);

  // Jobs and its search share the two-pane look (Split.module.css).
  const jobsLike = collection === "feed" || collection === "search" || collection === "today" || collection === "company";

  const [order, setOrder] = useState<readonly string[]>([]);
  // Jobs' first job, for the pane before one is picked: the list's own order
  // once it's reported, and before that (the server's frame and the
  // browser's first) the first job of the list's data already loaded.
  const queryClient = useQueryClient();
  const firstJob = onFeed && wide ? order[0] ?? firstLoadedJob(queryClient) : undefined;
  const reportOrder = useCallback((ids: string[]) => setOrder((previous) => (same(previous, ids) ? previous : ids)), []);
  const neighbours = useCallback((id: string): Neighbours => {
    const index = order.indexOf(id);
    return index < 0 ? {} : { previous: order[index - 1], next: order[index + 1] };
  }, [order]);

  // Each job opens at its top; the list keeps its place.
  const detailPane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (wide) detailPane.current?.scrollTo({ top: 0 });
  }, [jobId, applicationId, wide]);

  // Several jobs picked in Jobs (wide only): Shift with the arrows or J and K
  // reaches from the open job; modified clicks are FeedRow's.
  const selection = useSelectionState({ order, openId: jobId, enabled: wide && jobOpen && collection !== "today" && jobsLike });
  const picked = selection.ids.length;
  const openNeighbours = jobId ? neighbours(jobId) : {};
  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (!selection.available || event.defaultPrevented || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable], [role=menu], [role=dialog], [role=alertdialog]")) return;
    const stop = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    // ⌘A picks every loaded job; X marks the open one (or lets go of the picks).
    if ((event.metaKey || event.ctrlKey) && key === "a" && !event.shiftKey) { stop(); selection.all(); return; }
    if (event.metaKey || event.ctrlKey) return;
    if (key === "x" && !event.shiftKey) { stop(); selection.mark(); return; }
    if (event.shiftKey) {
      if (key === "j" || key === "ArrowDown") { stop(); selection.extend(1); }
      else if (key === "k" || key === "ArrowUp") { stop(); selection.extend(-1); }
      return;
    }
    if (picked < 2) return;
    // Escape drops the picks before it would close the job; moving on with
    // the plain keys drops them too.
    if (key === "Escape") { stop(); selection.clear(); return; }
    const step = key === "j" || key === "ArrowDown" ? openNeighbours.next : key === "k" || key === "ArrowUp" ? openNeighbours.previous : undefined;
    if (key === "j" || key === "ArrowDown" || key === "k" || key === "ArrowUp") {
      stop();
      selection.clear();
      if (step) void navigate({ to: "/jobs/$jobId", params: { jobId: step }, search: {}, resetScroll: false });
    }
  };
  useEffect(() => {
    // Capture, so these run before the job's own keys (JobDetail.tsx).
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  let list: ReactNode = null;
  if (!detail || wide) {
    list = collection === "feed"
      ? <Feed search={feedSearch} onSearchChange={setFeedSearch} selectedId={jobId ?? firstJob} onOrderChange={reportOrder} />
      : collection === "search"
        ? <SearchPage search={pageSearch} onSearchChange={setPageSearch} selectedId={jobId} onOrderChange={reportOrder} />
        : collection === "today"
          ? <TodayList selectedId={jobId ?? applicationId} />
          : collection === "company"
            ? companySlug ? <CompanyList slug={companySlug} selectedId={jobId} onOrderChange={reportOrder} /> : null
          : <Library view={collection} selectedId={jobId} onOrderChange={reportOrder} />;
  }

  const leaveHidden = () => void navigate({ to: "/jobs", search: rememberedFeedSearch(), replace: true });

  return <SplitContext.Provider value={wide}>
    <SelectionContext.Provider value={selection}>
    <div className={styles.root} data-detail={detail || (onCompany && wide) || undefined} data-lines={jobsLike || undefined}>
      {list && <div className={styles.list}>{list}</div>}
      {wide && jobsLike && <PaneDivider />}
      <div ref={detailPane} className={styles.detail}
        tabIndex={detail && wide ? -1 : undefined} data-route-focus={detail && wide ? true : undefined}>
        <NeighboursContext.Provider value={wide ? neighbours : none}>
          <ListLengthContext.Provider value={order.length}>
          <FirstJobContext.Provider value={firstJob}>
          {picked >= 2
            ? <SelectionView ids={selection.ids} onClear={selection.clear} onHidden={leaveHidden}
              onOpen={(id) => void navigate({ to: "/jobs/$jobId", params: { jobId: id }, search: {}, resetScroll: false })} />
            : <Outlet />}
          </FirstJobContext.Provider>
          </ListLengthContext.Provider>
        </NeighboursContext.Provider>
      </div>
    </div>
    <VisuallyHidden><span role="status" aria-live="polite" aria-atomic="true">{picked >= 2 ? `${picked} jobs selected` : ""}</span></VisuallyHidden>
    </SelectionContext.Provider>
  </SplitContext.Provider>;
}

/** The first job of the Jobs list's data already in the cache: the feed's
 * first page, or the public preview's. */
function firstLoadedJob(queryClient: QueryClient): string | undefined {
  for (const [, data] of queryClient.getQueriesData<InfiniteData<{ jobs: { id: string }[] }>>({ queryKey: ["personal", "jobs"] })) {
    const id = data?.pages?.[0]?.jobs?.[0]?.id;
    if (id) return id;
  }
  return queryClient.getQueryData<{ jobs: { id: string }[] }>(["public", "jobs"])?.jobs?.[0]?.id;
}
