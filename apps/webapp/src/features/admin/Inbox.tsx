import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowSquareOut } from "@phosphor-icons/react";
import { readableCode as readable, REVIEW_REASONS } from "@pinkslip/core/admin-format";
import type { ContentReport, FeedbackSubmission, JobReview } from "@pinkslip/core/api";
import {
  useFeedbackInbox, useJobReviews, useModerateFeedback, useModerateReport, useModerateReview, useRefreshInbox, useReports,
} from "@pinkslip/data";
import { toast, UNDO_TOAST_DURATION } from "../../kit";
import { Button, SettingsGroup, SettingsPage, TextField } from "../../ui";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Admin.module.css";

const failed = () => toast.error("Couldn't update that. Try again.");

function Section({ title, count, children }: { title: string; count?: string; children: ReactNode }) {
  return <SettingsGroup title={title} action={count && <span className={styles.aside}>{count}</span>}>
    {children}
  </SettingsGroup>;
}

function Entries<T>({ items, keyOf, empty, render }: { items: T[]; keyOf: (item: T) => string; empty: string; render: (item: T) => ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const keys = items.map(keyOf);
  const previous = useRef(keys);
  // A decision removes its entry, and the focused button with it: move focus
  // to the entry that took its place (or the empty message) so keyboard
  // users keep their spot.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = keys;
    const removedAt = before.findIndex((key) => !keys.includes(key));
    const focused = document.activeElement;
    if (removedAt < 0 || (focused && focused !== document.body && document.contains(focused))) return;
    const rows = root.current?.querySelectorAll<HTMLElement>("[data-entry]");
    const target = rows?.length ? rows[Math.min(removedAt, rows.length - 1)] : root.current?.querySelector<HTMLElement>("[data-empty]");
    target?.focus({ preventScroll: true });
  });
  return <div ref={root}>
    {items.length === 0
      ? <p className={styles.empty} tabIndex={-1} data-empty>{empty}</p>
      : <ul className={styles.list}>
        {items.map((item) => <li key={keyOf(item)} className={styles.item}>
          <div className={styles.entry} tabIndex={-1} data-entry>{render(item)}</div>
        </li>)}
      </ul>}
  </div>;
}

/** `InboxSection.svelte`: feedback, listing reports, and jobs the classifier
 * flagged for review. Every decision leaves the list at once and offers Undo. */
export function Inbox() {
  const feedback = useFeedbackInbox();
  const reports = useReports();
  const reviews = useJobReviews();
  if (feedback.isPending && reports.isPending && reviews.isPending) return <PageLoading label="Loading inbox" />;
  return <SettingsPage title="Inbox">
    <FeedbackSection query={feedback} />
    <ReportsSection query={reports} />
    <ReviewsSection query={reviews} />
  </SettingsPage>;
}

function FeedbackSection({ query }: { query: ReturnType<typeof useFeedbackInbox> }) {
  const moderate = useModerateFeedback();
  const refresh = useRefreshInbox();
  const decide = (item: FeedbackSubmission, status: "planned" | "resolved" | "declined") => moderate.mutate({ id: item.id, status }, {
    onSuccess: () => toast.show({
      message: status === "planned" ? "Feedback planned" : status === "resolved" ? "Feedback resolved" : "Feedback declined",
      dedupeKey: `feedback-${item.id}`, duration: UNDO_TOAST_DURATION,
      action: { label: "Undo", run: () => moderate.mutate({ id: item.id, status: item.status }, { onSettled: () => void refresh("feedback"), onError: failed }) },
    }),
    onError: failed,
  });
  return <Section title="Feedback" count={query.data ? `${query.data.length} active` : undefined}>
    {query.isError ? <InlineFailure title="Feedback didn't load" onRetry={() => void query.refetch()} retrying={query.isFetching} />
      : query.data && <Entries items={query.data} keyOf={(item) => item.id} empty="No active feedback." render={(item) => <>
        <div className={styles.entryHead}>
          <span className={styles.entryCopy}>
            <span className={styles.name}>{item.title}</span>
            <span className={styles.meta}>{item.user_name || "User"} · {new Date(item.created_at).toLocaleDateString()}</span>
          </span>
          <span className={styles.tags}>
            <span className={styles.tag}>{readable(item.submission_type)}</span>
            {item.status === "planned" && <span className={styles.tag}>Planned</span>}
          </span>
        </div>
        {item.details && <div className={styles.detail}>{item.details}</div>}
        {item.careers_url && <a className={styles.link} href={item.careers_url} target="_blank" rel="noopener noreferrer">
          <ArrowSquareOut size={15} aria-hidden /> Careers page
        </a>}
        <div className={styles.actions}>
          <Button size="small" onClick={() => decide(item, "declined")}>Decline</Button>
          {item.status !== "planned" && <Button size="small" onClick={() => decide(item, "planned")}>Plan</Button>}
          <Button size="small" onClick={() => decide(item, "resolved")}>Resolve</Button>
        </div>
      </>} />}
  </Section>;
}

