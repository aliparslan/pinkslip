import { useEffect, useRef, useState } from "react";
import { formatDuration, formatMinutes, parseRunIssues } from "@pinkslip/core/admin-format";
import type { FetchRun, LatencySummary } from "@pinkslip/core/api";
import { MANUAL_SWEEP_BATCHES, useRefreshAllSources, useRunLatency, useRuns } from "@pinkslip/data";
import { toast } from "../../kit";
import { Button, DataTable, DataTableOpen, DetailPane, TableScreen, ToolbarButton } from "../../ui";
import { holdsKeys } from "../keys/global-keys";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Runs.module.css";

const runDate = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const statusLabel = (run: FetchRun) => run.status === "error" ? "Completed with errors" : run.status === "running" ? "Running" : "Completed";
const spread = (summary: LatencySummary) => `${formatMinutes(summary.p50_minutes)} · ${formatMinutes(summary.p95_minutes)}`;

type Open = { kind: "run"; id: string } | { kind: "log" } | null;

/**
 * Manage's Runs at a computer (owner, 2026-12-04): Run now in the toolbar,
 * alert speed per poll tier as a small table, then the recent fetch runs on
 * one line each. A run opens in the pane with every failing source; the
 * latest manual poll's log opens there too. J and K step the runs.
 */
