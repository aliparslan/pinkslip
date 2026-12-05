import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowSquareOut, CaretDown, CaretLeft, CaretUp, CloudSlash, DotsThree, Trash } from "@phosphor-icons/react";
import { ApiError, type ApplicationDetail, type ApplicationStage } from "@pinkslip/core/api";
import {
  addStageDateLabels, asksForDate, nextRowFacts, stageDateTitles, stageDateValue, stubStamps, type Stamp,
} from "@pinkslip/core/application-facts";
import { plainText } from "@pinkslip/core/job-facts";
import { followedSend } from "@pinkslip/core/send-facts";
import { MOVE_TO, shortDate } from "@pinkslip/core/tracker-facts";
import { takesStageDate } from "@pinkslip/domain/application-stages";
import {
  useApplication, useApplySends, useRemoveApplication, useSession, useSetStepDate, useUndoInboundEmail, useUpdateApplication,
} from "@pinkslip/data";
import { AlertDialog, Spinner, toast } from "../../kit";
import {
  Button, CompanyLogo, DateField, DateTile, EmptyNote, IconButton, Menu, MenuChoice, MenuItem, MenuSeparator, Text, TextField, Tooltip,
} from "../../ui";
import { SentSection } from "../apply/SentSection";
import { useSplit } from "../jobs/split";
import { trackerNeighbours } from "../tracker/tracker-order";
import { stageDateField, stageDateFromField, stepDayField, stepDayFromField } from "./dates";
import styles from "./ApplicationPage.module.css";

/** Endings sit in their own group after the stages an application moves through. */
const MOVING = MOVE_TO.slice(0, 5);
const ENDINGS = MOVE_TO.slice(5);

const stageLabel = (stage: ApplicationStage) => MOVE_TO.find((option) => option.stage === stage)?.label ?? stage;

/**
 * An application's page (the app's, apps/native/src/features/redesign/
 * ApplicationPage.tsx), in Matter's detail layout: a 48 toolbar with its
 * menu, then a 640 column. The stage is a menu where the app has its sheet,
 * the date that goes with the stage a field where the app opens its picker,
 * the stamps a timeline, and a send Pinkslip made shows what it sent.
 */
export function ApplicationPage({ from = "today" }: { from?: "today" | "tracker" }) {
  const { applicationId } = useParams({ strict: false }) as { applicationId: string };
  const query = useApplication(applicationId);
  const wide = useSplit();
  const application = query.data;

  if (!application) {
    const gone = query.error instanceof ApiError && query.error.status === 404;
    return <div className={styles.root} data-pane={wide || undefined}>
      {from === "tracker" && <div className={styles.toolbar}><TrackerSteps applicationId={applicationId} /></div>}
      {query.isPending
        ? <div className={styles.waiting}><Spinner label="Loading application" /></div>
        : <EmptyNote icon={CloudSlash} title={gone ? "This isn't in Tracker anymore" : "This application didn't load"}
          message={gone ? "It may have been removed." : "Check your connection and try again."}>
          {!gone && <Button variant="secondary" size="small" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</Button>}
        </EmptyNote>}
    </div>;
  }
  return <ApplicationView application={application} wide={wide} from={from} />;
}

/**
 * Opened from the Tracker: back to it, and the rows above and below, as the
 * job page steps through the list beside it. K and J (or the arrows) step,
 * Escape goes back; a field, menu or dialog keeps its own keys.
 */
function TrackerSteps({ applicationId }: { applicationId: string }) {
  const navigate = useNavigate();
  const { previous, next } = trackerNeighbours(applicationId);
  const go = (id: string | undefined) => {
    if (id) void navigate({ to: "/tracker/$applicationId", params: { applicationId: id }, replace: true });
  };
  const back = () => void navigate({ to: "/tracker" });
  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keys.current = (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable], [role=menu], [role=dialog], [role=alertdialog]")) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const step = key === "j" || key === "ArrowDown" ? next : key === "k" || key === "ArrowUp" ? previous : undefined;
    if (step) { event.preventDefault(); go(step); }
    else if (key === "Escape") { event.preventDefault(); back(); }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return <>
    <Tooltip content="Back to Tracker" shortcut="Esc"><IconButton icon={CaretLeft} label="Back to Tracker" look="quiet" onClick={back} /></Tooltip>
    <Tooltip content="Previous application" shortcut="K"><IconButton icon={CaretUp} label="Previous application" look="quiet" disabled={!previous} onClick={() => go(previous)} /></Tooltip>
    <Tooltip content="Next application" shortcut="J"><IconButton icon={CaretDown} label="Next application" look="quiet" disabled={!next} onClick={() => go(next)} /></Tooltip>
  </>;
}

