import { useState } from "react";
import { formatDuration, formatMinutes, parseRunIssues, type RunIssue } from "@pinkslip/core/admin-format";
import type { FetchRun } from "@pinkslip/core/api";
import { MANUAL_SWEEP_BATCHES, useRefreshAllSources, useRunLatency, useRuns } from "@pinkslip/data";
import { Disclosure, toast } from "../../kit";
import { Button, SettingsGroup, SettingsPage, SettingsRow } from "../../ui";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Admin.module.css";

const runDate = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Issue({ issue }: { issue: RunIssue }) {
  return <div className={styles.issue}>
    {issue.companyName && <strong className={styles.name}>{issue.companyName}</strong>}
    <span className={styles.meta}>{issue.error}</span>
  </div>;
}

function RunEntry({ run }: { run: FetchRun }) {
  const issues = parseRunIssues(run.errors_json);
  return <>
    <div className={styles.entryHead}>
      <span className={styles.runTitle}>
        <span className={styles.status} data-bad={run.status === "error" || undefined} aria-hidden />
        <span className={styles.name}>{run.status === "error" ? "Completed with errors" : run.status === "running" ? "Running" : "Completed"}</span>
      </span>
      <span className={styles.tag}>{run.notifications_sent} {run.notifications_sent === 1 ? "push" : "pushes"}</span>
    </div>
    <span className={styles.line}>
      {run.new_jobs_found} new · {run.companies_succeeded}/{run.companies_attempted} sources · {formatDuration(run.duration_ms)}
    </span>
    <span className={styles.meta}>{runDate(run.started_at)}</span>
    {issues.slice(0, 2).map((issue, index) => <Issue key={index} issue={issue} />)}
    {issues.length > 2 && <Disclosure summary={`${issues.length - 2} more failing ${issues.length - 2 === 1 ? "source" : "sources"}`}>
      <div className={styles.entryCopy}>{issues.slice(2).map((issue, index) => <Issue key={index} issue={issue} />)}</div>
    </Disclosure>}
  </>;
}

/** `RunsSection.svelte`: run every source now, alert speed per poll tier, and
 * the recent fetch runs with their failing sources. */
export function Runs() {
  const runs = useRuns();
  const latency = useRunLatency();
  const [batch, setBatch] = useState<number | null>(null);
  const refresh = useRefreshAllSources(setBatch);
  const runNow = () => refresh.mutate(undefined, {
    onSuccess: ({ polled, found }) => toast.success(`Polled ${polled} companies · ${found} new jobs`),
    onError: () => toast.error("The poll stopped early. Try again."),
    onSettled: () => setBatch(null),
  });

  return <SettingsPage title="Runs">
    <SettingsGroup>
      <SettingsRow label="Refresh every source"
        detail={<span aria-live="polite">{batch ? `Polling batch ${batch} of ${MANUAL_SWEEP_BATCHES}…` : "Run the full company poll now."}</span>}>
        <Button size="small" disabled={refresh.isPending} onClick={runNow}>{refresh.isPending ? "Running…" : "Run now"}</Button>
      </SettingsRow>
      {refresh.data && refresh.data.log.length > 0 && <div className={styles.entry}>
        <Disclosure summary="Latest poll log">
          <div className={styles.log}>{refresh.data.log.slice(0, 8).map((line, index) => <span key={index}>{line}</span>)}</div>
        </Disclosure>
      </div>}
    </SettingsGroup>

    {latency.data && latency.data.length > 0 && <SettingsGroup title="Alert speed" action={<span className={styles.aside}>p50 · p95</span>} list>
      {latency.data.map((tier) => <li key={tier.tier} className={styles.item}>
        <div className={styles.entry}>
          <div className={styles.entryHead}>
            <span className={styles.runTitle}>
              <span className={styles.status} data-bad={tier.overdue_sources > 0 || undefined} aria-hidden />
              <span className={styles.name}>Tier {tier.tier} · every {formatMinutes(tier.target_interval_minutes)}</span>
            </span>
            <span className={styles.tag}>{tier.mode === "queue" ? "Queue" : "Cron"}</span>
          </div>
          <span className={styles.line}>
            Polled every {formatMinutes(tier.poll_gap.p50_minutes)} · {formatMinutes(tier.poll_gap.p95_minutes)}.
            Push {formatMinutes(tier.alert_delay.p50_minutes)} · {formatMinutes(tier.alert_delay.p95_minutes)} after discovery
          </span>
          <span className={styles.meta}>
            {tier.estimated_p95_minutes !== null && `Worst case about ${formatMinutes(tier.estimated_p95_minutes)} · `}
            {tier.sources} sources
            {tier.overdue_sources > 0 && <span className={styles.bad}> · {tier.overdue_sources} overdue</span>}
          </span>
        </div>
      </li>)}
    </SettingsGroup>}

    {runs.isPending ? <PageLoading label="Loading runs" />
      : runs.isError ? <InlineFailure title="Runs didn't load" onRetry={() => void runs.refetch()} retrying={runs.isFetching} />
      : <SettingsGroup title="Recent runs" action={<span className={styles.aside}>{runs.data.length} loaded</span>} list>
        {runs.data.length === 0
          ? <li className={styles.item}><p className={styles.empty}>No fetch runs yet.</p></li>
          : runs.data.slice(0, 12).map((run) => <li key={run.id} className={styles.item}>
            <div className={styles.entry}><RunEntry run={run} /></div>
          </li>)}
      </SettingsGroup>}
  </SettingsPage>;
}
