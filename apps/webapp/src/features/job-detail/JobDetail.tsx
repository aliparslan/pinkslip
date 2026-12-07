import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { companySlug } from "@pinkslip/domain/public-jobs";
import { searchChosen } from "@pinkslip/domain/search-profile";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowClockwise, ArrowUUpLeft, ArrowSquareOut, CaretDown, CaretRight, CaretUp, CheckCircle,
  DotsThree, EnvelopeSimple, EyeSlash, Flag, Prohibit, Export, Sparkle, ThumbsDown, X,
} from "@phosphor-icons/react";
import type { Job } from "@pinkslip/core/api";
import { parseJobDescription } from "@pinkslip/core/job-description";
import { shortDate } from "@pinkslip/core/tracker-facts";
import { applyButtonState, fitsYourSearch, plainText, ticketRows, ticketStub } from "@pinkslip/core/job-facts";
import { useRenderTimeZone } from "../../platform/hydration";
import {
  useBlockJob, useHideCompany, useHideJob, useJob, useMarkApplied, useMarkViewed, usePreferences, usePublicJob, useSaveJob, useSession,
  useUnmarkApplied, useUnsaveJob,
} from "@pinkslip/data";
import {
  AlertDialog, ApplyButton, type ApplyState, Button, CompanyLogo, IconButton, Menu, MenuItem, MenuSeparator, Text, TextPlaceholders, Ticket, toast, Tooltip, UNDO_TOAST_DURATION, VisuallyHidden,
} from "../../ui";
import { ApplicationPrepSheet } from "../apply/ApplicationPrepSheet";
import { CheckFirstDialog } from "../apply/CheckFirstDialog";
import { OutreachDialog } from "../apply/OutreachDialog";
import { SendQuestions } from "../apply/SendQuestions";
import { SentSection } from "../apply/SentSection";
import { useSendFlow } from "../apply/useSendFlow";
import { cachedJob, type AnyJob } from "../jobs/cached-job";
import { usePromoteVisitor, useSessionAccess } from "../jobs/useJobActions";
import { originSearch, type JobOrigin } from "../jobs/JobRow";
import { rememberedFeedSearch } from "../feed/criteria";
import { rememberedPageSearch } from "../search/page-search";
import { jobRoot } from "../navigation/back-target";
import { useProvideCommands } from "../commands/registry";
import { useNeighbours } from "../split/neighbours";
import { useSplit } from "../jobs/split";
import { useJobOnScreen } from "../jobs/live-sends";
import { PageFailure, PageLoading } from "../states/LoadStates";
import { JobNotFoundPage } from "../states/PageStates";
import { openApplication } from "./application-return";
import { useTrack } from "../jobs/track";
import { tailoringShown } from "../tailoring/shown";
import { Description } from "./Description";
import { ReportDialog } from "./ReportDialog";
import styles from "./JobDetail.module.css";

type DetailJob = AnyJob & Partial<Job>;

async function share(job: DetailJob) {
  const url = `${window.location.origin}/jobs/${encodeURIComponent(job.id)}`;
  const data = { title: `${job.title} · ${job.company_name}`, text: `${job.title} at ${job.company_name}`, url };
  if (navigator.share && navigator.canShare?.(data) !== false) {
    await navigator.share(data).catch(() => undefined);
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  } catch {
    toast.error("Couldn't copy the link.");
  }
}

/**
 * A job's page, drawn from the app's (apps/native/src/features/redesign/
 * JobPage.tsx; owner, 2026-11-29): the logo, company and title; the facts as
 * a ticket with its stub; why it fits your search; the posting; and Save and
 * Apply pinned at the bottom, with a menu for everything else. Anyone can
 * read it: the server renders the public listing, and a session adds saved
 * and applied state and why it fits.
 */
export function JobDetail() {
  return <JobDetailOf />;
}

