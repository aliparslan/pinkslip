import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { CalendarBlank, CloudSlash, CheckCircle } from "@phosphor-icons/react";
import type { TodayItem } from "@pinkslip/core/today-plan";
import { useMarkTodaySeen, useToday } from "@pinkslip/data";
import { Spinner } from "../../kit";
import { Button, ButtonLink, DateTile, EmptyNote, JobRow, SectionHeader, Text } from "../../ui";
import { useSplit } from "../jobs/split";
import { useLastLook, websitePlan } from "./plan";
import styles from "./Today.module.css";

export interface TodayListProps {
  /** The application or job open beside the list. */
  selectedId?: string;
}

/** Where a row goes. A saved job has no application page, so it opens the
 * job; stopped sends open their job, whose page shows the questions. */
function targetOf(item: TodayItem): { kind: "application" | "job"; id: string } | null {
  const target = item.target;
  if (target.kind === "application") return { kind: "application", id: target.id };
  if (target.kind === "job") return { kind: "job", id: target.id };
  if (target.kind === "waiting" && target.jobId) return { kind: "job", id: target.jobId };
  return null;
}

/** The id the open page has, as the row would name it, so the row can show it's open. */
export const selectedIdOf = (item: TodayItem) => targetOf(item)?.id;

function TodayRow({ item, selected, last }: { item: TodayItem; selected: boolean; last: boolean }) {
  const target = targetOf(item);
  if (!target) return null;
  return <JobRow
    title={item.headline}
    company={item.company}
    domain={item.logo?.domain}
    place={item.facts}
    age={item.trailing}
    selected={selected}
    last={last}
    density="two"
    leading={item.date ? <DateTile month={item.date.month} day={item.date.day} /> : undefined}
    render={(row) => target.kind === "application"
      ? <Link to="/applications/$applicationId" params={{ applicationId: target.id }} search={{ from: "today" }} {...row} />
      : <Link to="/jobs/$jobId" params={{ jobId: target.id }} search={{ from: "today" }} {...row} />}
  />;
}

/**
 * Today (owner, 2026-11-30; docs/web-people-and-tasks-2026-11-12.md, task 3):
 * what needs you, what changed and what's coming up, as the app's Today
 * lays them out, in the list pane with the toolbar's one title. A row opens
 * beside the list. Opening Today marks it seen on every device.
 */
export function TodayList({ selectedId }: TodayListProps) {
  const wide = useSplit();
  const today = useToday();
  const lastLook = useLastLook();
  const markSeen = useMarkTodaySeen();
  const seen = useRef(false);
  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    markSeen.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when Today opens; `markSeen` is left out
  }, []);

  const plan = useMemo(() => (today.data ? websitePlan(today.data, lastLook) : null), [today.data, lastLook]);
  const sections = useMemo(() => plan ? [
    { title: "Needs you", items: plan.needsYou },
    { title: "What changed", items: plan.changed },
    { title: "Coming up", items: plan.comingUp },
  ].filter((section) => section.items.length > 0) : [], [plan]);
  const rows = sections.reduce((total, section) => total + section.items.length, 0);

  // Nothing tracked at all is the first day; tracking something with nothing
  // to say is the all-clear (the app's two empty states, owner 2026-11-08).
  const firstDay = plan !== null && rows === 0 && (today.data?.tracking ?? 0) === 0;

  return <section className={styles.root} aria-labelledby="today-title" data-pane={wide || undefined}>
    <div className={styles.bar}>
      <Text as="h1" role="section" id="today-title">Today</Text>
    </div>
    <div className={styles.body} aria-busy={today.isFetching || undefined}>
      {today.isPending ? <div className={styles.waiting}><Spinner label="Loading Today" /></div>
        : today.isError && !plan ? <EmptyNote icon={CloudSlash} title="Today didn't load" message="Your applications are safe.">
          <Button variant="secondary" size="small" disabled={today.isFetching} onClick={() => void today.refetch()}>Try again</Button>
        </EmptyNote>
        : firstDay ? <EmptyNote icon={CalendarBlank} title="Nothing yet" message="Save a job or apply to one, and your day shows up here.">
          <ButtonLink variant="primary" size="small" render={(props) => <Link to="/jobs" {...props} />}>Browse jobs</ButtonLink>
        </EmptyNote>
        : rows === 0 ? <EmptyNote icon={CheckCircle} title="You're all caught up" message="Go do something fun!" />
        : sections.map((section, index) => <div key={section.title} role="list" aria-label={section.title}>
          <SectionHeader title={section.title} count={section.items.length} first={index === 0} />
          {section.items.map((item, position) => <div key={item.key} role="listitem">
            <TodayRow item={item} selected={selectedIdOf(item) === selectedId} last={position === section.items.length - 1} />
          </div>)}
        </div>)}
    </div>
  </section>;
}
