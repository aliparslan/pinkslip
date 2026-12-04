import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SENDABLE_ATS } from "@pinkslip/domain/auto-apply";
import { SEND_IN_PROGRESS, type Job } from "@pinkslip/core/api";
import { formatRowLocation, formatRowSalary } from "@pinkslip/core/job-format";
import { compactJobAge, jobTimingLabel } from "@pinkslip/core/job-timing";
import { followedSend } from "@pinkslip/core/send-facts";
import { useApplySends, useHideJob, useSaveJob, useSession } from "@pinkslip/data";
import { toast, UNDO_TOAST_DURATION } from "../../kit";
import { Button, JobRow, Text, type JobRowDensity } from "../../ui";
import { sendableJob, useStartSends } from "../apply/useSendFlow";
import { useProvideCommands } from "../commands/registry";
import { cachedJob } from "../jobs/cached-job";
import { useSessionAccess } from "../jobs/useJobActions";
import styles from "./SelectionView.module.css";

const density: JobRowDensity = "app";
const list = (names: readonly string[]) => (names.length === 2 ? `${names[0]} and ${names[1]}` : String(names[0]));

/** Whether a job can be sent now: not applied, not closed, a form Pinkslip sends. */
const canSend = (job: Pick<Job, "source_type" | "applied" | "closed_at">) =>
  sendableJob(job, { applied: Boolean(job.applied), closed: Boolean(job.closed_at) });

/**
 * Two or more jobs picked in the list, in the job pane's place (task 2, part
 * B): the jobs, and what can be done to all of them. Apply for me sends to
 * the ones Pinkslip can, one after another; Save and Not interested act on
 * every one. Enter applies, Escape clears.
 */
export function SelectionView({ ids, onClear, onOpen, onHidden }: {
  ids: readonly string[];
  onClear: () => void;
  /** Opens one job alone. */
  onOpen: (id: string) => void;
  /** After the jobs were hidden: the open one is gone, so the pane leaves it. */
  onHidden: () => void;
}) {
  const queryClient = useQueryClient();
  const access = useSessionAccess();
  const features = useSession().data?.me?.features;
  // Several sends at once need the sending switch, not only Apply for me.
  const autoApply = access.personal && Boolean(features?.auto_apply_enabled) && Boolean(features?.auto_apply_send_enabled);
  const sends = useApplySends(autoApply);
  const startSends = useStartSends(autoApply);
  const save = useSaveJob();
  const hideJob = useHideJob();

  const jobs = ids.flatMap((id) => cachedJob(queryClient, id) ?? []) as Job[];
  const sendable = jobs.filter((job) => autoApply && canSend(job));
  // A job already going, or already sent, isn't started twice.
  const startable = sendable.filter((job) => {
    const send = followedSend(sends.data, job.id);
    return !send || send.dry_run || !(SEND_IN_PROGRESS.has(send.status) || send.status === "submitted" || send.status === "unconfirmed");
  });
  const elsewhere = [...new Set(jobs.filter((job) => !sendable.includes(job)).map((job) => job.company_name))];
  const unsaved = jobs.filter((job) => !job.saved);

  const apply = () => {
    if (startable.length === 0) return;
    onClear();
    void startSends(startable.map((job) => ({ id: job.id, company: job.company_name })));
  };
  const saveAll = () => {
    onClear();
    void Promise.allSettled(unsaved.map((job) => save.mutateAsync(job.id))).then((results) => {
      const saved = results.filter((result) => result.status === "fulfilled").length;
      if (saved < unsaved.length) toast.error("Couldn't save every job. Try again.");
      else if (saved > 0) toast.success(saved === 1 ? "Job saved" : `${saved} jobs saved`);
    });
  };
  const hideAll = () => {
    void Promise.allSettled(jobs.map((job) => hideJob(job.id))).then((results) => {
      const hidden = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
      onHidden();
      if (hidden.length < jobs.length) toast.error("Couldn't hide every job. Try again.");
      if (hidden.length === 0) return;
      toast.show({
        message: hidden.length === 1 ? "Job hidden" : `${hidden.length} jobs hidden`,
        duration: UNDO_TOAST_DURATION,
        action: { label: "Undo", run: () => void Promise.all(hidden.map((one) => one.undo())).catch(() => { toast.error("Couldn't bring those jobs back."); }) },
      });
    });
  };

  // The ⌘K palette acts on these jobs with the buttons' own functions.
  useProvideCommands("picked", {
    count: ids.length,
    apply: startable.length > 0 ? { label: `Apply for me to ${startable.length}`, run: apply } : undefined,
    save: unsaved.length > 0 && access.canRead ? { label: `Save ${unsaved.length}`, run: saveAll } : undefined,
    notInterested: access.personal ? hideAll : undefined,
    clear: onClear,
  });

  // Enter applies. Read through a ref so the listener isn't remade each render.
  const enter = useRef<() => void>(() => undefined);
  enter.current = apply;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable], [role=menu], [role=dialog], [role=alertdialog]")) return;
      // A focused control's Enter is its own; a row in the list picked from isn't.
      if (target?.closest("a, button") && !target.closest("[data-job-id]")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      enter.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return <section className={styles.root} aria-label={`${ids.length} jobs selected`}>
    <div className={styles.toolbar}>
      <Text role="subhead" tone="ink-2">{`${ids.length} jobs selected`}</Text>
      <span className={styles.spacer} />
      <Button size="small" variant="plain" onClick={onClear}>Clear</Button>
    </div>
    <div className={styles.body}>
      <Text as="h1" role="title2">{`${ids.length} jobs`}</Text>
      <ul className={styles.jobs}>
        {jobs.map((job, index) => <li key={job.id}>
          <JobRow
            title={job.title}
            company={job.company_name}
            domain={job.company_domain}
            place={formatRowLocation(job.location)}
            pay={formatRowSalary(job.salary)}
            age={compactJobAge(job)}
            ageLabel={jobTimingLabel(job)}
            sends={sendable.includes(job) ? "Pinkslip can apply for you" : undefined}
            last={index === jobs.length - 1}
            density={density}
            render={(row) => <div role="button" tabIndex={-1} {...row} onClick={() => onOpen(job.id)} />}
          />
        </li>)}
      </ul>
      <div className={styles.actions}>
        {startable.length > 0 && <Button variant="primary" onClick={apply}>{`Apply for me to ${startable.length}`}</Button>}
        {unsaved.length > 0 && access.canRead && <Button onClick={saveAll}>Save</Button>}
        {access.personal && <Button onClick={hideAll}>Not interested</Button>}
      </div>
      {autoApply && elsewhere.length > 0 && <Text as="p" role="footnote" tone="ink-3">
        {elsewhere.length === 1 ? `${elsewhere[0]} opens on its own site`
          : elsewhere.length === 2 ? `${list(elsewhere)} open on their own sites`
          : `${elsewhere.length} open on their own sites`}
      </Text>}
    </div>
  </section>;
}
