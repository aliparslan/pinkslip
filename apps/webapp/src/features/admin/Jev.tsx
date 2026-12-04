import { useState } from "react";
import { ArrowSquareOut } from "@phosphor-icons/react";
import { describeCall, readableCode as readable } from "@pinkslip/core/admin-format";
import type { ClassificationDisagreement, ClassificationVerdict } from "@pinkslip/core/api";
import { useClassificationReport, useClassificationVerdict } from "@pinkslip/data";
import { Disclosure, toast } from "../../kit";
import { Button, Segmented, SettingsGroup, SettingsPage } from "../../ui";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Admin.module.css";

const VERDICTS: { id: ClassificationVerdict; label: string }[] = [
  { id: "rules", label: "Rules right" },
  { id: "jev", label: "Jev right" },
  { id: "neither", label: "Both wrong" },
  { id: "unclear", label: "Not sure" },
];

type View = "open" | "reviewed";

/** `JevSection.svelte`: how often the rules and Jev (the LLM classifier)
 * agree, and each disagreement to judge: who got it right. */
export function Jev() {
  const report = useClassificationReport();
  const verdict = useClassificationVerdict();
  const [view, setView] = useState<View>("open");

  if (report.isPending) return <SettingsPage title="Jev"><PageLoading label="Loading Jev comparisons" /></SettingsPage>;
  if (report.isError) {
    return <SettingsPage title="Jev"><InlineFailure title="Comparisons didn't load" onRetry={() => void report.refetch()} retrying={report.isFetching} /></SettingsPage>;
  }
  const data = report.data;
  if (!data.available) {
    return <SettingsPage title="Jev"><p className={styles.aside}>Run the latest database migration to review Jev comparisons.</p></SettingsPage>;
  }

  const rows = data.disagreements ?? [];
  const open = rows.filter((row) => !row.review);
  const reviewed = rows.filter((row) => row.review);
  const counts = data.counts;
  const compared = counts ? counts.agree + counts.rules_only + counts.jev_only : 0;
  const tally = (id: ClassificationVerdict) => reviewed.filter((row) => row.review?.verdict === id).length;
  const judge = (row: ClassificationDisagreement, id: ClassificationVerdict | null) =>
    verdict.mutate({ cacheKey: row.cache_key, verdict: id }, { onError: () => toast.error("Couldn't save that. Try again.") });
  const visible = view === "open" ? open : reviewed;

  return <SettingsPage title="Jev">
    <SettingsGroup title="Rules vs Jev"
      action={<span className={styles.aside}>${(data.month_spent_usd ?? 0).toFixed(2)} of ${(data.monthly_budget_usd ?? 0).toFixed(2)} this month</span>}>
      <div className={styles.summary}>
        {compared === 0
          ? <span>No jobs compared yet. Jev checks a sample of new listings four times an hour.</span>
          : <>
            <span><strong className={styles.name}>{counts?.agree ?? 0} of {compared}</strong> compared jobs got the same call. The rules took {counts?.rules_only ?? 0} that Jev would skip, and Jev took {counts?.jev_only ?? 0} that the rules skipped.</span>
            <span className={styles.meta}>
              {reviewed.length > 0
                ? `You've reviewed ${reviewed.length}: rules right ${tally("rules")}, Jev right ${tally("jev")}, both wrong ${tally("neither")}.`
                : "Review the disagreements below to measure who's more often right."}
              {counts && counts.jev_unsure > 0 && ` Jev was unsure on ${counts.jev_unsure}.`}
            </span>
          </>}
      </div>
    </SettingsGroup>

    <SettingsGroup title="Disagreements" action={<Segmented<View> label="Disagreements" value={view} onChange={setView} options={[
      { value: "open", label: `To review ${open.length}` },
      { value: "reviewed", label: `Reviewed ${reviewed.length}` },
    ]} />}>
      {visible.length === 0
        ? <p className={styles.empty}>{view === "open" ? "Nothing to review." : "No reviews yet."}</p>
        : <ul className={styles.list}>
          {visible.map((row) => <li key={row.cache_key} className={styles.item}>
            <div className={styles.entry} aria-busy={verdict.isPending && verdict.variables?.cacheKey === row.cache_key ? true : undefined}>
              <span className={styles.entryCopy}>
                <span className={styles.name}>{row.title ?? "Untitled listing"}</span>
                <span className={styles.meta}>{row.location ? `${row.company} · ${row.location}` : row.company}</span>
              </span>
              <dl className={styles.calls}>
                <div className={styles.call} data-include={row.rules.decision === "include" || undefined}><dt>Rules</dt><dd>{describeCall(row.rules)}</dd></div>
                <div className={styles.call} data-include={row.jev.decision === "include" || undefined}><dt>Jev</dt><dd>{describeCall(row.jev)}</dd></div>
              </dl>
              {row.truncated && <span className={styles.meta}>Jev only saw the first 12,000 characters of this posting.</span>}
              <Disclosure summary="Compare answers">
                <table className={styles.table}>
                  <thead><tr><th scope="col"><span hidden>Field</span></th><th scope="col">Rules</th><th scope="col">Jev</th></tr></thead>
                  <tbody>
                    {row.fields.map((field) => <tr key={field.field} data-mismatch={field.mismatch || undefined}>
                      <th scope="row">{field.label}</th>
                      <td>{readable(field.rules)}</td>
                      <td>{readable(field.jev)}{field.confidence === null ? "" : ` · ${Math.round(field.confidence * 100)}%`}</td>
                    </tr>)}
                  </tbody>
                </table>
              </Disclosure>
              {row.job_url && <div className={styles.links}>
                <a className={styles.link} href={row.job_url} target="_blank" rel="noopener noreferrer"><ArrowSquareOut size={15} aria-hidden /> Posting</a>
              </div>}
              {row.review
                ? <div className={styles.actions}>
                  <span className={styles.name}>{VERDICTS.find((option) => option.id === row.review?.verdict)?.label}</span>
                  <Button size="small" disabled={verdict.isPending} onClick={() => judge(row, null)}>Change</Button>
                </div>
                : <div className={styles.actions} role="group" aria-label="Who got it right?">
                  {VERDICTS.map((option) => <Button key={option.id} size="small" disabled={verdict.isPending} onClick={() => judge(row, option.id)}>{option.label}</Button>)}
                </div>}
            </div>
          </li>)}
        </ul>}
    </SettingsGroup>
  </SettingsPage>;
}
