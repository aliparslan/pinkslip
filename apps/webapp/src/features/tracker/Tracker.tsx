import { Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Path } from "@phosphor-icons/react";
import type { Application } from "@pinkslip/core/api";
import { useApplications, useRemoveApplication, useUpdateApplication } from "@pinkslip/data";
import { AlertDialog, toast, VisuallyHidden } from "../../kit";
import { ButtonLink, CompanyLogo, Menu, MenuChoice, MenuItem, PickBox, SortButton, StageMark, Text, ToolbarButton } from "../../ui";
import { useProvideCommands } from "../commands/registry";
import { holdsKeys } from "../keys/global-keys";
import { PageFailure, PageLoading } from "../states/LoadStates";
import {
  companyName, firstDirection, groupOf, jobTitle, MOVE_TO, movedAge, nextStep, shortDate, sortApplications, stageGroupLabels, stageLabel,
  STAGE_GROUPS, type SortDirection, type SortKey, type StageGroup,
} from "./tracker-facts";
import { rememberTrackerOrder } from "./tracker-order";
import styles from "./Tracker.module.css";

const columns: readonly { key: SortKey; label: string }[] = [
  { key: "company", label: "Company" },
  { key: "role", label: "Role" },
  { key: "stage", label: "Stage" },
  { key: "moved", label: "Last moved" },
  { key: "next", label: "Next step" },
  { key: "applied", label: "Applied" },
];

const plural = (count: number) => (count === 1 ? "application" : "applications");

/**
 * Tracker as a table for the weekly tidy (docs/web-people-and-tasks-2026-11-12.md,
 * task 4): every application with when it last moved, newest first, a stage
 * filter in the URL, and picks to move or remove several at once. No charts,
 * goals or streaks.
 */
