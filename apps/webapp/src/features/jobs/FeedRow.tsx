import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { BookmarkSimple } from "@phosphor-icons/react";
import { SENDABLE_ATS } from "@pinkslip/domain/auto-apply";
import { formatRowLocation, formatRowSalary } from "@pinkslip/core/job-format";
import { compactJobAge, jobTimingLabel } from "@pinkslip/core/job-timing";
import { IconButton, JobRow as Row, type JobRowDensity } from "../../ui";
import { extractSalaryFromHtml } from "@pinkslip/domain/salary-text";
import { originSearch, type JobOrigin, type JobRowActions, type JobRowJob } from "./JobRow";
import { hasRowMenu, RowMenu } from "./RowMenu";
import { useSelection } from "../split/selection";
import { useSplit } from "./split";
import styles from "./FeedRow.module.css";

export interface FeedRowProps {
  job: JobRowJob;
  /** Whether the account has opened it; undefined when there is no account to say. */
  viewed?: boolean;
  /** The job open beside the list on wide screens. */
  selected?: boolean;
  onOpen?: (job: JobRowJob) => void;
  actions?: JobRowActions;
  /** Mark the row when Pinkslip can send this job. */
  sendMark?: boolean;
  density?: JobRowDensity;
  /** The last row of its section. */
  last?: boolean;
  /** Search rows return to the search from the job's Back. */
  from?: JobOrigin;
  /** The company page's slug, when `from` is "company". */
  company?: string;
}

const exitMs = 160;
/** ⌘ on a Mac, Ctrl elsewhere. */
const pickKey = (event: { metaKey: boolean; ctrlKey: boolean }) => (/Mac|iPhone|iPad/.test(navigator.platform) ? event.metaKey : event.ctrlKey);
const SENDS_LABEL = "Pinkslip can apply for you";

/**
 * A job in the Jobs list: the app kit's row (`src/ui/JobRow.tsx`) as a link,
 * with the row's menu. The place and pay read as the app's rows do
 * ("New York", "$160k–$190k"). Unread is Medium, as in the app, and only for
 * an account, which is the only thing that knows what has been opened.
 */
export function FeedRow({ job, viewed, selected, onOpen, actions = {}, sendMark, density, last, from, company }: FeedRowProps) {
  const [leaving, setLeaving] = useState(false);
  const split = useSplit();
  const selection = useSelection();
  const menu = hasRowMenu(job, actions);
  // As the iOS app's `queueable`: an open Greenhouse or Ashby form, not applied to yet.
  const sends = Boolean(sendMark) && !job.applied && SENDABLE_ATS.has(job.source_type ?? "");

  // Removing actions slide the row out first, unless motion is reduced.
  const leave = (action: (job: JobRowJob) => void) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      action(job);
      return;
    }
    setLeaving(true);
    window.setTimeout(() => action(job), exitMs);
    // A removal that fails puts the row back; show it again.
    window.setTimeout(() => setLeaving(false), exitMs + 1000);
  };

  return <div className={styles.root} data-leaving={leaving || undefined} data-menu={menu || undefined} data-density={density}>
    <Row
      title={job.title}
      company={job.company_name}
      domain={job.company_domain}
      place={formatRowLocation(job.location)}
      pay={formatRowSalary(job.salary?.trim() ? job.salary : extractSalaryFromHtml(job.description ?? null))}
      age={compactJobAge(job)}
      ageLabel={jobTimingLabel(job)}
      unread={viewed === false}
      selected={selected}
      picked={selection.has(job.id)}
      sends={sends ? SENDS_LABEL : undefined}
      last={last}
      density={density}
      render={(row) => <Link to="/jobs/$jobId" params={{ jobId: job.id }} search={originSearch(from, company)} resetScroll={!split}
        data-job-id={job.id} suppressHydrationWarning {...row}
        // With a job open beside the list a modified click picks rows
        // instead of opening one (Shift reaches, ⌘ or Ctrl adds or drops).
        onMouseDown={(event) => { if (selection.available && event.shiftKey) event.preventDefault(); }}
        onClick={(event) => {
          if (selection.available && (event.shiftKey || pickKey(event))) {
            event.preventDefault();
            if (event.shiftKey) selection.reach(job.id);
            else selection.toggle(job.id);
            return;
          }
          selection.clear();
          onOpen?.(job);
        }} />}
    />
    {menu && <div className={styles.accessory}>
      {/* Save on hover, beside the menu (owner, 2026-12-05); a pointer only,
          since touch keeps the menu alone. */}
      {(actions.onSave || actions.onUnsave) && <span className={styles.hoverSave}>
        <IconButton icon={BookmarkSimple} look="quiet" on={Boolean(job.saved)} aria-pressed={Boolean(job.saved)}
          label={job.saved ? `Remove ${job.title} from saved` : `Save ${job.title}`}
          onClick={() => (job.saved ? actions.onUnsave && leave(actions.onUnsave) : actions.onSave?.(job))} />
      </span>}
      <RowMenu job={job} viewed={Boolean(viewed)} actions={actions} leave={leave} />
    </div>}
  </div>;
}