function ReportsSection({ query }: { query: ReturnType<typeof useReports> }) {
  const moderate = useModerateReport();
  const refresh = useRefreshInbox();
  const decide = (report: ContentReport, status: "resolved" | "dismissed") => moderate.mutate({ id: report.id, status }, {
    onSuccess: () => toast.show({
      message: status === "resolved" ? "Report resolved" : "Report dismissed",
      dedupeKey: `report-${report.id}`, duration: UNDO_TOAST_DURATION,
      action: { label: "Undo", run: () => moderate.mutate({ id: report.id, status: "open" }, { onSettled: () => void refresh("reports"), onError: failed }) },
    }),
    onError: failed,
  });
  return <Section title="Listing reports" count={query.data ? `${query.data.length} open` : undefined}>
    {query.isError ? <InlineFailure title="Reports didn't load" onRetry={() => void query.refetch()} retrying={query.isFetching} />
      : query.data && <Entries items={query.data} keyOf={(report) => report.id} empty="No open reports." render={(report) => <>
        <div className={styles.entryHead}>
          <span className={styles.entryCopy}>
            <span className={styles.name}>{report.job_title ?? report.company_name ?? "Unknown listing"}</span>
            {report.job_title && report.company_name && <span className={styles.meta}>{report.company_name}</span>}
          </span>
          <span className={styles.tags}><span className={styles.tag}>{readable(report.report_type)}</span></span>
        </div>
        {report.notes && <div className={styles.detail}>{report.notes}</div>}
        <div className={styles.actions}>
          <Button size="small" onClick={() => decide(report, "dismissed")}>Dismiss</Button>
          <Button size="small" onClick={() => decide(report, "resolved")}>Resolve</Button>
        </div>
      </>} />}
  </Section>;
}

function ReviewsSection({ query }: { query: ReturnType<typeof useJobReviews> }) {
  const moderate = useModerateReview();
  const refresh = useRefreshInbox();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [noteOpen, setNoteOpen] = useState<Record<string, boolean>>({});
  const reviews = query.data?.pages.flatMap((page) => page.reviews) ?? [];
  const total = query.data?.pages.at(-1)?.meta.total ?? 0;
  const decide = (review: JobReview, state: "approved" | "rejected") => {
    const note = notes[review.job_id]?.trim() || undefined;
    moderate.mutate({ jobId: review.job_id, state, note }, {
      onSuccess: () => toast.show({
        message: state === "approved" ? "Job approved" : "Job rejected",
        dedupeKey: `review-${review.job_id}`, duration: UNDO_TOAST_DURATION,
        action: { label: "Undo", run: () => moderate.mutate({ jobId: review.job_id, state: "needs_review", note }, { onSettled: () => void refresh("reviews"), onError: failed }) },
      }),
      onError: failed,
    });
  };
  return <Section title="Needs review" count={query.data ? `${total} open` : undefined}>
    {query.isError && !query.data ? <InlineFailure title="Reviews didn't load" onRetry={() => void query.refetch()} retrying={query.isFetching} />
      : query.data && <>
        <Entries items={reviews} keyOf={(review) => review.job_id} empty="Nothing needs review." render={(review) => <>
          <span className={styles.entryCopy}>
            <span className={styles.name}>{review.title}</span>
            <span className={styles.meta}>{review.company_name} · {review.location}</span>
          </span>
          <ul className={styles.reasons} aria-label="Flagged because">
            {review.reason_codes.map((reason) => <li key={reason}>{REVIEW_REASONS[reason] ?? readable(reason)}</li>)}
          </ul>
          <div className={styles.links}>
            <a className={styles.link} href={review.url} target="_blank" rel="noopener noreferrer">
              <ArrowSquareOut size={15} aria-hidden /> Source
            </a>
            <button type="button" className={styles.textButton} aria-expanded={noteOpen[review.job_id] === true}
              onClick={() => setNoteOpen({ ...noteOpen, [review.job_id]: !noteOpen[review.job_id] })}>
              {noteOpen[review.job_id] ? "Hide note" : "Add note"}
            </button>
          </div>
          {noteOpen[review.job_id] && <TextField multiline look="compact" aria-label="Review note" placeholder="Optional note"
            value={notes[review.job_id] ?? ""} onChange={(value) => setNotes({ ...notes, [review.job_id]: value })} />}
          <div className={styles.actions}>
            <Button size="small" onClick={() => decide(review, "rejected")}>Reject</Button>
            <Button size="small" onClick={() => decide(review, "approved")}>Approve</Button>
          </div>
        </>} />
        {query.hasNextPage && <div className={styles.more}>
          <Button size="small" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            Load more ({reviews.length} of {total})
          </Button>
        </div>}
      </>}
  </Section>;
}
