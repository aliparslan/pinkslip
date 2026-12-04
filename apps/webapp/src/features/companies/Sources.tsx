import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowSquareOut, Buildings, Plus } from "@phosphor-icons/react";
import {
  friendlyPollError, matchesSourceStatus as matchesStatus, SOURCE_STATUSES as STATUSES, sourceNeedsAttention as needsAttention, type SourceStatus as Status,
} from "@pinkslip/core/admin-format";
import type { Company } from "@pinkslip/core/api";
import { timeAgo } from "@pinkslip/core/utils";
import {
  COMPANY_SOURCE_TYPES, companyCareersUrl, companySourceInput, companySourceLabel, isPollableCompanySourceType,
  POLLABLE_COMPANY_SOURCE_TYPES, type PollableCompanySourceType,
} from "@pinkslip/domain/company-sources";
import {
  useCompanies, useCreateCompany, useDeleteCompany, usePollCompany, useToggleCompany, useUpdateCompany, useVerifySource,
} from "@pinkslip/data";
import { AlertDialog, toast, VisuallyHidden } from "../../kit";
import {
  Button, CompanyLogo, DataTable, DataTableOpen, DetailPane, EmptyNote, Menu, MenuChoice, PickBox, SearchField, Select, SortButton, Switch, TextField, ToolbarButton,
} from "../../ui";
import { holdsKeys } from "../keys/global-keys";
import { PageFailure, PageLoading } from "../states/LoadStates";
import { matchesQuery } from "./Companies";
import styles from "./Sources.module.css";

const PAGE = 100;

/** How a source is doing, for its Status column and pane. */
type Health = "off" | "failing" | "paused" | "unchecked" | "working";

const healthOf = (company: Company): Health =>
  !company.enabled ? "off"
    : company.quarantined_at ? "paused"
    : company.last_poll_status === "error" ? "failing"
    : !company.last_polled_at ? "unchecked"
    : "working";

const healthLabels: Record<Health, string> = {
  failing: "Failing", paused: "Paused", unchecked: "Not checked", working: "Working", off: "Off",
};
// Status sorts what needs a look first.
const healthRank: Record<Health, number> = { failing: 0, paused: 1, unchecked: 2, working: 3, off: 4 };

type SortKey = "company" | "source" | "status" | "checked";
type Direction = "asc" | "desc";

const columns: readonly { key: SortKey; label: string }[] = [
  { key: "company", label: "Company" },
  { key: "source", label: "Source" },
  { key: "status", label: "Status" },
  { key: "checked", label: "Last checked" },
];

const byName = (a: Company, b: Company) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });
const compare: Record<SortKey, (a: Company, b: Company) => number> = {
  company: byName,
  source: (a, b) => companySourceLabel(a.ats_type).localeCompare(companySourceLabel(b.ats_type)) || byName(a, b),
  status: (a, b) => healthRank[healthOf(a)] - healthRank[healthOf(b)] || byName(a, b),
  checked: (a, b) => (a.last_polled_at ?? "").localeCompare(b.last_polled_at ?? "") || byName(a, b),
};

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const plural = (count: number) => (count === 1 ? "source" : "sources");

type Open = { kind: "source"; id: string } | { kind: "add" } | null;

/**
 * Manage's Sources at a computer (owner, 2026-12-04: desktop first, as a
 * database tool lays out a table): every source on one line with its ATS,
 * slug, health and last check; filters and Add in the toolbar; a picked set
 * turns on or off together; a row opens in a pane beside the table, where
 * it's edited, checked again, switched or removed. J and K step, Enter
 * opens, X picks, Escape closes the pane, then lets go of the picks.
 */