export function JobDetailOf({ jobId: given, shownFirst = false }: {
  jobId?: string;
  /** Shown because it's first, not opened: it isn't marked read or counted. */
  shownFirst?: boolean;
}) {
  const params = useParams({ strict: false }) as { jobId?: string };
  const jobId = given ?? params.jobId ?? "";
  const search = useSearch({ strict: false });
  const from = ("from" in search ? search.from : undefined) as JobOrigin | undefined;
  const company = "company" in search && typeof search.company === "string" ? search.company : undefined;
  const outreachThread = ("outreach" in search ? search.outreach : undefined) as string | undefined;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const access = useSessionAccess();
  const promote = usePromoteVisitor();

  useJobOnScreen(jobId);
  const publicJob = usePublicJob(jobId);
  const personal = useJob(jobId, access.personal);
  const seed = useMemo(() => cachedJob(queryClient, jobId), [queryClient, jobId]);
  const job: DetailJob | undefined = personal.data ?? publicJob.data ?? seed;

  const markViewed = useMarkViewed();
  const track = useTrack();
  useEffect(() => {
    if (!access.personal || shownFirst) return;
    markViewed(jobId);
    track("job_opened", { type: "job", id: jobId });
  }, [access.personal, jobId, markViewed, track, shownFirst]);

  if (!job) {
    if (access.personal && personal.isPending) return <PageLoading label="Loading job" />;
    if (publicJob.data === null) return <JobNotFoundPage />;
    if (publicJob.isError) {
      return <PageFailure level={1} title="This job didn't load" onRetry={() => void publicJob.refetch()} retrying={publicJob.isFetching} />;
    }
    return <PageLoading label="Loading job" />;
  }
  return <JobView key={job.id} job={job} from={from} full={Boolean(personal.data ?? publicJob.data)}
    ownCopy={!access.personal || Boolean(personal.data)}
    pendingDescription={Boolean(personal.data?.content_pending && !personal.data.description && personal.isFetching)}
    onRetryDescription={() => void (access.personal ? personal.refetch() : publicJob.refetch())}
    leave={() => {
      const root = jobRoot(search);
      void navigate(root === "/jobs" ? { to: "/jobs", search: rememberedFeedSearch(), replace: true }
        : root === "/search" ? { to: "/search", search: rememberedPageSearch(), replace: true }
        : root.startsWith("/companies/") ? { to: "/companies/$slug", params: { slug: root.slice("/companies/".length) }, replace: true }
        : { to: root as "/today", replace: true });
    }}
    navigateTo={(id) => void navigate({ to: "/jobs/$jobId", params: { jobId: id }, search: originSearch(from, company), resetScroll: false })}
    access={access} promote={promote} outreachThread={outreachThread} />;
}

interface JobViewProps {
  job: DetailJob;
  from?: JobOrigin;
  full: boolean;
  ownCopy: boolean;
  pendingDescription: boolean;
  onRetryDescription: () => void;
  leave: () => void;
  navigateTo: (id: string) => void;
  access: ReturnType<typeof useSessionAccess>;
  promote: () => void;
  outreachThread?: string;
}

