import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowSquareOut, Check } from "@phosphor-icons/react";
import { readableCode as readable, REVIEW_REASONS } from "@pinkslip/core/admin-format";
import type { ContentReport, FeedbackSubmission, JobReview } from "@pinkslip/core/api";
import { timeAgo } from "@pinkslip/core/utils";
import {
  useFeedbackInbox, useJobReviews, useModerateFeedback, useModerateReport, useModerateReview, useRefreshInbox, useReports,
} from "@pinkslip/data";
import { toast, UNDO_TOAST_DURATION } from "../../kit";
import {
  Button, DataTable, DataTableOpen, DetailPane, EmptyNote, Kbd, Menu, MenuChoice, TableScreen, TextField, ToolbarButton,
} from "../../ui";
import { holdsKeys } from "../keys/global-keys";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Inbox.module.css";

const failed = () => toast.error("Couldn't update that. Try again.");

/** One thing waiting on the admin, whatever kind it is. */
type Entry =
  | { kind: "feedback"; id: string; item: FeedbackSubmission }
  | { kind: "report"; id: string; item: ContentReport }
  | { kind: "review"; id: string; item: JobReview };
type Kind = Entry["kind"];

const kindLabels: Record<Kind, string> = { feedback: "Feedback", report: "Report", review: "Review" };
const kindFilters: { value: Kind | "all"; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "feedback", label: "Feedback" },
  { value: "report", label: "Listing reports" },
  { value: "review", label: "Needs review" },
];

// "feature_request" reads "Feature request".
const sentence = (code: string) => { const words = readable(code); return words.charAt(0).toUpperCase() + words.slice(1); };
const reasonOf = (code: string) => REVIEW_REASONS[code] ?? sentence(code);

const titleOf = (entry: Entry) =>
  entry.kind === "feedback" ? entry.item.title
    : entry.kind === "report" ? entry.item.job_title ?? entry.item.company_name ?? "Unknown listing"
    : entry.item.title;

const fromOf = (entry: Entry) =>
  entry.kind === "feedback" ? entry.item.user_name || "User"
    : entry.kind === "report" ? (entry.item.job_title ? entry.item.company_name ?? "" : "")
    : [entry.item.company_name, entry.item.location].filter(Boolean).join(" · ");

const whyOf = (entry: Entry) =>
  entry.kind === "feedback" ? `${sentence(entry.item.submission_type)}${entry.item.status === "planned" ? " · Planned" : ""}`
    : entry.kind === "report" ? sentence(entry.item.report_type)
    : entry.item.reason_codes.map(reasonOf).join(", ");

const columns = [
  { key: "kind", label: "Kind" },
  { key: "item", label: "Item" },
  { key: "from", label: "From" },
  { key: "why", label: "Why" },
  { key: "age", label: "Age" },
] as const;

/**
 * Manage's Inbox at a computer (owner, 2026-12-04): feedback, listing
 * reports and jobs the classifier flagged, as one queue on one line each,
 * with the open one in the pane beside it. A decision leaves the queue at
 * once, offers Undo, and opens the next. J and K step, A approves or
 * resolves, R rejects, dismisses or declines, P plans feedback.
 */