export function Sources() {
  const companies = useCompanies();
  const toggle = useToggleCompany();
  const [query, setQuery] = useState("");
  const [ats, setAts] = useState<string>("all");
  const [status, setStatus] = useState<Status>("active");
  const [sort, setSort] = useState<{ key: SortKey; direction: Direction }>({ key: "company", direction: "asc" });
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<Open>(null);
  const [picks, setPicks] = useState<ReadonlySet<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);

  const all = useMemo(() => companies.data ?? [], [companies.data]);
  const statusCounts = useMemo(() => new Map(STATUSES.map((option) => [option.value, all.filter((company) => matchesStatus(company, option.value)).length])), [all]);
  const atsCounts = useMemo(() => {
    const by = new Map<string, number>();
    for (const company of all) by.set(company.ats_type, (by.get(company.ats_type) ?? 0) + 1);
    return by;
  }, [all]);
  const shown = useMemo(() => {
    const kept = all.filter((company) => (ats === "all" || company.ats_type === ats) && matchesStatus(company, status) && matchesQuery(company, query));
    const sorted = kept.sort(compare[sort.key]);
    return sort.direction === "asc" ? sorted : sorted.reverse();
  }, [all, ats, status, query, sort]);
  const listed = shown.slice(0, limit);
  const order = useMemo(() => listed.map((company) => company.id), [listed]);
  const picked = useMemo(() => shown.filter((company) => picks.has(company.id)), [shown, picks]);
  const attention = all.filter(needsAttention).length;
  const opened = open?.kind === "source" ? all.find((company) => company.id === open.id) ?? null : null;

  const clear = useCallback(() => { setPicks(new Set()); setAnchor(null); }, []);
  const filter = (apply: () => void) => { apply(); setLimit(PAGE); clear(); };
  const sortBy = (key: SortKey) => setSort((current) => current.key === key
    ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
    // Newest check and worst health read first; names A to Z.
    : { key, direction: key === "checked" ? "desc" : "asc" });

  const pick = useCallback((id: string, range: boolean) => {
    setPicks((previous) => {
      const next = new Set(previous);
      const from = range && anchor ? order.indexOf(anchor) : -1;
      const to = order.indexOf(id);
      if (from >= 0 && to >= 0) for (let at = Math.min(from, to); at <= Math.max(from, to); at += 1) next.add(order[at]!);
      else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setAnchor(id);
  }, [anchor, order]);

  const setEnabled = (company: Company, enabled: boolean) =>
    toggle.mutate({ id: company.id, enabled }, { onError: () => toast.error("Couldn't update that source. Try again.") });

  const switchPicked = (enabled: boolean) => {
    const targets = picked.filter((company) => Boolean(company.enabled) !== enabled);
    void Promise.allSettled(targets.map((company) => toggle.mutateAsync({ id: company.id, enabled }))).then((results) => {
      const done = results.filter((result) => result.status === "fulfilled").length;
      if (done < targets.length) toast.error("Couldn't update every source. Try again.");
      else toast.success(`${done} ${plural(done)} turned ${enabled ? "on" : "off"}`);
      clear();
    });
  };

  const show = useCallback((id: string) => { setCurrentId(id); setOpen({ kind: "source", id }); }, []);

  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing || holdsKeys(event.target)) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const stop = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    const at = currentId ? order.indexOf(currentId) : -1;
    const step = (by: 1 | -1) => {
      const next = order[Math.min(Math.max(at < 0 ? (by === 1 ? 0 : order.length - 1) : at + by, 0), order.length - 1)];
      if (!next) return;
      stop();
      // With the pane open, stepping keeps it on the stepped-to source.
      if (open?.kind === "source") show(next);
      else setCurrentId(next);
      document.querySelector(`[data-source-id="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
    };
    if (key === "j" || key === "ArrowDown") step(1);
    else if (key === "k" || key === "ArrowUp") step(-1);
    else if (key === "x" && currentId && at >= 0) { stop(); pick(currentId, false); }
    else if (key === "Enter" && currentId && at >= 0 && !(event.target as HTMLElement | null)?.closest("a, button, [role=checkbox]")) { stop(); show(currentId); }
    else if (key === "Escape" && open) { stop(); setOpen(null); }
    else if (key === "Escape" && picks.size > 0) { stop(); clear(); }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const statusLabel = STATUSES.find((option) => option.value === status)?.label ?? "";
  const atsLabel = ats === "all" ? "All sources" : companySourceLabel(ats);

  return <div className={styles.root} data-pane={open ? "" : undefined}>
    <section className={styles.main} aria-labelledby="sources-title">
      <div className={styles.bar}>
        <h1 id="sources-title" className={styles.title}>Sources</h1>
        <Menu label="Status" trigger={<ToolbarButton menu aria-label={`Status: ${statusLabel}`}>{statusLabel}</ToolbarButton>}>
          {STATUSES.map((option) => <MenuChoice key={option.value} on={status === option.value} onSelect={() => filter(() => setStatus(option.value))}>
            <span className={styles.choice}>{option.label}<span className={styles.choiceCount}>{statusCounts.get(option.value)}</span></span>
          </MenuChoice>)}
        </Menu>
        <Menu label="Source" trigger={<ToolbarButton menu aria-label={`Source: ${atsLabel}`}>{atsLabel}</ToolbarButton>}>
          <MenuChoice on={ats === "all"} onSelect={() => filter(() => setAts("all"))}>
            <span className={styles.choice}>All sources<span className={styles.choiceCount}>{all.length}</span></span>
          </MenuChoice>
          {COMPANY_SOURCE_TYPES.filter((type) => atsCounts.has(type) || ats === type).map((type) => <MenuChoice key={type} on={ats === type} onSelect={() => filter(() => setAts(type))}>
            <span className={styles.choice}>{companySourceLabel(type)}<span className={styles.choiceCount}>{atsCounts.get(type) ?? 0}</span></span>
          </MenuChoice>)}
        </Menu>
        <div className={styles.search}>
          <SearchField look="compact" aria-label="Search sources" placeholder="Search" value={query}
            onChange={(event) => filter(() => setQuery(event.target.value))} onClear={() => filter(() => setQuery(""))} />
        </div>
        <span className={styles.spacer} />
        {picked.length > 0
          ? <div className={styles.picks} role="toolbar" aria-label="Picked sources">
            <span className={styles.picked} role="status">{picked.length} picked</span>
            <ToolbarButton onClick={() => switchPicked(true)}>Turn on</ToolbarButton>
            <ToolbarButton onClick={() => switchPicked(false)}>Turn off</ToolbarButton>
            <ToolbarButton onClick={clear}>Clear</ToolbarButton>
          </div>
          : companies.data && <div className={styles.summary} aria-label="Source status">
            <span>{statusCounts.get("active")} active</span>
            {attention > 0 && <ToolbarButton onClick={() => filter(() => { setStatus("attention"); setSort({ key: "status", direction: "asc" }); })}>
              <span className={styles.attention}>{attention} need attention</span>
            </ToolbarButton>}
          </div>}
        <Button size="small" icon={Plus} onClick={() => setOpen({ kind: "add" })}>Add source</Button>
      </div>

      {companies.isPending ? <PageLoading label="Loading sources" />
        : companies.isError && !companies.data
          ? <PageFailure title="Sources didn't load" onRetry={() => void companies.refetch()} retrying={companies.isFetching} />
        : shown.length === 0 ? <div className={styles.empty}><EmptyNote icon={Buildings} title="No sources found" message="Adjust the filters or add a source." /></div>
        : <>
          <DataTable label="Sources" picking={picked.length > 0}>
            <colgroup>
              <col data-pick />
              {columns.map((column) => <col key={column.key} data-col={column.key} />)}
            </colgroup>
            <thead>
              <tr>
                <th scope="col" data-pick><VisuallyHidden>Pick</VisuallyHidden></th>
                {columns.map((column) => <th key={column.key} scope="col" data-col={column.key}
                  aria-sort={sort.key === column.key ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
                  <SortButton direction={sort.key === column.key ? sort.direction : null} onClick={() => sortBy(column.key)}>{column.label}</SortButton>
                </th>)}
              </tr>
            </thead>
            <tbody>
              {listed.map((company) => {
                const health = healthOf(company);
                return <tr key={company.id} data-source-id={company.id} data-picked={picks.has(company.id) || undefined}
                  data-current={currentId === company.id || undefined} data-open={opened?.id === company.id || undefined}
                  onMouseEnter={() => setCurrentId(company.id)}
                  onClick={(event) => { if (!(event.target as HTMLElement).closest("a, button")) show(company.id); }}>
                  <td data-pick>
                    <PickBox checked={picks.has(company.id)} label={`Pick ${company.name}`} onToggle={({ shift }) => pick(company.id, shift)} />
                  </td>
                  <td data-col="company">
                    <span className={styles.company}>
                      <CompanyLogo name={company.name} domain={company.website} size="card" />
                      <DataTableOpen onClick={() => show(company.id)}>{company.name}</DataTableOpen>
                    </span>
                  </td>
                  <td data-col="source" className={styles.quiet}>
                    {companySourceLabel(company.ats_type)}<span className={styles.slug}> · {company.ats_slug}</span>
                  </td>
                  <td data-col="status" className={styles.quiet}
                    title={health === "failing" || health === "paused" ? friendlyPollError(company.last_poll_error ?? "") : undefined}>
                    <span className={styles.health}><span className={styles.dot} data-health={health} aria-hidden />{healthLabels[health]}</span>
                  </td>
                  <td data-col="checked" className={styles.quiet} title={company.last_polled_at ? new Date(company.last_polled_at).toLocaleString() : undefined}>
                    {company.last_polled_at ? timeAgo(company.last_polled_at) : ""}
                  </td>
                </tr>;
              })}
            </tbody>
          </DataTable>
          <div className={styles.foot}>
            <span>{listed.length < shown.length ? `${listed.length} of ${shown.length} ${plural(shown.length)}` : `${shown.length} ${plural(shown.length)}`}</span>
            {shown.length > limit && <Button size="small" variant="plain" onClick={() => setLimit(limit + PAGE)}>
              Show {Math.min(PAGE, shown.length - limit)} more
            </Button>}
          </div>
        </>}
    </section>

    {open?.kind === "add" && <DetailPane title="Add a source" onClose={() => setOpen(null)}>
      <AddSource onAdded={(created) => show(created.id)} />
    </DetailPane>}
    {opened && <DetailPane title={opened.name} onClose={() => setOpen(null)}>
      <SourceDetail key={opened.id} company={opened} onEnabled={(enabled) => setEnabled(opened, enabled)} onRemoved={() => setOpen(null)} />
    </DetailPane>}
  </div>;
}

/** A source in its pane: how it's doing, then its fields to fix it. */
function SourceDetail({ company, onEnabled, onRemoved }: { company: Company; onEnabled: (enabled: boolean) => void; onRemoved: () => void }) {
  const poll = usePollCompany();
  const [removing, setRemoving] = useState(false);
  const health = healthOf(company);
  const careers = companyCareersUrl(company.ats_type, company.ats_slug);
  const failures = company.poll_failure_count ?? 0;

  const checkNow = () => {
    const key = `company-poll-${company.id}`;
    poll.mutate(company.id, {
      onSuccess: (result) => result.last_poll_status === "error"
        ? toast.error(`${company.name} is still failing`, { dedupeKey: key })
        : toast.success(`${company.name} checked${result.new_jobs ? ` · ${result.new_jobs} new jobs` : ""}`, { dedupeKey: key }),
      onError: () => toast.error(`Couldn't check ${company.name}`, { dedupeKey: key }),
    });
  };

  return <>
    <div className={styles.identity}>
      <CompanyLogo name={company.name} domain={company.website} size="card" />
      <span className={styles.links}>
        {careers && <a className={styles.link} href={careers} target="_blank" rel="noopener noreferrer">Job board <ArrowSquareOut size={13} aria-hidden /></a>}
        {company.website && <a className={styles.link} href={company.website} target="_blank" rel="noopener noreferrer">Website <ArrowSquareOut size={13} aria-hidden /></a>}
      </span>
    </div>

    <dl className={styles.facts}>
      <div><dt>Status</dt><dd><span className={styles.health}><span className={styles.dot} data-health={health} aria-hidden />{healthLabels[health]}</span></dd></div>
      <div><dt>Last checked</dt><dd>{company.last_polled_at ? timeAgo(company.last_polled_at) : "Never"}</dd></div>
      {failures > 0 && <div><dt>Failed</dt><dd>{failures === 1 ? "Last check" : `${failures} checks in a row`}</dd></div>}
      {company.quarantined_at && <div><dt>Paused since</dt><dd>{shortDate(company.quarantined_at)} · retried once a day</dd></div>}
    </dl>

    {(health === "failing" || health === "paused") && company.last_poll_error && <div className={styles.error}>
      <p className={styles.errorTitle}>{friendlyPollError(company.last_poll_error)}</p>
      {friendlyPollError(company.last_poll_error) !== company.last_poll_error && <p className={styles.errorRaw}>{company.last_poll_error}</p>}
    </div>}

    <div className={styles.controls}>
      <label className={styles.onRow}>
        <span>Checked for jobs</span>
        <Switch label={`Enable ${company.name}`} checked={Boolean(company.enabled)} onCheckedChange={onEnabled} />
      </label>
      <Button size="small" disabled={poll.isPending || !company.enabled} onClick={checkNow}>{poll.isPending ? "Checking…" : "Check now"}</Button>
    </div>

    <EditSource company={company} />

    <div className={styles.danger}>
      <Button size="small" variant="plain" onClick={() => setRemoving(true)}>Remove source…</Button>
    </div>
    <RemoveSource company={removing ? company : null} onClose={() => setRemoving(false)} onRemoved={onRemoved} />
  </>;
}

