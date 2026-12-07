import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Buildings, EyeSlash } from "@phosphor-icons/react";
import { compactJobAge } from "@pinkslip/core/job-timing";
import { formatJobLocation } from "@pinkslip/core/job-format";
import { useCompanies, usePublicCompanyStats, useSession, useSetCompanyHidden } from "@pinkslip/data";
import {
  BotMark, Button, CompanyButton, CompanyCard, CompanyCardRole, CompanyLogo, DataTable, DataTableOpen, DetailPane, EmptyNote, Menu, MenuChoice, SearchField, Segmented,
  SortButton, TableScreen, ToolbarButton, Tooltip, toast, UNDO_TOAST_DURATION,
} from "../../ui";
import { holdsKeys } from "../keys/global-keys";
import { PageFailure, PageLoading } from "../states/LoadStates";
import { ReportCompanyDialog, RequestCompanyDialog } from "./Companies";
import { citiesLabel, directoryCompanies, lastPostedAge, payLabel, type DirectoryCompany } from "./company-facts";
import { CompanyPane } from "./CompanyPane";
import styles from "./CompanyDirectory.module.css";

type View = "hiring" | "all" | "hidden";
type Layout = "table" | "grid";
type Key = "name" | "open" | "fresh" | "pay" | "where" | "visa" | "apply" | "last";
interface Sort { key: Key; direction: "asc" | "desc" }

const PAGE = 100;
const LAYOUT_KEY = "pinkslip.companies.layout";

/** The table's columns. A count's header and cells sit on the right. */
const columns: { key: Key; label: string; numeric?: boolean; first: Sort["direction"] }[] = [
  { key: "name", label: "Company", first: "asc" },
  { key: "open", label: "Open roles", numeric: true, first: "desc" },
  { key: "fresh", label: "New this week", numeric: true, first: "desc" },
  { key: "pay", label: "Typical pay", first: "desc" },
  { key: "where", label: "Where", first: "asc" },
  { key: "visa", label: "Sponsors visas", first: "desc" },
  { key: "apply", label: "Apply for me", first: "desc" },
  { key: "last", label: "Last posted", numeric: true, first: "desc" },
];

/** The grid has no headers, so its sort is a menu of the useful few. */
const gridSorts: { key: Key; label: string }[] = [
  { key: "open", label: "Most open roles" },
  { key: "fresh", label: "Most new this week" },
  { key: "last", label: "Last posted" },
  { key: "name", label: "Name" },
];

function sortValue(company: DirectoryCompany, key: Key): string | number {
  const { stat } = company;
  switch (key) {
    case "open": return stat?.open ?? 0;
    case "fresh": return stat?.fresh ?? 0;
    case "pay": return stat?.pay ? (stat.pay.low + stat.pay.high) / 2 : -1;
    // Companies with no city sort after every one with a city.
    case "where": return citiesLabel(stat)?.toLowerCase() ?? "￿";
    case "visa": return stat?.sponsors === true ? 2 : stat?.sponsors === false ? 1 : 0;
    case "apply": return company.sends ? 1 : 0;
    case "last": return stat?.last_posted ? Date.parse(stat.last_posted) : 0;
    default: return company.name.toLowerCase();
  }
}

function readLayout(): Layout {
  try { return localStorage.getItem(LAYOUT_KEY) === "grid" ? "grid" : "table"; } catch { return "table"; }
}

/**
 * Companies on a computer (owner, 2026-12-07, from the Directory prototype):
 * every company Pinkslip reads, as a table across the window or as a grid of
 * cards that show each one's newest roles, the hiring ones first. Either opens
 * a company in the pane beside it. J and K step, Enter opens, Escape closes.
 */
