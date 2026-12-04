import { useEffect, useRef, useState } from "react";
import { ArrowSquareOut } from "@phosphor-icons/react";
import { describeCall, readableCode as readable } from "@pinkslip/core/admin-format";
import type { ClassificationDisagreement, ClassificationVerdict } from "@pinkslip/core/api";
import { useClassificationReport, useClassificationVerdict } from "@pinkslip/data";
import { toast } from "../../kit";
import { Button, DataTable, DataTableOpen, DetailPane, Kbd, Menu, MenuChoice, TableScreen, ToolbarButton } from "../../ui";
import { holdsKeys } from "../keys/global-keys";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Jev.module.css";

const VERDICTS: { id: ClassificationVerdict; label: string; key: string }[] = [
  { id: "rules", label: "Rules right", key: "1" },
  { id: "jev", label: "Jev right", key: "2" },
  { id: "neither", label: "Both wrong", key: "3" },
  { id: "unclear", label: "Not sure", key: "4" },
];
const verdictLabel = (id: ClassificationVerdict | undefined) => VERDICTS.find((option) => option.id === id)?.label ?? "";

type View = "open" | "reviewed";
const views: { value: View; label: string }[] = [{ value: "open", label: "To review" }, { value: "reviewed", label: "Reviewed" }];

const columns = [
  { key: "job", label: "Job" },
  { key: "company", label: "Company" },
  { key: "rules", label: "Rules" },
  { key: "jev", label: "Jev" },
  { key: "verdict", label: "Verdict" },
] as const;

/**
 * Manage's Jev at a computer (owner, 2026-12-04): how often the rules and
 * Jev (the LLM classifier) agree, in a line of figures, then the jobs they
 * disagreed on as a table. One opens in the pane with each answer side by
 * side; 1 to 4 judge who got it right and open the next. J and K step.
 */