function ApplicationView({ application, wide, from }: { application: ApplicationDetail; wide: boolean; from: "today" | "tracker" }) {
  const navigate = useNavigate();
  const update = useUpdateApplication();
  const removal = useRemoveApplication();
  const [removing, setRemoving] = useState(false);

  const company = plainText(application.company_name);
  const stamps = stubStamps(application);
  const features = useSession().data?.me?.features;
  const sends = useApplySends(Boolean(features?.auto_apply_send_enabled));
  const send = application.job_id ? followedSend(sends.data, application.job_id) : null;
  const sent = send && !send.dry_run && (send.status === "submitted" || send.status === "unconfirmed") ? send : null;

  const setStage = (stage: ApplicationStage) => {
    if (stage === application.stage) return;
    update.mutate({ id: application.id, stage }, { onError: () => toast.error("Couldn't change the stage. Try again.") });
  };
  const remove = () => removal.mutate({ id: application.id, jobId: application.job_id }, {
    onSuccess: () => {
      setRemoving(false);
      void navigate({ to: from === "tracker" ? "/tracker" : "/today", replace: true });
      toast.success("Removed from Tracker");
    },
    onError: () => toast.error("Couldn't remove it. Try again."),
  });

  const more = <Menu align="end" label="More application actions" tip={{ content: "More" }}
    trigger={<IconButton icon={DotsThree} label="More application actions" look="quiet" />}>
    {application.job_id && <>
      <MenuItem icon={ArrowSquareOut} onSelect={() => void navigate({ to: "/jobs/$jobId", params: { jobId: application.job_id! }, search: { from: "today" } })}>
        Open the posting
      </MenuItem>
      <MenuSeparator />
    </>}
    <MenuItem icon={Trash} tone="danger" onSelect={() => setRemoving(true)}>Stop tracking</MenuItem>
  </Menu>;

  return <article className={styles.root} aria-labelledby="application-title" data-pane={wide || undefined}>
    <div className={styles.toolbar}>
      {from === "tracker" && <TrackerSteps applicationId={application.id} />}
      <span className={styles.spacer} />
      {more}
    </div>
    <div className={styles.column}>
      <header className={styles.identity}>
        <CompanyLogo name={company} domain={application.company_domain ?? application.job?.company_domain} size="page" />
        <div className={styles.heading}>
          <Text role="subhead" weight="medium" tone="ink-2">{company}{application.job?.closed_at ? " · Closed" : ""}</Text>
          <h1 className={styles.title} id="application-title">{plainText(application.title)}</h1>
        </div>
      </header>

      <div className={styles.stage}>
        <Text role="footnote" weight="medium" tone="ink-2">Stage</Text>
        <Menu label="Stage" trigger={<Button variant="secondary" size="small" icon={CaretDown} iconAfter aria-label={`Stage: ${stageLabel(application.stage)}`}>{stageLabel(application.stage)}</Button>}>
          {MOVING.map((option) => <MenuChoice key={option.stage} on={application.stage === option.stage} onSelect={() => setStage(option.stage)}>{option.label}</MenuChoice>)}
          <MenuSeparator />
          {ENDINGS.map((option) => <MenuChoice key={option.stage} on={application.stage === option.stage} onSelect={() => setStage(option.stage)}>{option.label}</MenuChoice>)}
        </Menu>
      </div>

      <NextStep application={application} />
      <Timeline application={application} stamps={stamps} />
      <Notes application={application} />

      {sent && <SentSection send={sent} company={company} />}
    </div>

    <AlertDialog open={removing} onOpenChange={setRemoving} title="Stop tracking this?"
      description="Its steps and dates go with it." confirmLabel="Stop tracking" tone="danger" pending={removal.isPending} onConfirm={remove} />
  </article>;
}

/** The date that goes with the stage: when you'll hear back, what's due, the
 * interview. Stages without one have none. */
function NextStep({ application }: { application: ApplicationDetail }) {
  const update = useUpdateApplication();
  const { stage, stage_date: stored } = application;
  if (!takesStageDate(stage)) return null;
  const facts = stored ? nextRowFacts(stored) : null;
  const title = stageDateTitles[stage] ?? "";
  // A moved stage has no date yet; the one it had belonged to the old stage.
  const addLabel = addStageDateLabels[stage] ?? "Add a hear-back date";
  const save = (value: string | null) => update.mutate({ id: application.id, stage_date: value }, {
    onError: () => toast.error("Couldn't save the date. Try again."),
  });
  return <section className={styles.section} aria-labelledby="next-title">
    <Text as="h2" role="footnote" weight="medium" tone="ink-2" id="next-title">Next</Text>
    <div className={styles.next}>
      {/* With a date: its tile, the step, and the date as words to change it.
          Without: what to add, and Add date (owner, 2026-11-30: no empty
          placeholders). */}
      {facts && <span className={styles.tile}><DateTile month={facts.month} day={facts.day} /></span>}
      <div className={styles.nextText}>
        <Text role="subhead" weight={facts ? "medium" : "regular"} tone={facts ? "ink" : "ink-2"}>{facts ? title : addLabel}</Text>
      </div>
      <DateField aria-label={facts ? `${title} date` : addLabel} time={stage === "interview"} value={stageDateField(stage, stored)}
        look={facts ? "quiet" : "field"} onChange={(value) => { if (value) save(stageDateFromField(stage, value)); }} />
      {stored && <Button variant="plain" size="small" onClick={() => save(null)}>Remove</Button>}
    </div>
  </section>;
}