export function CompanyDirectory() {
  const companies = useCompanies();
  const stats = usePublicCompanyStats();
  const signedIn = Boolean(useSession().data?.me);
  const setHidden = useSetCompanyHidden();
  const [layout, setLayout] = useState<Layout>(readLayout);
  const [view, setView] = useState<View>("hiring");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "open", direction: "desc" });
  const [limit, setLimit] = useState(PAGE);
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [currentSlug, setCurrentSlug] = useState<string | null>(null);
  const [reporting, setReporting] = useState<{ id: string; name: string } | null>(null);
  const [requesting, setRequesting] = useState<string | null>(null);

  const all = useMemo(() => directoryCompanies(companies.data ?? [], stats.data ?? []), [companies.data, stats.data]);
  const hiringCount = all.filter((company) => company.stat && !company.hidden).length;
  const hiddenCount = all.filter((company) => company.hidden).length;
  const needle = query.trim().toLowerCase();
  const shown = useMemo(() => all
    .filter((company) => (view === "hidden" ? company.hidden : !company.hidden) && (view !== "hiring" || company.stat)
      && (!needle || company.name.toLowerCase().includes(needle)))
    .sort((a, b) => {
      const x = sortValue(a, sort.key), y = sortValue(b, sort.key);
      const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return (sort.direction === "asc" ? order : -order) || a.name.localeCompare(b.name);
    }), [all, view, needle, sort]);
  const listed = shown.slice(0, limit);
  // The grid shows cards for the companies hiring, then the rest by name.
  const cards = layout === "grid" ? listed.filter((company) => company.stat) : [];
  const quiet = layout === "grid" ? listed.filter((company) => !company.stat) : [];
  const order = layout === "grid" ? [...cards, ...quiet].map((company) => company.slug) : listed.map((company) => company.slug);
  const opened = all.find((company) => company.slug === openSlug) ?? null;
  const offerRequest = view !== "hidden" && needle.length >= 2 && !all.some((company) => company.name.toLowerCase() === needle);
  // A search under Hiring that only matches companies with nothing open.
  const notHiring = view === "hiring" && needle && !shown.length
    ? all.filter((company) => !company.hidden && company.name.toLowerCase().includes(needle)).length : 0;

  const reset = () => setLimit(PAGE);
  const sortBy = (key: Key) => setSort((now) => now.key === key
    ? { key, direction: now.direction === "asc" ? "desc" : "asc" }
    : { key, direction: columns.find((column) => column.key === key)!.first });
  const pickLayout = (next: Layout) => {
    setLayout(next);
    try { localStorage.setItem(LAYOUT_KEY, next); } catch { /* private windows keep it for the visit */ }
  };
  const show = (slug: string) => { setCurrentSlug(slug); setOpenSlug(slug); };

  const hide = (company: DirectoryCompany, hidden: boolean) => {
    void Promise.allSettled(company.ids.map((id) => setHidden.mutateAsync({ id, hidden }))).then((results) => {
      if (results.some((result) => result.status === "rejected")) {
        toast.error(hidden ? "Couldn't hide that company. Try again." : "Couldn't show that company again. Try again.");
        return;
      }
      if (hidden) toast.show({
        message: `${company.name} hidden from Jobs`, duration: UNDO_TOAST_DURATION,
        action: { label: "Undo", run: () => hide(company, false) },
      });
    });
  };

  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing || holdsKeys(event.target)) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const stop = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    const at = currentSlug ? order.indexOf(currentSlug) : -1;
    const step = (by: 1 | -1) => {
      const next = order[Math.min(Math.max(at < 0 ? (by === 1 ? 0 : order.length - 1) : at + by, 0), order.length - 1)];
      if (!next) return;
      stop();
      if (openSlug) setOpenSlug(next);
      setCurrentSlug(next);
      document.querySelector(`[data-key="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
    };
    if (key === "j" || key === "ArrowDown") step(1);
    else if (key === "k" || key === "ArrowUp") step(-1);
    else if (key === "Enter" && currentSlug && at >= 0 && !(event.target as HTMLElement | null)?.closest("a, button")) { stop(); show(currentSlug); }
    else if (key === "Escape" && openSlug) { stop(); setOpenSlug(null); }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loading = companies.isPending || stats.isPending;
  const failed = (companies.isError && !companies.data) || (stats.isError && !stats.data);
  const gridSort = gridSorts.find((option) => option.key === sort.key) ?? gridSorts[0]!;

  return <div className={styles.root}>
    <TableScreen title="Companies" pane={opened && <DetailPane title={opened.name} onClose={() => setOpenSlug(null)}>
      <CompanyPane key={opened.slug} company={opened} signedIn={signedIn}
        onHide={() => hide(opened, !opened.hidden)} onReport={() => setReporting({ id: opened.ids[0]!, name: opened.name })} />
    </DetailPane>} tools={<>
      <div className={styles.search}>
        <SearchField look="compact" aria-label="Search companies" placeholder="Search" value={query}
          onChange={(event) => { setQuery(event.target.value); reset(); }} onClear={() => { setQuery(""); reset(); }} />
      </div>
      <Segmented label="Which companies" value={view} onChange={(next) => { setView(next); reset(); }} options={[
        { value: "hiring", label: loading ? "Hiring" : `Hiring ${hiringCount}` },
        { value: "all", label: "All" },
        ...(signedIn ? [{ value: "hidden" as const, label: hiddenCount ? `Hidden ${hiddenCount}` : "Hidden" }] : []),
      ]} />
    </>} actions={<>
      {layout === "grid" && <Menu label="Sort" align="end" trigger={<ToolbarButton menu aria-label={`Sort: ${gridSort.label}`}>{gridSort.label}</ToolbarButton>}>
        {gridSorts.map((option) => <MenuChoice key={option.key} on={sort.key === option.key}
          onSelect={() => setSort({ key: option.key, direction: columns.find((column) => column.key === option.key)!.first })}>{option.label}</MenuChoice>)}
      </Menu>}
      <Segmented label="Layout" value={layout} onChange={pickLayout} options={[{ value: "table", label: "Table" }, { value: "grid", label: "Grid" }]} />
    </>}>
      {loading ? <PageLoading label="Loading companies" />
        : failed ? <PageFailure title="Companies didn't load" retrying={companies.isFetching || stats.isFetching}
          onRetry={() => { void companies.refetch(); void stats.refetch(); }} />
        : shown.length === 0 ? <div className={styles.empty}>
          {notHiring ? <EmptyNote icon={Buildings} title="Not hiring right now"
            message={notHiring === 1 ? "The company that matches has no open roles." : `The ${notHiring} companies that match have no open roles.`}>
            <Button size="small" onClick={() => { setView("all"); reset(); }}>Show all companies</Button>
          </EmptyNote>
          : <EmptyNote icon={view === "hidden" ? EyeSlash : Buildings}
            title={view === "hidden" ? "No hidden companies" : needle ? "No companies found" : "No companies hiring right now"}
            message={view === "hidden" ? "Companies you hide from Jobs show up here." : needle ? "Try a different name." : "New roles show up here as they’re posted."}>
            {offerRequest && <Button size="small" onClick={() => setRequesting(query.trim())}>Request “{query.trim()}”</Button>}
          </EmptyNote>}
        </div>
        : <>
          {layout === "table"
            ? <DataTable label="Companies">
              <colgroup>{columns.map((column) => <col key={column.key} data-col={column.key} />)}</colgroup>
              <thead><tr>{columns.map((column) => <th key={column.key} scope="col" data-col={column.key} data-numeric={column.numeric || undefined}
                aria-sort={sort.key === column.key ? (sort.direction === "asc" ? "ascending" : "descending") : undefined}>
                <SortButton direction={sort.key === column.key ? sort.direction : null} align={column.numeric ? "end" : "start"}
                  onClick={() => sortBy(column.key)}>{column.label}</SortButton>
              </th>)}</tr></thead>
              <tbody>{listed.map((company) => <Row key={company.slug} company={company} open={openSlug === company.slug}
                current={currentSlug === company.slug} onPoint={() => setCurrentSlug(company.slug)} onOpen={() => show(company.slug)} />)}</tbody>
            </DataTable>
            : <div className={styles.grid}>
              {cards.length > 0 && <ul className={styles.cards} aria-label="Companies hiring">
                {cards.map((company) => <Card key={company.slug} company={company} open={openSlug === company.slug}
                  current={currentSlug === company.slug} onOpen={() => show(company.slug)} />)}
              </ul>}
              {quiet.length > 0 && <section aria-labelledby="companies-quiet">
                <h2 className={styles.quietTitle} id="companies-quiet">No open roles right now</h2>
                <ul className={styles.names}>
                  {quiet.map((company) => <li key={company.slug}>
                    <CompanyButton name={company.name} domain={company.website} itemKey={company.slug} open={openSlug === company.slug}
                      current={currentSlug === company.slug} onClick={() => show(company.slug)} />
                  </li>)}
                </ul>
              </section>}
            </div>}
          <div className={styles.foot}>
            <span>{listed.length < shown.length ? `${listed.length} of ${shown.length.toLocaleString()} companies` : `${shown.length.toLocaleString()} ${shown.length === 1 ? "company" : "companies"}`}</span>
            <span className={styles.footActions}>
              {offerRequest && <Button size="small" variant="plain" onClick={() => setRequesting(query.trim())}>Request “{query.trim()}”</Button>}
              {shown.length > limit && <Button size="small" variant="plain" onClick={() => setLimit(limit + PAGE * 2)}>
                Show {Math.min(PAGE * 2, shown.length - limit)} more
              </Button>}
            </span>
          </div>
        </>}
    </TableScreen>
    <ReportCompanyDialog company={reporting} onClose={() => setReporting(null)} />
    <RequestCompanyDialog name={requesting} onClose={() => setRequesting(null)} />
  </div>;
}

/** An en dash where a company has nothing to say, read out as what it means. */
function Dash({ label }: { label: string }) {
  return <span className={styles.dash}><span aria-hidden>–</span><span className={styles.spoken}>{label}</span></span>;
}

function ApplyMark() {
  return <Tooltip content="Pinkslip can apply for you" side="top">
    <span className={styles.apply}><BotMark size={16} label="Pinkslip can apply for you" /></span>
  </Tooltip>;
}

function Row({ company, open, current, onPoint, onOpen }: {
  company: DirectoryCompany; open: boolean; current: boolean; onPoint: () => void; onOpen: () => void;
}) {
  const { stat } = company;
  const pay = payLabel(stat?.pay ?? null);
  const where = citiesLabel(stat);
  const last = lastPostedAge(stat);
  return <tr data-key={company.slug} data-open={open || undefined} data-current={current || undefined}
    onMouseEnter={onPoint} onClick={(event) => { if (!(event.target as HTMLElement).closest("a, button")) onOpen(); }}>
    <td data-col="name"><span className={styles.company}>
      <CompanyLogo name={company.name} domain={company.website} size="row" />
      <DataTableOpen onClick={onOpen}>{company.name}</DataTableOpen>
    </span></td>
    <td data-col="open" data-numeric>{stat?.open ?? <Dash label="None" />}</td>
    <td data-col="fresh" data-numeric>{stat?.fresh || <Dash label="None" />}</td>
    <td data-col="pay">{pay ?? <Dash label="Not listed" />}</td>
    <td data-col="where" title={where ?? undefined}>{where ?? <Dash label="Not listed" />}</td>
    <td data-col="visa">{stat?.sponsors === true ? "Yes" : stat?.sponsors === false ? "No" : <Dash label="Not listed" />}</td>
    <td data-col="apply">{company.sends ? <ApplyMark /> : <Dash label="Apply on their site" />}</td>
    <td data-col="last" data-numeric>{last ?? <Dash label="No open roles" />}</td>
  </tr>;
}

/** A hiring company in the grid: its name and counts, then its three newest
 * roles, each opening the job; the rest are a click away in the pane. */
function Card({ company, open, current, onOpen }: { company: DirectoryCompany; open: boolean; current: boolean; onOpen: () => void }) {
  const stat = company.stat!;
  const summary = `${stat.open} open${stat.fresh ? ` · ${stat.fresh} new this week` : ` · last posted ${lastPostedAge(stat)} ago`}`;
  const more = stat.open - stat.recent.length;
  return <CompanyCard name={company.name} domain={company.website} summary={summary} itemKey={company.slug} open={open} current={current}
    mark={company.sends ? <ApplyMark /> : undefined} more={more > 0 ? `${more} more ${more === 1 ? "role" : "roles"}` : undefined} onOpen={onOpen}>
    {stat.recent.map((role) => <CompanyCardRole key={role.id} title={role.title}
      meta={[formatJobLocation(role.location), compactJobAge(role)].filter(Boolean).join(" · ")}
      render={(props) => <Link to="/jobs/$jobId" params={{ jobId: role.id }} search={{ from: "company", company: company.slug }} {...props} />} />)}
  </CompanyCard>;
}
