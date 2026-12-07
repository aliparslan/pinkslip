import { useNavigate, useRouter } from "@tanstack/react-router";
import { searchChosen } from "@pinkslip/domain/search-profile";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarBlank, CaretLeft, Plus, UsersThree } from "@phosphor-icons/react";
import type { PublicCompany } from "@pinkslip/core/api";
import { fitsYourSearch, plainText } from "@pinkslip/core/job-facts";
import { usePreferences, useViewedJobs } from "@pinkslip/data";
import { Button, ButtonLink, CompanyLogo, EmptyNote, IconButton, Segmented, Text } from "../../ui";
import { JobList, type ListSection } from "../jobs/JobList";
import type { JobRowJob } from "../jobs/JobRow";
import { useJobActions } from "../jobs/useJobActions";
import { useSplit } from "../jobs/split";
import styles from "./CompanyPage.module.css";

type Tab = "jobs" | "people" | "events";

export const hostOf = (website: string) => website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

/**
 * A company's page, the iOS app's (apps/native/src/features/redesign/
 * CompanyPage.tsx) laid out for a desk: the logo and name, Follow and its
 * careers site, then Jobs, People and Events. Jobs lists every open job the
 * public catalog has for it, the ones that fit a signed-in person's search on
 * top; People and Events keep their place with nothing in them yet (owner,
 * 2026-12-07). A job opens beside the list, as from Jobs.
 */
export function CompanyPage({ data, selectedId, onOrderChange }: { data: PublicCompany; selectedId?: string; onOrderChange?: (ids: string[]) => void }) {
  const wide = useSplit();
  const [tab, setTab] = useState<Tab>("jobs");
  const { actions, dialog, onOpen, access } = useJobActions("feed");
  const profile = usePreferences(access.personal).data?.search_profile;
  const viewed = useViewedJobs(access.personal);
  const name = plainText(data.company.name);
  const website = data.company.website ? `https://${hostOf(data.company.website)}` : null;
  const leave = useLeaveCompany(data.company.slug);

  const { jobs, sections } = useMemo(() => {
    const fitting = profile && searchChosen(profile) ? data.jobs.filter((job) => fitsYourSearch(job, profile).length > 0) : [];
    const others = data.jobs.filter((job) => !fitting.includes(job));
    const list: ListSection[] = [];
    if (fitting.length) list.push({ title: "Fits your search", start: 0, count: fitting.length });
    if (others.length) list.push({ title: fitting.length ? "Other roles" : "Open roles", start: fitting.length, count: others.length });
    return { jobs: [...fitting, ...others] as JobRowJob[], sections: list };
  }, [data.jobs, profile]);
  // J and K step through the jobs in the order they're shown.
  useEffect(() => onOrderChange?.(jobs.map((job) => job.id)), [jobs, onOrderChange]);

  return <section className={styles.root} aria-labelledby="company-title" data-pane={wide || undefined}>
    {/* Phones get the shell's Back; beside a job the pane brings its own. */}
    {wide && <div className={styles.bar}><IconButton icon={CaretLeft} label="Back" look="quiet" onClick={leave} /></div>}
    <header className={styles.header}>
      <div className={styles.identity}>
        <CompanyLogo name={name} domain={data.company.website} size="page" />
        <div className={styles.name}>
          <Text as="h1" role="title2" id="company-title">{name}</Text>
          {website && <Text role="subhead" tone="ink-2" lines={1}>{hostOf(website)}</Text>}
        </div>
      </div>
      <div className={styles.buttons}>
        <Button size="small" icon={Plus} disabled>Follow · Soon</Button>
        {website && <ButtonLink size="small" render={(props) => <a href={website} target="_blank" rel="noopener noreferrer" {...props} />}>Careers site</ButtonLink>}
      </div>
      {/* The switch keeps to its options' width, as Matter's does. */}
      <div className={styles.tabs}><Segmented label={`${name} pages`} value={tab} onChange={setTab} options={[
        { value: "jobs", label: jobs.length ? `Jobs ${jobs.length}` : "Jobs" },
        { value: "people", label: "People · Soon" },
        { value: "events", label: "Events" },
      ]} /></div>
    </header>

    <div className={styles.list}>
      {tab === "people"
        ? <EmptyNote icon={UsersThree} title="Coming soon" message={`People at ${name} will show up here.`} />
        : tab === "events"
          ? <EmptyNote icon={CalendarBlank} title="Nothing coming up" message={`${name}’s info sessions and fairs show up here.`} />
          : jobs.length === 0
            ? <EmptyNote title="No open jobs" message={`${name}’s new roles show up here as they’re posted.`} />
            : <JobList jobs={jobs} label={`Jobs at ${name}`} viewed={viewed.data} selectedId={selectedId} sections={sections}
              density={wide ? "two" : undefined} from="company" company={data.company.slug} onOpen={onOpen} actions={actions} />}
    </div>
    {dialog}
  </section>;
}

/** Back out of the company: to wherever the person was before they opened
 * it, past any jobs they opened beside it, or to Jobs when they arrived here
 * straight from a link. */
function useLeaveCompany(slug: string) {
  const router = useRouter();
  const navigate = useNavigate();
  const entry = useRef<number | null>(null);
  useEffect(() => { entry.current = router.history.location.state.__TSR_index; }, [router, slug]);
  return () => {
    const start = entry.current ?? 0;
    const now = router.history.location.state.__TSR_index;
    if (start > 0) router.history.go(-(now - start + 1));
    else void navigate({ to: "/jobs" });
  };
}

/** The pane beside a company's list before a job is picked; blank when there
 * is nothing to pick, as Today's is. */
export function PickCompanyJob({ jobs }: { jobs: number }) {
  return <div className={styles.pick}>
    {jobs > 0 && <Text role="subhead" tone="ink-3">Pick a job to see it here.</Text>}
  </div>;
}