/** "Verify": asks the API to read the board and reports what it found. */
function useVerification() {
  const verify = useVerifySource();
  const [result, setResult] = useState<{ tone: "good" | "bad"; message: string } | null>(null);
  const run = (atsType: PollableCompanySourceType, slug: string) => {
    setResult(null);
    verify.mutate({ ats_type: atsType, ats_slug: slug.trim() }, {
      onSuccess: (outcome) => setResult(outcome.ok
        ? { tone: "good", message: `${outcome.total_jobs ?? 0} jobs found${outcome.sample_jobs?.[0]?.title ? ` · ${outcome.sample_jobs[0].title}` : ""}` }
        : { tone: "bad", message: outcome.error ?? "Verification failed" }),
      onError: () => setResult({ tone: "bad", message: "Couldn't verify that source. Try again." }),
    });
  };
  const notice = result && <p className={styles.notice} data-tone={result.tone} role="status">{result.message}</p>;
  return { run, pending: verify.isPending, notice, reset: () => setResult(null) };
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return <div className={styles.field}><span className={styles.label} aria-hidden>{label}</span>{children}</div>;
}

function SourceFields({ atsType, slug, onAtsType, onSlug, legacy }: {
  atsType: string;
  slug: string;
  onAtsType: (value: PollableCompanySourceType) => void;
  onSlug: (value: string) => void;
  legacy?: boolean;
}) {
  const input = companySourceInput(atsType);
  const options = [
    ...(legacy ? [{ value: atsType, label: `${companySourceLabel(atsType)} (legacy)` }] : []),
    ...POLLABLE_COMPANY_SOURCE_TYPES.map((type) => ({ value: type as string, label: companySourceLabel(type) })),
  ];
  return <>
    <Labelled label="ATS">
      <Select label="ATS" value={atsType} options={options}
        onChange={(value) => { if (isPollableCompanySourceType(value)) onAtsType(value); }} />
    </Labelled>
    {legacy && <p className={styles.notice} data-tone="bad">Choose a supported ATS to migrate this source.</p>}
    <Labelled label={input.label}>
      <TextField look="compact" aria-label={input.label} type={input.type} value={slug} placeholder={input.placeholder} onChange={onSlug} />
    </Labelled>
  </>;
}