export function Jev() {
  const report = useClassificationReport();
  const verdict = useClassificationVerdict();
  const [view, setView] = useState<View>("open");
  const [selected, setSelected] = useState<string | null>(null);

  const data = report.data;
  const rows = data?.available ? data.disagreements ?? [] : [];
  const open = rows.filter((row) => !row.review);
  const reviewed = rows.filter((row) => row.review);
  const visible = view === "open" ? open : reviewed;
  const order = visible.map((row) => row.cache_key);
  const current = visible.find((row) => row.cache_key === selected) ?? null;

  const judge = (row: ClassificationDisagreement, id: ClassificationVerdict | null) => {
    // Judged from To review: it moves to Reviewed, so the pane goes on to the next.
    if (id && view === "open") {
      const at = order.indexOf(row.cache_key);
      setSelected(order[at + 1] ?? order[at - 1] ?? null);
    }
    verdict.mutate({ cacheKey: row.cache_key, verdict: id }, { onError: () => toast.error("Couldn't save that. Try again.") });
  };

  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing || holdsKeys(event.target)) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const stop = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    const at = current ? order.indexOf(current.cache_key) : -1;
    const step = (by: 1 | -1) => {
      const next = order[Math.min(Math.max(at < 0 ? (by === 1 ? 0 : order.length - 1) : at + by, 0), order.length - 1)];
      if (!next) return;
      stop();
      setSelected(next);
      document.querySelector(`[data-jev-key="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
    };
    const choice = VERDICTS.find((option) => option.key === key);
    if (key === "j" || key === "ArrowDown") step(1);
    else if (key === "k" || key === "ArrowUp") step(-1);
    else if (choice && current && !current.review && !verdict.isPending) { stop(); judge(current, choice.id); }
    else if (key === "Escape" && current) { stop(); setSelected(null); }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const viewLabel = views.find((option) => option.value === view)?.label ?? "";
  const counts = data?.available ? data.counts : null;
  const compared = counts ? counts.agree + counts.rules_only + counts.jev_only : 0;
  const tally = (id: ClassificationVerdict) => reviewed.filter((row) => row.review?.verdict === id).length;

  return <TableScreen title="Jev"
    tools={data?.available && <Menu label="Disagreements" trigger={<ToolbarButton menu aria-label={`Disagreements: ${viewLabel}`}>{viewLabel}</ToolbarButton>}>
      {views.map((option) => <MenuChoice key={option.value} on={view === option.value} onSelect={() => { setView(option.value); setSelected(null); }}>
        <span className={styles.choice}>{option.label}<span className={styles.choiceCount}>{option.value === "open" ? open.length : reviewed.length}</span></span>
      </MenuChoice>)}
    </Menu>}
    actions={data?.available && <span className={styles.spend}>${(data.month_spent_usd ?? 0).toFixed(2)} of ${(data.monthly_budget_usd ?? 0).toFixed(2)} this month</span>}
    pane={current && <DetailPane title={current.title ?? "Untitled listing"} onClose={() => setSelected(null)}>
      <Disagreement row={current} pending={verdict.isPending} onJudge={(id) => judge(current, id)} />
    </DetailPane>}>
    {report.isPending ? <PageLoading label="Loading Jev comparisons" />
      : report.isError ? <div className={styles.failure}><InlineFailure title="Comparisons didn't load" onRetry={() => void report.refetch()} retrying={report.isFetching} /></div>
      : !data?.available ? <p className={styles.note}>Run the latest database migration to review Jev comparisons.</p>
      : <>
        {compared === 0
          ? <p className={styles.note}>No jobs compared yet. Jev checks a sample of new listings four times an hour.</p>
          : <dl className={styles.figures} aria-label="Rules vs Jev">
            <div><dt>Same call</dt><dd>{counts?.agree ?? 0} of {compared}</dd></div>
            <div><dt>Rules took, Jev would skip</dt><dd>{counts?.rules_only ?? 0}</dd></div>
            <div><dt>Jev took, rules skipped</dt><dd>{counts?.jev_only ?? 0}</dd></div>
            {counts && counts.jev_unsure > 0 && <div><dt>Jev unsure</dt><dd>{counts.jev_unsure}</dd></div>}
            {reviewed.length > 0 && <div><dt>Your reviews</dt><dd>Rules {tally("rules")} · Jev {tally("jev")} · both wrong {tally("neither")}</dd></div>}
          </dl>}
        {visible.length === 0
          ? <p className={styles.note}>{view === "open" ? "Nothing to review." : "No reviews yet."}</p>
          : <div className={styles.list}>
            <DataTable label="Disagreements">
              <colgroup>{columns.map((column) => <col key={column.key} data-col={column.key} />)}</colgroup>
              <thead>
                <tr>{columns.map((column) => <th key={column.key} scope="col" data-col={column.key}><span className={styles.head}>{column.label}</span></th>)}</tr>
              </thead>
              <tbody>
                {visible.map((row) => <tr key={row.cache_key} data-jev-key={row.cache_key} data-open={current?.cache_key === row.cache_key || undefined}
                  onClick={(event) => { if (!(event.target as HTMLElement).closest("a, button")) setSelected(row.cache_key); }}>
                  <td data-col="job"><DataTableOpen onClick={() => setSelected(row.cache_key)}>{row.title ?? "Untitled listing"}</DataTableOpen></td>
                  <td data-col="company" className={styles.quiet}>{row.company}</td>
                  <td data-col="rules" className={styles.call} data-include={row.rules.decision === "include" || undefined}>{describeCall(row.rules)}</td>
                  <td data-col="jev" className={styles.call} data-include={row.jev.decision === "include" || undefined}>{describeCall(row.jev)}</td>
                  <td data-col="verdict" className={styles.quiet}>{verdictLabel(row.review?.verdict)}</td>
                </tr>)}
              </tbody>
            </DataTable>
          </div>}
      </>}
  </TableScreen>;
}

/** A disagreement in the pane: both calls, every answer side by side, the verdict. */
function Disagreement({ row, pending, onJudge }: { row: ClassificationDisagreement; pending: boolean; onJudge: (id: ClassificationVerdict | null) => void }) {
  return <>
    <p className={styles.meta}>{row.location ? `${row.company} · ${row.location}` : row.company}</p>
    <dl className={styles.calls}>
      <div className={styles.callBox} data-include={row.rules.decision === "include" || undefined}><dt>Rules</dt><dd>{describeCall(row.rules)}</dd></div>
      <div className={styles.callBox} data-include={row.jev.decision === "include" || undefined}><dt>Jev</dt><dd>{describeCall(row.jev)}</dd></div>
    </dl>
    {row.truncated && <p className={styles.meta}>Jev only saw the first 12,000 characters of this posting.</p>}
    <table className={styles.compare}>
      <thead><tr><th scope="col"><span hidden>Field</span></th><th scope="col">Rules</th><th scope="col">Jev</th></tr></thead>
      <tbody>
        {row.fields.map((field) => <tr key={field.field} data-mismatch={field.mismatch || undefined}>
          <th scope="row">{field.label}</th>
          <td>{readable(field.rules)}</td>
          <td>{readable(field.jev)}{field.confidence === null ? "" : ` · ${Math.round(field.confidence * 100)}%`}</td>
        </tr>)}
      </tbody>
    </table>
    {row.job_url && <a className={styles.link} href={row.job_url} target="_blank" rel="noopener noreferrer">Posting <ArrowSquareOut size={13} aria-hidden /></a>}
    <div className={styles.decide}>
      {row.review
        ? <div className={styles.buttons}>
          <span className={styles.verdict}>{verdictLabel(row.review.verdict)}</span>
          <Button size="small" disabled={pending} onClick={() => onJudge(null)}>Change</Button>
        </div>
        : <>
          <div className={styles.verdicts} role="group" aria-label="Who got it right?">
            {VERDICTS.map((option) => <Button key={option.id} size="small" fullWidth disabled={pending} onClick={() => onJudge(option.id)}>{option.label}</Button>)}
          </div>
          <p className={styles.keys}>
            {VERDICTS.map((option) => <span key={option.id}><Kbd keys={[option.key]} /> {option.label}</span>)}
          </p>
        </>}
    </div>
  </>;
}