/** What happened, oldest first as the app's stamps are: each step with its
 * day, which can be corrected, and "Not right?" on one an email recorded. */
function Timeline({ application, stamps }: { application: ApplicationDetail; stamps: Stamp[] }) {
  const navigate = useNavigate();
  const stepDate = useSetStepDate();
  const undo = useUndoInboundEmail();
  const query = useApplication(application.id);
  const [asking, setAsking] = useState<(Stamp & { email: NonNullable<Stamp["email"]> }) | null>(null);
  if (stamps.length === 0) return null;
  const latest = stamps.at(-1);
  const before = stamps.at(-2);

  const confirmUndo = () => {
    if (!asking) return;
    undo.mutate({ emailId: asking.email.id, applicationId: application.id }, {
      onSuccess: async () => {
        setAsking(null);
        const after = await query.refetch();
        if (!after.data) void navigate({ to: "/today", replace: true });
      },
      onError: () => toast.error("Couldn't undo it. Try again."),
    });
  };

  return <section className={styles.section} aria-labelledby="timeline-title">
    <Text as="h2" role="footnote" weight="medium" tone="ink-2" id="timeline-title">What happened</Text>
    <ol className={styles.timeline}>
      {stamps.map((stamp, index) => <li key={`${stamp.stage}-${index}`} className={styles.step} data-now={stamp === latest || undefined}>
        <span className={styles.dot} aria-hidden />
        <span className={styles.stepText}>
          <Text role="subhead" weight={stamp === latest ? "medium" : "regular"}>{stageLabel(stamp.stage)}</Text>
          {stamp.email && <Text role="footnote" tone="ink-3">From an email</Text>}
        </span>
        {stamp.email && stamp === latest && <Button variant="text" size="small" onClick={() => setAsking(stamp as Stamp & { email: NonNullable<Stamp["email"]> })}>Not right?</Button>}
        {stamp.eventId
          ? <DateField aria-label={`${stageLabel(stamp.stage)} date`} value={stepDayField(stamp.occurredAt)} look="quiet"
            onChange={(value) => {
              const day = stepDayFromField(value);
              if (day && stamp.eventId) stepDate.mutate({ id: application.id, eventId: stamp.eventId, day }, { onError: () => toast.error("Couldn't change the date. Try again.") });
            }} />
          : <Text role="subhead" tone="ink-3">{shortDate(stageDateValue(stamp.occurredAt).toISOString())}</Text>}
      </li>)}
    </ol>
    <AlertDialog open={asking !== null} onOpenChange={(open) => { if (!open) setAsking(null); }}
      title={before ? `Back to ${stageLabel(before.stage)}?` : "Remove it from Tracker?"}
      description={asking?.email.subject ? `From “${asking.email.subject}”.` : "From an email you forwarded."}
      confirmLabel={before ? "Undo" : "Remove"} tone={before ? "primary" : "danger"} pending={undo.isPending} onConfirm={confirmUndo} />
  </section>;
}

/** Notes save when you leave the field. */
function Notes({ application }: { application: ApplicationDetail }) {
  const update = useUpdateApplication();
  const [text, setText] = useState(application.notes);
  // Another device's change shows when this one isn't being edited.
  const [saved, setSaved] = useState(application.notes);
  useEffect(() => {
    if (application.notes !== saved) {
      setSaved(application.notes);
      setText(application.notes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the stored notes only; `saved` is left out
  }, [application.notes]);
  const save = () => {
    if (text === saved) return;
    setSaved(text);
    update.mutate({ id: application.id, notes: text }, {
      onError: () => { setSaved(application.notes); toast.error("Couldn't save your notes. Try again."); },
    });
  };
  return <section className={styles.section} aria-labelledby="notes-title">
    <Text as="h2" role="footnote" weight="medium" tone="ink-2" id="notes-title">Notes</Text>
    <TextField multiline look="compact" aria-label="Notes" placeholder="Anything worth remembering" maxLength={10000} value={text} onChange={setText} onBlur={save} />
  </section>;
}