function AddSource({ onAdded }: { onAdded: (created: Company) => void }) {
  const create = useCreateCompany();
  const verification = useVerification();
  const [name, setName] = useState("");
  const [atsType, setAtsType] = useState<PollableCompanySourceType>("greenhouse");
  const [slug, setSlug] = useState("");
  const [website, setWebsite] = useState("");
  const ready = name.trim() !== "" && slug.trim() !== "";
  const submit = () => create.mutate({ name: name.trim(), ats_type: atsType, ats_slug: slug.trim(), website: website.trim() || undefined }, {
    onSuccess: (created) => { toast.success(`${created.name} added`); onAdded(created); },
    onError: () => toast.error("Couldn't add that source. Try again."),
  });
  return <form className={styles.form} onSubmit={(event) => { event.preventDefault(); if (ready && !create.isPending) submit(); }}>
    <Labelled label="Company name">
      <TextField look="compact" aria-label="Company name" value={name} placeholder="Stripe" autoFocus onChange={setName} />
    </Labelled>
    <SourceFields atsType={atsType} slug={slug} onAtsType={(value) => { setAtsType(value); verification.reset(); }}
      onSlug={(value) => { setSlug(value); verification.reset(); }} />
    <Labelled label="Website (optional)">
      <TextField look="compact" aria-label="Website" type="url" value={website} placeholder="https://stripe.com" onChange={setWebsite} />
    </Labelled>
    {verification.notice}
    <div className={styles.formActions}>
      <Button size="small" disabled={!slug.trim() || verification.pending} onClick={() => verification.run(atsType, slug)}>
        {verification.pending ? "Verifying…" : "Verify"}
      </Button>
      <Button size="small" variant="primary" type="submit" disabled={!ready || create.isPending}>{create.isPending ? "Adding…" : "Add source"}</Button>
    </div>
  </form>;
}