export function Inbox() {
  const feedback = useFeedbackInbox();
  const reports = useReports();
  const reviews = useJobReviews();
  const moderateFeedback = useModerateFeedback();
  const moderateReport = useModerateReport();
  const moderateReview = useModerateReview();
  const refresh = useRefreshInbox();
  const [kind, setKind] = useState<Kind | "all">("all");
  // undefined: the first entry; null: the pane closed.
  const [selected, setSelected] = useState<string | null | undefined>(undefined);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const all = useMemo<Entry[]>(() => [
    ...(feedback.data ?? []).map((item) => ({ kind: "feedback" as const, id: `feedback:${item.id}`, item })),
    ...(reports.data ?? []).map((item) => ({ kind: "report" as const, id: `report:${item.id}`, item })),
    ...(reviews.data?.pages.flatMap((page) => page.reviews) ?? []).map((item) => ({ kind: "review" as const, id: `review:${item.job_id}`, item })),
  ], [feedback.data, reports.data, reviews.data]);
  const reviewTotal = reviews.data?.pages.at(-1)?.meta.total ?? 0;
  const counts: Record<Kind | "all", number> = {
    all: (feedback.data?.length ?? 0) + (reports.data?.length ?? 0) + reviewTotal,
    feedback: feedback.data?.length ?? 0,
    report: reports.data?.length ?? 0,
    review: reviewTotal,
  };
  const shown = useMemo(() => all.filter((entry) => kind === "all" || entry.kind === kind), [all, kind]);
  const order = shown.map((entry) => entry.id);
  const current = shown.find((entry) => entry.id === selected) ?? (selected === null ? null : shown[0] ?? null);

  // The entry that takes the decided one's place: the next, else the one before.
  const after = (id: string) => {
    const at = order.indexOf(id);
    return order[at + 1] ?? order[at - 1] ?? null;
  };
  const leave = (entry: Entry) => {
    const next = after(entry.id);
    setSelected(next);
    // Keyboard and screen reader users land on the next entry's title.
    requestAnimationFrame(() => {
      const target = next && document.querySelector<HTMLElement>(`[data-entry-id="${CSS.escape(next)}"] button`);
      if (target && (document.activeElement === document.body || !document.activeElement?.closest("table"))) target.focus({ preventScroll: true });
    });
  };

  type Decision = "approve" | "reject" | "plan";
  const decide = (entry: Entry, decision: Decision) => {
    if (entry.kind === "feedback") {
      const status = decision === "approve" ? "resolved" : decision === "reject" ? "declined" : "planned";
      if (status === "planned" && entry.item.status === "planned") return;
      leave(entry);
      moderateFeedback.mutate({ id: entry.item.id, status }, {
        onSuccess: () => toast.show({
          message: status === "planned" ? "Feedback planned" : status === "resolved" ? "Feedback resolved" : "Feedback declined",
          dedupeKey: entry.id, duration: UNDO_TOAST_DURATION,
          action: { label: "Undo", run: () => moderateFeedback.mutate({ id: entry.item.id, status: entry.item.status }, { onSettled: () => void refresh("feedback"), onError: failed }) },
        }),
        onError: failed,
      });
    } else if (entry.kind === "report") {
      if (decision === "plan") return;
      const status = decision === "approve" ? "resolved" : "dismissed";
      leave(entry);
      moderateReport.mutate({ id: entry.item.id, status }, {
        onSuccess: () => toast.show({
          message: status === "resolved" ? "Report resolved" : "Report dismissed",
          dedupeKey: entry.id, duration: UNDO_TOAST_DURATION,
          action: { label: "Undo", run: () => moderateReport.mutate({ id: entry.item.id, status: "open" }, { onSettled: () => void refresh("reports"), onError: failed }) },
        }),
        onError: failed,
      });
    } else {
      if (decision === "plan") return;
      const state = decision === "approve" ? "approved" : "rejected";
      const note = notes[entry.id]?.trim() || undefined;
      leave(entry);
      moderateReview.mutate({ jobId: entry.item.job_id, state, note }, {
        onSuccess: () => toast.show({
          message: state === "approved" ? "Job approved" : "Job rejected",
          dedupeKey: entry.id, duration: UNDO_TOAST_DURATION,
          action: { label: "Undo", run: () => moderateReview.mutate({ jobId: entry.item.job_id, state: "needs_review", note }, { onSettled: () => void refresh("reviews"), onError: failed }) },
        }),
        onError: failed,
      });
    }
  };

  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing || holdsKeys(event.target)) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const stop = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    const at = current ? order.indexOf(current.id) : -1;
    const step = (by: 1 | -1) => {
      const next = order[Math.min(Math.max(at < 0 ? (by === 1 ? 0 : order.length - 1) : at + by, 0), order.length - 1)];
      if (!next) return;
      stop();
      setSelected(next);
      document.querySelector(`[data-entry-id="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
    };
    if (key === "j" || key === "ArrowDown") step(1);
    else if (key === "k" || key === "ArrowUp") step(-1);
    else if (current && key === "a") { stop(); decide(current, "approve"); }
    else if (current && key === "r") { stop(); decide(current, "reject"); }
    else if (current?.kind === "feedback" && key === "p") { stop(); decide(current, "plan"); }
    else if (key === "Escape" && current) { stop(); setSelected(null); }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (feedback.isPending && reports.isPending && reviews.isPending) return <PageLoading label="Loading inbox" />;

  const kindLabel = kindFilters.find((option) => option.value === kind)?.label ?? "";
  const failures = [
    feedback.isError && !feedback.data && <InlineFailure key="feedback" title="Feedback didn't load" onRetry={() => void feedback.refetch()} retrying={feedback.isFetching} />,
    reports.isError && !reports.data && <InlineFailure key="reports" title="Reports didn't load" onRetry={() => void reports.refetch()} retrying={reports.isFetching} />,
    reviews.isError && !reviews.data && <InlineFailure key="reviews" title="Reviews didn't load" onRetry={() => void reviews.refetch()} retrying={reviews.isFetching} />,
  ].filter(Boolean);

  return <TableScreen title="Inbox" tools={
    <Menu label="Kind" trigger={<ToolbarButton menu aria-label={`Kind: ${kindLabel}`}>{kindLabel}</ToolbarButton>}>
      {kindFilters.map((option) => <MenuChoice key={option.value} on={kind === option.value} onSelect={() => { setKind(option.value); setSelected(undefined); }}>
        <span className={styles.choice}>{option.label}<span className={styles.choiceCount}>{counts[option.value]}</span></span>
      </MenuChoice>)}
    </Menu>
  } actions={<span className={styles.waiting} role="status">{counts[kind]} waiting</span>}
  pane={current && <DetailPane title={titleOf(current)} onClose={() => setSelected(null)}>
    <EntryDetail key={current.id} entry={current} note={notes[current.id] ?? ""}
      onNote={(value) => setNotes({ ...notes, [current.id]: value })} onDecide={(decision) => decide(current, decision)} />
  </DetailPane>}>
    {failures.length > 0 && <div className={styles.failures}>{failures}</div>}
    {shown.length === 0
      ? <div className={styles.empty}><EmptyNote icon={Check} title="Nothing waiting" message="New feedback, reports and flagged jobs show up here." /></div>
      : <div className={styles.list}>
        <DataTable label="Inbox">
          <colgroup>
            {columns.map((column) => <col key={column.key} data-col={column.key} />)}
          </colgroup>
          <thead>
            <tr>{columns.map((column) => <th key={column.key} scope="col" data-col={column.key}><span className={styles.head}>{column.label}</span></th>)}</tr>
          </thead>
          <tbody>
            {shown.map((entry) => <tr key={entry.id} data-entry-id={entry.id} data-open={current?.id === entry.id || undefined}
              data-current={current?.id === entry.id || undefined}
              onClick={(event) => { if (!(event.target as HTMLElement).closest("a, button")) setSelected(entry.id); }}>
              <td data-col="kind" className={styles.quiet}>{kindLabels[entry.kind]}</td>
              <td data-col="item"><DataTableOpen onClick={() => setSelected(entry.id)}>{titleOf(entry)}</DataTableOpen></td>
              <td data-col="from" className={styles.quiet}>{fromOf(entry)}</td>
              <td data-col="why" className={styles.quiet}>{whyOf(entry)}</td>
              <td data-col="age" className={styles.quiet} title={new Date(entry.item.created_at).toLocaleString()}>{timeAgo(entry.item.created_at)}</td>
            </tr>)}
          </tbody>
        </DataTable>
        {reviews.hasNextPage && (kind === "all" || kind === "review") && <div className={styles.foot}>
          <span>{counts.review - (reviews.data?.pages.flatMap((page) => page.reviews).length ?? 0)} more to review</span>
          <Button size="small" variant="plain" disabled={reviews.isFetchingNextPage} onClick={() => void reviews.fetchNextPage()}>Load more</Button>
        </div>}
      </div>}
  </TableScreen>;
}

/** The open entry: what was said or flagged, then the decision. */
function EntryDetail({ entry, note, onNote, onDecide }: {
  entry: Entry;
  note: string;
  onNote: (value: string) => void;
  onDecide: (decision: "approve" | "reject" | "plan") => void;
}) {
  const meta = [kindLabels[entry.kind], fromOf(entry), new Date(entry.item.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })]
    .filter(Boolean).join(" · ");
  let body: ReactNode = null;
  let link: { href: string; label: string } | null = null;
  let choices: { decision: "approve" | "reject" | "plan"; label: string; key: string; primary?: boolean }[] = [];

  if (entry.kind === "feedback") {
    body = <>
      <p className={styles.why}>{whyOf(entry)}</p>
      {entry.item.details && <p className={styles.body}>{entry.item.details}</p>}
    </>;
    if (entry.item.careers_url) link = { href: entry.item.careers_url, label: "Careers page" };
    choices = [
      { decision: "reject", label: "Decline", key: "R" },
      ...(entry.item.status !== "planned" ? [{ decision: "plan" as const, label: "Plan", key: "P" }] : []),
      { decision: "approve", label: "Resolve", key: "A", primary: true },
    ];
  } else if (entry.kind === "report") {
    body = <>
      <p className={styles.why}>{whyOf(entry)}</p>
      {entry.item.notes && <p className={styles.body}>{entry.item.notes}</p>}
    </>;
    choices = [
      { decision: "reject", label: "Dismiss", key: "R" },
      { decision: "approve", label: "Resolve", key: "A", primary: true },
    ];
  } else {
    const evidence = entry.item.evidence;
    const facts = [
      evidence.min_years != null ? `Asks for ${evidence.min_years}+ years` : null,
      evidence.seniority ? `Seniority: ${readable(evidence.seniority)}` : null,
      evidence.requires_advanced_degree ? "Asks for an advanced degree" : null,
    ].filter(Boolean);
    body = <>
      <ul className={styles.reasons} aria-label="Flagged because">
        {entry.item.reason_codes.map((code) => <li key={code}>{reasonOf(code)}</li>)}
      </ul>
      {facts.length > 0 && <p className={styles.facts}>{facts.join(" · ")}</p>}
      {evidence.description_excerpt && <blockquote className={styles.excerpt}>{evidence.description_excerpt}</blockquote>}
      <div className={styles.field}>
        <span className={styles.label} aria-hidden>Note (optional)</span>
        <TextField multiline look="compact" aria-label="Review note" placeholder="Why, for the record" value={note} onChange={onNote} />
      </div>
    </>;
    link = { href: entry.item.url, label: "Source" };
    choices = [
      { decision: "reject", label: "Reject", key: "R" },
      { decision: "approve", label: "Approve", key: "A", primary: true },
    ];
  }

  return <>
    <p className={styles.meta}>{meta}</p>
    {body}
    {link && <a className={styles.link} href={link.href} target="_blank" rel="noopener noreferrer">{link.label} <ArrowSquareOut size={13} aria-hidden /></a>}
    <div className={styles.decide}>
      <div className={styles.buttons}>
        {choices.map((choice) => <Button key={choice.decision} size="small" variant={choice.primary ? "primary" : "secondary"}
          onClick={() => onDecide(choice.decision)}>{choice.label}</Button>)}
      </div>
      <p className={styles.keys}>
        {choices.map((choice) => <span key={choice.decision}><Kbd keys={[choice.key]} /> {choice.label}</span>)}
        <span><Kbd keys={["J"]} /><Kbd keys={["K"]} /> Next, previous</span>
      </p>
    </div>
  </>;
}