export function Runs() {
  const runs = useRuns();
  const latency = useRunLatency();
  const [batch, setBatch] = useState<number | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const refresh = useRefreshAllSources(setBatch);
  const runNow = () => refresh.mutate(undefined, {
    onSuccess: ({ polled, found }) => toast.success(`Polled ${polled} companies · ${found} new jobs`),
    onError: () => toast.error("The poll stopped early. Try again."),
    onSettled: () => setBatch(null),
  });

  const list = runs.data ?? [];
  const order = list.map((run) => run.id);
  const opened = open?.kind === "run" ? list.find((run) => run.id === open.id) ?? null : null;
  const log = refresh.data?.log ?? [];

  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing || holdsKeys(event.target)) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const stop = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    const at = opened ? order.indexOf(opened.id) : -1;
    const step = (by: 1 | -1) => {
      const next = order[Math.min(Math.max(at < 0 ? (by === 1 ? 0 : order.length - 1) : at + by, 0), order.length - 1)];
      if (!next) return;
      stop();
      setOpen({ kind: "run", id: next });
      document.querySelector(`[data-run-id="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
    };
    if (key === "j" || key === "ArrowDown") step(1);
    else if (key === "k" || key === "ArrowUp") step(-1);
    else if (key === "Escape" && open) { stop(); setOpen(null); }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pane = open?.kind === "log" && log.length > 0
    ? <DetailPane title="Latest poll log" onClose={() => setOpen(null)}>
      <div className={styles.log}>{log.map((line, index) => <span key={index}>{line}</span>)}</div>
    </DetailPane>
    : opened && <DetailPane title={runDate(opened.started_at)} onClose={() => setOpen(null)}>
      <RunDetail run={opened} />
    </DetailPane>;

  return <TableScreen title="Runs" pane={pane} actions={<>
    <span className={styles.status} aria-live="polite">{batch ? `Polling batch ${batch} of ${MANUAL_SWEEP_BATCHES}…` : ""}</span>
    {log.length > 0 && <ToolbarButton onClick={() => setOpen({ kind: "log" })}>Poll log</ToolbarButton>}
    <Button size="small" disabled={refresh.isPending} onClick={runNow}>{refresh.isPending ? "Running…" : "Run every source now"}</Button>
  </>}>
    {latency.data && latency.data.length > 0 && <section className={styles.section} aria-labelledby="runs-speed">
      <h2 id="runs-speed" className={styles.sectionTitle}>Alert speed <span className={styles.sectionNote}>p50 · p95</span></h2>
      <div className={styles.tiers}>
        <DataTable label="Alert speed">
          <colgroup>
            {["tier", "mode", "gap", "delay", "worst", "sources"].map((key) => <col key={key} data-col={key} />)}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" data-col="tier"><span className={styles.head}>Tier</span></th>
              <th scope="col" data-col="mode"><span className={styles.head}>Mode</span></th>
              <th scope="col" data-col="gap"><span className={styles.head}>Polled every</span></th>
              <th scope="col" data-col="delay"><span className={styles.head}>Push after discovery</span></th>
              <th scope="col" data-col="worst"><span className={styles.head}>Worst case</span></th>
              <th scope="col" data-col="sources"><span className={styles.head}>Sources</span></th>
            </tr>
          </thead>
          <tbody>
            {latency.data.map((tier) => <tr key={tier.tier}>
              <td data-col="tier">
                <span className={styles.health}><span className={styles.dot} data-bad={tier.overdue_sources > 0 || undefined} aria-hidden />
                  Tier {tier.tier} · every {formatMinutes(tier.target_interval_minutes)}</span>
              </td>
              <td data-col="mode" className={styles.quiet}>{tier.mode === "queue" ? "Queue" : "Cron"}</td>
              <td data-col="gap" className={styles.quiet}>{spread(tier.poll_gap)}</td>
              <td data-col="delay" className={styles.quiet}>{spread(tier.alert_delay)}</td>
              <td data-col="worst" className={styles.quiet}>{tier.estimated_p95_minutes === null ? "—" : `About ${formatMinutes(tier.estimated_p95_minutes)}`}</td>
              <td data-col="sources" className={styles.quiet}>
                {tier.sources}{tier.overdue_sources > 0 && <span className={styles.bad}> · {tier.overdue_sources} overdue</span>}
              </td>
            </tr>)}
          </tbody>
        </DataTable>
      </div>
    </section>}

    <section className={styles.section} aria-labelledby="runs-recent">
      <h2 id="runs-recent" className={styles.sectionTitle}>Recent runs {runs.data && <span className={styles.sectionNote}>{runs.data.length} loaded</span>}</h2>
      {runs.isPending ? <PageLoading label="Loading runs" />
        : runs.isError ? <div className={styles.failure}><InlineFailure title="Runs didn't load" onRetry={() => void runs.refetch()} retrying={runs.isFetching} /></div>
        : list.length === 0 ? <p className={styles.empty}>No fetch runs yet.</p>
        : <div className={styles.runs}>
          <DataTable label="Recent runs">
            <colgroup>
              {["started", "status", "duration", "sources", "found", "pushes", "failing"].map((key) => <col key={key} data-col={key} />)}
            </colgroup>
            <thead>
              <tr>
                <th scope="col" data-col="started"><span className={styles.head}>Started</span></th>
                <th scope="col" data-col="status"><span className={styles.head}>Status</span></th>
                <th scope="col" data-col="duration"><span className={styles.head}>Took</span></th>
                <th scope="col" data-col="sources"><span className={styles.head}>Sources</span></th>
                <th scope="col" data-col="found"><span className={styles.head}>New jobs</span></th>
                <th scope="col" data-col="pushes"><span className={styles.head}>Pushes</span></th>
                <th scope="col" data-col="failing"><span className={styles.head}>Failing</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((run) => {
                const issues = parseRunIssues(run.errors_json);
                const first = issues[0];
                return <tr key={run.id} data-run-id={run.id} data-open={opened?.id === run.id || undefined}
                  onClick={(event) => { if (!(event.target as HTMLElement).closest("a, button")) setOpen({ kind: "run", id: run.id }); }}>
                  <td data-col="started"><DataTableOpen onClick={() => setOpen({ kind: "run", id: run.id })}>{runDate(run.started_at)}</DataTableOpen></td>
                  <td data-col="status" className={styles.quiet}>
                    <span className={styles.health}><span className={styles.dot} data-bad={run.status === "error" || undefined} data-running={run.status === "running" || undefined} aria-hidden />{statusLabel(run)}</span>
                  </td>
                  <td data-col="duration" className={styles.quiet}>{run.duration_ms === null ? "" : formatDuration(run.duration_ms)}</td>
                  <td data-col="sources" className={styles.quiet}>{run.companies_succeeded} of {run.companies_attempted}</td>
                  <td data-col="found" className={styles.quiet}>{run.new_jobs_found}</td>
                  <td data-col="pushes" className={styles.quiet}>{run.notifications_sent}</td>
                  <td data-col="failing" className={styles.quiet}>
                    {first ? `${first.companyName ? `${first.companyName} · ` : ""}${first.error}${issues.length > 1 ? ` +${issues.length - 1}` : ""}` : ""}
                  </td>
                </tr>;
              })}
            </tbody>
          </DataTable>
        </div>}
    </section>
  </TableScreen>;
}

/** A run in the pane: its numbers, then every source that failed in it. */
function RunDetail({ run }: { run: FetchRun }) {
  const issues = parseRunIssues(run.errors_json);
  return <>
    <dl className={styles.facts}>
      <div><dt>Status</dt><dd>{statusLabel(run)}</dd></div>
      <div><dt>Took</dt><dd>{run.duration_ms === null ? "Still running" : formatDuration(run.duration_ms)}</dd></div>
      <div><dt>Sources</dt><dd>{run.companies_succeeded} of {run.companies_attempted} worked{run.companies_failed > 0 ? ` · ${run.companies_failed} failed` : ""}</dd></div>
      <div><dt>New jobs</dt><dd>{run.new_jobs_found}</dd></div>
      <div><dt>Pushes</dt><dd>{run.notifications_sent}</dd></div>
      <div><dt>Scope</dt><dd>{run.scope}</dd></div>
    </dl>
    {issues.length > 0 && <section className={styles.issues} aria-labelledby={`issues-${run.id}`}>
      <h3 id={`issues-${run.id}`} className={styles.issuesTitle}>{issues.length} failing {issues.length === 1 ? "source" : "sources"}</h3>
      <ul className={styles.issueList}>
        {issues.map((issue, index) => <li key={index}>
          {issue.companyName && <span className={styles.issueName}>{issue.companyName}</span>}
          <span className={styles.issueError}>{issue.error}</span>
        </li>)}
      </ul>
    </section>}
  </>;
}