/** Edit, then a one-off check so the fix shows at once. */
function EditSource({ company }: { company: Company }) {
  const update = useUpdateCompany();
  const poll = usePollCompany();
  const verification = useVerification();
  const [name, setName] = useState(company.name);
  const [atsType, setAtsType] = useState<string>(company.ats_type);
  const [slug, setSlug] = useState(company.ats_slug);
  const legacy = !isPollableCompanySourceType(atsType);
  const changed = name.trim() !== company.name || atsType !== company.ats_type || slug.trim() !== company.ats_slug;
  const ready = changed && name.trim() !== "" && slug.trim() !== "" && !legacy;

  const save = () => {
    if (!isPollableCompanySourceType(atsType)) return;
    const label = name.trim();
    update.mutate({ id: company.id, name: label, ats_type: atsType, ats_slug: slug.trim() }, {
      onSuccess: () => {
        const key = `company-poll-${company.id}`;
        toast.show({ message: `${label} saved · checking source`, tone: "info", duration: null, dedupeKey: key });
        poll.mutate(company.id, {
          onSuccess: (result) => result.last_poll_status === "error"
            ? toast.error(`${label} is still failing`, { duration: null, dedupeKey: key })
            : toast.success(`${label} fixed${result.new_jobs ? ` · ${result.new_jobs} new jobs` : ""}`, { dedupeKey: key }),
          onError: () => toast.error(`Couldn't check ${label}`, { dedupeKey: key }),
        });
      },
      onError: () => toast.error("Couldn't save that source. Try again."),
    });
  };

  return <form className={styles.form} aria-label="Edit source" onSubmit={(event) => { event.preventDefault(); if (ready && !update.isPending) save(); }}>
    <h3 className={styles.formTitle}>Source</h3>
    <Labelled label="Name">
      <TextField look="compact" aria-label="Name" value={name} onChange={setName} />
    </Labelled>
    <SourceFields atsType={atsType} slug={slug} legacy={legacy}
      onAtsType={(value) => { setAtsType(value); verification.reset(); }} onSlug={(value) => { setSlug(value); verification.reset(); }} />
    {verification.notice}
    <div className={styles.formActions}>
      <Button size="small" disabled={!slug.trim() || legacy || verification.pending}
        onClick={() => isPollableCompanySourceType(atsType) && verification.run(atsType, slug)}>{verification.pending ? "Verifying…" : "Verify"}</Button>
      <Button size="small" variant="primary" type="submit" disabled={!ready || update.isPending}>{update.isPending ? "Saving…" : "Save"}</Button>
    </div>
  </form>;
}

function RemoveSource({ company, onClose, onRemoved }: { company: Company | null; onClose: () => void; onRemoved: () => void }) {
  const remove = useDeleteCompany();
  return <AlertDialog open={company !== null} onOpenChange={(open) => { if (!open) onClose(); }} tone="danger"
    title={company ? `Remove ${company.name}?` : "Remove source?"}
    description="Its jobs stop updating. Turning the source off keeps it for later instead."
    confirmLabel="Remove" pending={remove.isPending}
    onConfirm={() => company && remove.mutate(company.id, {
      onSuccess: () => { toast.success(`${company.name} removed`); onClose(); onRemoved(); },
      onError: () => toast.error("Couldn't remove that source. Try again."),
    })} />;
}