function JobView({ job, from, full, ownCopy, pendingDescription, onRetryDescription, leave, navigateTo, access, promote, outreachThread }: JobViewProps) {
  const navigate = useNavigate();
  const save = useSaveJob();
  const unsave = useUnsaveJob();
  const markApplied = useMarkApplied();
  const unmarkApplied = useUnmarkApplied();
  const hideJob = useHideJob();
  const hideCompany = useHideCompany();
  const block = useBlockJob();
  const [reporting, setReporting] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const { previous, next } = useNeighbours(job.id);
  const track = useTrack();
  const session = useSession();
  const zone = useRenderTimeZone();
  const features = session.data?.me?.features;
  const applyPending = access.state === undefined || session.isPending;
  const autoApply = access.personal && Boolean(features?.auto_apply_enabled);
  // Sending is its own switch (admins only while it's proven): without it,
  // Apply for me is the preparation sheet, not a send the API would refuse.
  const canSend = autoApply && Boolean(features?.auto_apply_send_enabled);
  const outreach = access.personal && Boolean(features?.outreach_enabled);
  // Only where a recruiter is listed; servers before 2026-12-07 don't say.
  const canEmail = outreach && (job.recruiters ?? 1) > 0;
  const [preparing, setPreparing] = useState(false);
  const requestedThread = outreach ? outreachThread ?? null : null;
  const [emailing, setEmailing] = useState(requestedThread !== null);
  useEffect(() => { if (requestedThread) setEmailing(true); }, [requestedThread]);

  const preferences = usePreferences(access.personal);
  const profile = preferences.data?.search_profile;
  // The ticket waits for the person's own copy and saved search, so "via
  // Greenhouse" and their place first don't pop in after it shows (owner,
  // 2026-12-05); it keeps its room meanwhile and fades in once.
  const factsReady = ownCopy && (!access.personal || !preferences.isPending);
  // Beside the list (owner, 2026-11-29) the ticket is as wide as the
  // reading column, so its facts sit in one row of four with the places
  // under them; alone on a phone it keeps the app's rows.
  const wide = useSplit();
  const rows = useMemo(() => {
    const app = ticketRows(job as Job, profile);
    if (!wide) return app;
    const facts = app.flat();
    const places = facts.filter((fact) => fact.label.startsWith("Location"));
    return [facts.filter((fact) => !places.includes(fact)), places].filter((row) => row.length > 0);
  }, [job, profile, wide]);
  // Only a search the person chose is "your search"; the defaults are nobody's.
  const fits = useMemo(() => (profile && searchChosen(profile) ? fitsYourSearch(job as Job, profile) : []), [job, profile]);
  const blocks = useMemo(() => parseJobDescription(job.description, { title: job.title, companyName: job.company_name }),
    [job.description, job.title, job.company_name]);
  const [descriptionNews, setDescriptionNews] = useState("");
  const wasPending = useRef(pendingDescription);
  useEffect(() => {
    if (wasPending.current && !pendingDescription) {
      setDescriptionNews(blocks.length > 0 ? "The full posting loaded." : "The full posting isn't available yet.");
    }
    wasPending.current = pendingDescription;
  }, [pendingDescription, blocks.length]);
  const saved = Boolean(job.saved);
  const applied = Boolean(job.applied);
  const closed = Boolean(job.closed_at);
  const asJob = job as Job;

  const toggleSave = () => (saved ? unsave : save).mutate(job.id, {
    onSuccess: () => { if (!saved) promote(); },
    onError: () => toast.error("Couldn't update your saved jobs. Try again."),
  });
  const setApplied = (value: boolean) => (value ? markApplied : unmarkApplied).mutate(asJob, {
    onSuccess: () => {
      promote();
      toast.success(value ? "Added to applied jobs" : "Removed from applied jobs");
    },
    onError: () => toast.error("Couldn't update this job. Try again."),
  });
  const lastHide = useRef<{ undo: () => Promise<unknown>; timer: number } | null>(null);
  const notInterested = (moveOn = false) => {
    const after = next ?? previous;
    hideJob(job.id).then((hidden) => {
      promote();
      if (lastHide.current) window.clearTimeout(lastHide.current.timer);
      const mine = { undo: () => hidden.undo(), timer: window.setTimeout(() => { if (lastHide.current === mine) lastHide.current = null; }, UNDO_TOAST_DURATION) };
      lastHide.current = mine;
      if (moveOn && after) navigateTo(after);
      else leave();
      toast.show({ message: "Job hidden", duration: UNDO_TOAST_DURATION, action: { label: "Undo", run: () => hidden.undo().catch(() => { toast.error("Couldn't bring that job back."); }) } });
    }, () => toast.error("Couldn't hide this job. Try again."));
  };
  const hideTheCompany = () => {
    if (!job.company_id) return;
    hideCompany(job.company_id).then((hidden) => {
      leave();
      toast.show({ message: `${job.company_name} hidden`, duration: UNDO_TOAST_DURATION, action: { label: "Undo", run: () => hidden.undo().catch(() => { toast.error("Couldn't bring that company back."); }) } });
    }, () => toast.error("Couldn't hide this company. Try again."));
  };

  // Keys, one per decision (owner, 2026-11-13; task 1 of
  // docs/web-people-and-tasks-2026-11-12.md): J and K or the arrows step
  // through the list beside the job, as in mail and feed readers; S saves;
  // H hides and moves on; Enter applies; Escape closes the job. Read through
  // a ref so the listener isn't remade on every render.
  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable], [role=menu], [role=dialog], [role=alertdialog]")) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const act = (run: () => void) => { event.preventDefault(); run(); };
    if (key === "j" || key === "ArrowDown") { if (next) act(() => navigateTo(next)); return; }
    if (key === "k" || key === "ArrowUp") { if (previous) act(() => navigateTo(previous)); return; }
    if (key === "s" && access.canRead) return act(toggleSave);
    if (key === "h" && access.personal && !applied) return act(() => notInterested(true));
    if (key === "o" && job.url) return act(openPosting);
    if (key === "z" && lastHide.current) {
      const { undo, timer } = lastHide.current;
      lastHide.current = null;
      window.clearTimeout(timer);
      return act(() => { undo().catch(() => { toast.error("Couldn't bring that job back."); }); });
    }
    if (key === "Escape") return act(leave);
    if (key === "Enter" && !target?.closest("a, button") && job.url && !closed && !applied) {
      return act(() => (flow.state ? pressFlow?.() : autoApply ? setPreparing(true) : apply(null)));
    }
  };
  const openPosting = () => { window.open(job.url, "_blank", "noopener,noreferrer"); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const apply = (url: string | null) => {
    if (access.personal) track("apply_clicked", { type: "job", id: job.id, properties: autoApply ? { source: "prep" } : undefined });
    // Only a session can record an application, so visitors aren't asked.
    openApplication({ id: job.id, title: job.title, company_name: job.company_name, url: url ?? job.url }, access.personal);
  };

  const company = plainText(job.company_name);
  const flow = useSendFlow(job, {
    enabled: canSend, applied, closed, company, applyMyself: () => apply(null),
    reveal: () => document.getElementById("send-questions")?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    revealSent: () => document.getElementById("what-it-sent")?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
  });
  const sentSend = flow.latest && (flow.latest.status === "ready" || (!flow.latest.dry_run && (flow.latest.status === "submitted" || flow.latest.status === "unconfirmed")))
    ? flow.latest : null;
  // Beside the list, Check first's result is a dialog grown from the
  // toolbar's button (owner, 2026-12-06), not a section in the page. It
  // opens as the check finishes and again from Review and send. Admins only
  // while it's proven.
  const reviewing = wide && access.admin;
  const readySend = reviewing && sentSend?.status === "ready" && !applied && !closed ? sentSend : null;
  const [reviewOpen, setReviewOpen] = useState(false);
  const toolbarApply = useRef<HTMLSpanElement>(null);
  const wasChecked = useRef(flow.state?.kind === "checked");
  useEffect(() => {
    const checked = flow.state?.kind === "checked";
    if (checked && !wasChecked.current && readySend) setReviewOpen(true);
    wasChecked.current = checked;
  }, [flow.state?.kind, readySend]);
  const pressFlow = readySend && flow.state?.kind === "checked" ? () => setReviewOpen(true) : flow.onPress;
  const status = applyButtonState(asJob, applied, closed, zone);
  // Beside the list the stub stays and is stamped (owner, 2026-12-06); alone
  // on a phone-sized page it tears off as in the app. Admins only while it's
  // proven.
  const gone = applied || flow.wentOut;
  const stamped = wide && access.admin;
  // A send that has just gone out is dated today until the job catches up.
  const stampDate = status.kind === "stage" ? null : (status.kind === "applied" && status.date) || shortDate(new Date().toISOString());
  const applyState: ApplyState = flow.state ? (flow.state.kind === "apply" ? { ...flow.state, company, noLink: !job.url } : flow.state)
    : status.kind === "apply" ? { kind: "apply", company, closed, noLink: !job.url }
    : status.kind === "applied" ? { kind: "applied", date: status.date }
    : { kind: "stage", stage: status.stage, label: status.label };

  useProvideCommands("job", {
    company,
    apply: job.url && !closed && !applied ? () => (flow.state ? pressFlow?.() : autoApply ? setPreparing(true) : apply(null)) : undefined,
    save: access.canRead ? { label: saved ? "Unsave" : "Save", run: toggleSave } : undefined,
    notInterested: access.personal && !applied ? () => notInterested() : undefined,
    openPosting: job.url ? openPosting : undefined,
    share: () => void share(job),
  });

  const statusLine = (closed || !job.url) && !applied ? <p className={styles.barStatus} id="application-status">
    {closed ? "This listing is closed." : "Application link unavailable."}
    {access.personal && <button type="button" className={styles.textButton} onClick={() => setReporting(true)}>Report listing</button>}
  </p> : null;
  // Grouped as Matter groups its menu (owner, 2026-11-29), with the page's
  // own key beside what has one.
  const moreMenu = (look: "filled" | "quiet") => <Menu align="end" label="More job actions" trigger={<IconButton icon={DotsThree} label="More job actions" look={look} />}>
    {flow.stop && <><MenuItem icon={X} onSelect={flow.stop}>Stop applying</MenuItem><MenuSeparator /></>}
    {access.personal && <>
      {applied
        ? <MenuItem icon={ArrowUUpLeft} onSelect={() => setApplied(false)}>I didn't apply</MenuItem>
        : <MenuItem icon={CheckCircle} onSelect={() => setApplied(true)}>I applied</MenuItem>}
      {!applied && <MenuItem icon={ThumbsDown} shortcut="H" onSelect={() => notInterested()}>Not interested</MenuItem>}
      <MenuSeparator />
    </>}
    {(canEmail || (tailoringShown && access.personal)) && <>
      {canEmail && <MenuItem icon={EnvelopeSimple} onSelect={() => setEmailing(true)}>Email recruiter</MenuItem>}
      {tailoringShown && access.personal && <MenuItem icon={Sparkle} onSelect={() => void navigate({ to: "/tailor/$jobId", params: { jobId: job.id }, search: from ? { from } : {} })}>Tailor resume</MenuItem>}
      <MenuSeparator />
    </>}
    <MenuItem icon={Export} onSelect={() => void share(job)}>Share</MenuItem>
    {access.personal && <>
      <MenuSeparator />
      {job.company_id && <MenuItem icon={EyeSlash} onSelect={hideTheCompany}>Hide {job.company_name}</MenuItem>}
      <MenuItem icon={Flag} onSelect={() => setReporting(true)}>Report listing</MenuItem>
    </>}
    {access.admin && <>
      <MenuSeparator />
      <MenuItem icon={Prohibit} tone="danger" onSelect={() => setConfirmBlock(true)}>Block for everyone</MenuItem>
    </>}
  </Menu>;
  const applyButton = (size: "large" | "small") => <ApplyButton size={size} animated={access.admin} state={applyState} saved={saved} pending={applyPending} onSave={access.canRead ? toggleSave : undefined}
            onPress={flow.state ? pressFlow : applyState.kind === "apply" ? () => (autoApply ? setPreparing(true) : apply(null)) : undefined}
            onApplyMyself={() => apply(null)} onCheckFirst={flow.onCheckFirst}
            describedBy={closed || !job.url ? "application-status" : undefined} />;

  return <article className={styles.root} aria-labelledby="job-title" data-pane={wide || undefined}>
    {/* Beside the list, Matter's way (owner, 2026-11-29): the job's actions
        in a toolbar along the top, the list's neighbours on the left. */}
    {wide && <div className={styles.toolbar}>
      <Tooltip content="Previous job" shortcut="K"><IconButton icon={CaretUp} label="Previous job" look="quiet" disabled={!previous} onClick={() => previous && navigateTo(previous)} /></Tooltip>
      <Tooltip content="Next job" shortcut="J"><IconButton icon={CaretDown} label="Next job" look="quiet" disabled={!next} onClick={() => next && navigateTo(next)} /></Tooltip>
      <span className={styles.spacer} />
      {moreMenu("quiet")}
      <span ref={toolbarApply} className={styles.toolbarApply}>{applyButton("small")}</span>
    </div>}
    <div className={styles.body}>
      <header className={styles.identity}>
        <CompanyLogo name={job.company_name} domain={job.company_domain} size="page" />
        <div className={styles.heading}>
          <Text role="subhead" weight="medium" tone="ink-2">
            {/* The company's own page, its other open jobs (owner, 2026-12-07).
                Beside a list, the company takes the list's place and this job
                stays open (owner, 2026-12-07); a phone opens the page itself. */}
            {companySlug(company)
              ? <Link {...(wide
                ? { to: "/jobs/$jobId", params: { jobId: job.id }, search: { from: "company" as const, company: companySlug(company) }, resetScroll: false }
                : { to: "/companies/$slug", params: { slug: companySlug(company) } })} className={styles.companyLink}>
                {company}
                {/* The app's disclosure mark: the name opens a page. */}
                <CaretRight size={11} weight="bold" className={styles.companyCaret} aria-hidden />
              </Link>
              : company}
            {closed ? " · Closed" : ""}
          </Text>
          <Text as="h1" role="title2" id="job-title">{plainText(job.title)}</Text>
        </div>
      </header>

      {wide && statusLine}

      <div className={styles.ticket} data-waiting={factsReady ? undefined : ""}>
        <Ticket rows={rows} stub={ticketStub(asJob, zone)} torn={gone && !stamped} stamp={gone && stamped ? { date: stampDate } : undefined} />
      </div>

      {fits.length > 0 && <p className={styles.fits}>
        <CheckCircle size={18} aria-hidden />
        <span>Fits your search: {fits.join(", ")}</span>
      </p>}

      {flow.ask && <SendQuestions key={flow.ask.send.id} ask={flow.ask} company={company} dryRun={flow.ask.send.dry_run} pending={flow.answering}
        codePending={flow.codePending} codeFailed={flow.codeFailed} onAnswer={flow.answer} onCode={flow.sendCode} onDontSend={flow.stop} />}

      {sentSend && sentSend !== readySend && <SentSection send={sentSend} company={company} sending={flow.starting}
        onSend={sentSend.status === "ready" && !applied && !closed ? flow.sendNow : undefined} />}

      <section className={styles.about} aria-labelledby={blocks[0]?.kind === "heading" ? undefined : "about-role"} aria-label={blocks[0]?.kind === "heading" ? "About the role" : undefined}
        aria-busy={pendingDescription || !full || undefined}>
        {blocks[0]?.kind !== "heading" && <Text as="h2" weight="medium" id="about-role">About the role</Text>}
        <VisuallyHidden><span role="status" aria-live="polite">{descriptionNews}</span></VisuallyHidden>
        {(!full || pendingDescription) && blocks.length === 0 ? <TextPlaceholders />
          : blocks.length > 0 ? <Description blocks={blocks} />
          : <div className={styles.missing}>
            <Text role="subhead" tone="ink-2">The full posting didn’t come through. The original may still have it.</Text>
            <Button size="small" icon={ArrowClockwise} onClick={onRetryDescription}>Try again</Button>
          </div>}
        {full && job.url && <a className={styles.original} href={job.url} target="_blank" rel="noopener noreferrer">
          Read the original posting <ArrowSquareOut size={14} aria-hidden />
        </a>}
      </section>
    </div>

    {!wide && <div className={styles.bar}>
      {statusLine}
      <div className={styles.actions}>
        {moreMenu("filled")}
        <div className={styles.apply}>{applyButton("large")}</div>
      </div>
    </div>}

    {readySend && <CheckFirstDialog send={readySend} company={company} title={plainText(job.title)} open={reviewOpen} onOpenChange={setReviewOpen}
      sending={flow.starting} from={toolbarApply} onSend={() => { setReviewOpen(false); flow.sendNow(); }} />}
    {autoApply && <ApplicationPrepSheet jobId={job.id} companyName={job.company_name} open={preparing} onOpenChange={setPreparing} onOpenApplication={apply} />}
    {outreach && <OutreachDialog jobId={job.id} companyName={job.company_name} threadId={requestedThread} open={emailing} onOpenChange={setEmailing} />}
    <ReportDialog jobId={job.id} open={reporting} onOpenChange={setReporting} onSent={promote} />
    <AlertDialog open={confirmBlock} onOpenChange={setConfirmBlock} title="Block this job?"
      description={`This permanently removes ${job.title} at ${job.company_name} for everyone.`}
      confirmLabel="Block job" tone="danger" pending={block.isPending}
      onConfirm={() => block.mutate(job.id, {
        onSuccess: () => { setConfirmBlock(false); leave(); toast.success("Job blocked for everyone"); },
        onError: () => toast.error("Couldn't block this job. Try again."),
      })} />
  </article>;
}