export function Tracker({ stage }: { stage?: StageGroup }) {
  const navigate = useNavigate();
  const applications = useApplications();
  const update = useUpdateApplication();
  const remove = useRemoveApplication();
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({ key: "moved", direction: "desc" });
  const [picks, setPicks] = useState<ReadonlySet<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  // The row the mouse is over or the keys last stepped to: X and Enter act on it.
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [now] = useState(() => Date.now());

  const all = applications.data;
  const counts = useMemo(() => {
    const by = new Map<StageGroup, number>(STAGE_GROUPS.map((group) => [group, 0]));
    for (const application of all ?? []) by.set(groupOf(application.stage), (by.get(groupOf(application.stage)) ?? 0) + 1);
    return by;
  }, [all]);
  const shown = useMemo(
    () => sortApplications((all ?? []).filter((application) => !stage || groupOf(application.stage) === stage), sort.key, sort.direction),
    [all, stage, sort],
  );
  const order = useMemo(() => shown.map((application) => application.id), [shown]);
  // Picks that a filter hides don't count.
  const picked = useMemo(() => shown.filter((application) => picks.has(application.id)), [shown, picks]);

  const clear = useCallback(() => { setPicks(new Set()); setAnchor(null); }, []);
  const setStage = (next: StageGroup | undefined) => {
    clear();
    void navigate({ to: "/tracker", search: next ? { stage: next } : {}, replace: true });
  };
  const sortBy = (key: SortKey) => setSort((current) => current.key === key
    ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
    : { key, direction: firstDirection(key) });

  const toggle = useCallback((id: string, range: boolean) => {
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

  const open = useCallback((id: string) => void navigate({ to: "/tracker/$applicationId", params: { applicationId: id } }), [navigate]);
  // The application page steps through these rows (tracker-order.ts).
  useEffect(() => rememberTrackerOrder(order), [order]);

  const moveTo = useCallback((target: { stage: Application["stage"]; label: string }) => {
    const ids = picked.map((application) => application.id);
    void Promise.allSettled(ids.map((id) => update.mutateAsync({ id, stage: target.stage }))).then((results) => {
      const moved = results.filter((result) => result.status === "fulfilled").length;
      if (moved < ids.length) toast.error("Couldn't move every application. Try again.");
      else toast.success(`${moved === 1 ? "1 application" : `${moved} applications`} moved to ${target.label}`);
      clear();
    });
  }, [picked, update, clear]);

  const removePicked = () => {
    const targets = picked.map((application) => ({ id: application.id, jobId: application.job_id }));
    void Promise.allSettled(targets.map((target) => remove.mutateAsync(target))).then((results) => {
      const gone = results.filter((result) => result.status === "fulfilled").length;
      setConfirming(false);
      clear();
      if (gone < targets.length) toast.error("Couldn't remove every application. Try again.");
      else toast.success(gone === 1 ? "Application removed" : `${gone} applications removed`);
    });
  };

  useProvideCommands("tracker", picked.length > 0 ? {
    count: picked.length,
    moveTo: MOVE_TO.map((target) => ({ label: target.label, run: () => moveTo(target) })),
    remove: () => setConfirming(true),
    clear,
  } : null);

  // The keys: J and K step the row, X picks it, Enter opens it, ⌘A picks all
  // shown, Escape lets go. Another handler (the site's keys) runs first.
  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.isComposing || holdsKeys(event.target)) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const stop = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    if ((event.metaKey || event.ctrlKey) && key === "a" && !event.shiftKey) {
      if (order.length === 0) return;
      stop();
      setPicks(new Set(order));
      return;
    }
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    const at = currentId ? order.indexOf(currentId) : -1;
    const step = (by: 1 | -1) => {
      const next = order[Math.min(Math.max(at < 0 ? (by === 1 ? 0 : order.length - 1) : at + by, 0), order.length - 1)];
      if (!next) return;
      stop();
      setCurrentId(next);
      document.querySelector(`[data-application-id="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
    };
    if (key === "j" || key === "ArrowDown") step(1);
    else if (key === "k" || key === "ArrowUp") step(-1);
    else if (key === "x" && currentId && at >= 0) { stop(); toggle(currentId, false); }
    else if (key === "Enter" && currentId && at >= 0 && !(event.target as HTMLElement | null)?.closest("a, button, [role=checkbox]")) { stop(); open(currentId); }
    else if (key === "Escape" && picks.size > 0) { stop(); clear(); }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filterLabel = stage ? stageGroupLabels[stage] : "All";
  const empty = !applications.isPending && !applications.isError && shown.length === 0;

  return <section className={styles.root} aria-labelledby="tracker-title">
    <div className={styles.bar}>
      <h1 id="tracker-title" className={styles.title}>Tracker</h1>
      <Menu label="Stage" trigger={<ToolbarButton menu aria-label={`Stage: ${filterLabel}`}>{filterLabel}</ToolbarButton>}>
        <MenuChoice on={!stage} onSelect={() => setStage(undefined)}><span className={styles.choice}>All<span className={styles.choiceCount}>{all?.length ?? 0}</span></span></MenuChoice>
        {STAGE_GROUPS.map((group) => <MenuChoice key={group} on={stage === group} onSelect={() => setStage(group)}>
          <span className={styles.choice}>{stageGroupLabels[group]}<span className={styles.choiceCount}>{counts.get(group)}</span></span>
        </MenuChoice>)}
      </Menu>
      <span className={styles.spacer} />
      {picked.length > 0 && <div className={styles.picks} role="toolbar" aria-label="Picked applications">
        <span className={styles.picked} role="status">{picked.length} picked</span>
        <Menu align="end" label="Move to" trigger={<ToolbarButton menu>Move to…</ToolbarButton>}>
          {MOVE_TO.map((target) => <MenuItem key={target.stage} icon={Path} onSelect={() => moveTo(target)}>{target.label}</MenuItem>)}
        </Menu>
        <ToolbarButton tone="danger" onClick={() => setConfirming(true)}>Remove</ToolbarButton>
        <ToolbarButton onClick={clear}>Clear</ToolbarButton>
      </div>}
    </div>

    {applications.isPending ? <PageLoading label="Loading your applications" />
      : applications.isError && !all ? <PageFailure title="Tracker didn't load" onRetry={() => void applications.refetch()} retrying={applications.isFetching} />
      : empty ? <div className={styles.empty}>
        <div className={styles.note}>
          <Text role="subhead" weight="medium">Nothing here yet</Text>
          <Text role="subhead" tone="ink-2">{stage ? "No application is at this stage." : "Save a job or apply to one."}</Text>
          <ButtonLink size="small" render={(props) => <Link to="/jobs" {...props} />}>Browse jobs</ButtonLink>
        </div>
      </div>
      : <table className={styles.table} aria-label="Applications" data-picking={picked.length > 0 || undefined}>
        <colgroup>
          <col className={styles.colPick} />
          {columns.map((column) => <col key={column.key} data-col={column.key} />)}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={styles.pickHead}><VisuallyHidden>Pick</VisuallyHidden></th>
            {columns.map((column) => <th key={column.key} scope="col" data-col={column.key}
              aria-sort={sort.key === column.key ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
              <SortButton direction={sort.key === column.key ? sort.direction : null} onClick={() => sortBy(column.key)}>{column.label}</SortButton>
            </th>)}
          </tr>
        </thead>
        <tbody>
          {shown.map((application) => {
            const company = companyName(application);
            const next = nextStep(application);
            const isPicked = picks.has(application.id);
            return <tr key={application.id} data-application-id={application.id} data-picked={isPicked || undefined}
              data-current={currentId === application.id || undefined}
              onMouseEnter={() => setCurrentId(application.id)}
              onClick={(event) => { if (!(event.target as HTMLElement).closest("a, button")) open(application.id); }}>
              <td className={styles.pick}>
                <PickBox checked={isPicked} label={`Pick ${company}`} onToggle={({ shift }) => toggle(application.id, shift)} />
              </td>
              <td data-col="company">
                <span className={styles.company}>
                  <CompanyLogo name={company} domain={application.company_domain ?? application.job?.company_domain} size="card" />
                  <Link to="/tracker/$applicationId" params={{ applicationId: application.id }} className={styles.name}>{company}</Link>
                </span>
              </td>
              <td data-col="role" className={styles.role}>{jobTitle(application)}</td>
              <td data-col="stage" className={styles.quiet}><span className={styles.stage}><StageMark stage={application.stage} />{stageLabel(application.stage)}</span></td>
              <td data-col="moved" className={styles.quiet} title={shortDate(application.stage_changed_at)}>{movedAge(application.stage_changed_at, now)}</td>
              <td data-col="next" className={styles.quiet}>{next ? `${next.label} · ${next.date}` : ""}</td>
              <td data-col="applied" className={styles.quiet}>{application.applied_at ? shortDate(application.applied_at) : ""}</td>
            </tr>;
          })}
        </tbody>
      </table>}

    <AlertDialog open={confirming} onOpenChange={setConfirming} tone="danger" pending={remove.isPending}
      title={picked.length === 1 ? "Remove this application?" : `Remove ${picked.length} ${plural(picked.length)}?`}
      description="They leave Tracker for good, with their notes and steps. The jobs stay in Jobs."
      confirmLabel="Remove" onConfirm={removePicked} />
  </section>;
}
