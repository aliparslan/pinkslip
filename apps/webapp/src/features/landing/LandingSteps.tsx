import { useEffect, useRef, useState } from "react";
import { ArrowSquareOut, FileText } from "@phosphor-icons/react";
import { formatRowLocation } from "@pinkslip/core/job-format";
import type { PublicJobSummary } from "@pinkslip/domain/public-jobs";
import { CompanyLogo, StageMark, type StageMarkKind } from "../../ui";
import { sourceHost, useFreshJobs } from "./LandingWindow";
import styles from "./LandingSteps.module.css";

type Company = Pick<PublicJobSummary, "company_name" | "company_domain">;

/* Each step is one sentence: its name in ink, then what Pinkslip does for it
   in grey, at the headline's size (owner, 2026-12-04: no small labels). */
const STEPS = [
  { id: "find", name: "Find.", lead: "Every job links back to the company’s own posting." },
  { id: "track", name: "Track.", lead: "Every application in one place, and where it stands." },
  { id: "apply", name: "Apply.", lead: "Pinkslip applies for you and keeps a copy of what it sent." },
  { id: "follow", name: "Follow up.", lead: "A reminder for everything that’s due." },
] as const;

/**
 * "Everything you need, with tools for each step" (owner, 2026-12-04): each
 * step is its sentence and the part of Pinkslip that does it, shown as the
 * product itself, on panes of one shape and two surfaces (Rex's way, picked
 * over a numbered document; docs/web-landing-research-2026-12-04.md). The
 * companies and jobs are today's real ones; the applications, the sent
 * record and the reminders are made up (owner, 2026-12-04: no "Example"
 * tags, that's a given).
 */
export function LandingSteps({ headingId }: { headingId: string }) {
  const { jobs } = useFreshJobs();
  const list = useRef<HTMLOListElement>(null);
  const [armed, setArmed] = useState(false);

  // Each step's product plays one small moment the first time it's in view
  // (the reminders arrive, a row moves, the proof ticks in), then rests.
  // Without script or with reduced motion it simply rests.
  useEffect(() => {
    const root = list.current;
    if (!root || typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setArmed(true);
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        (entry.target as HTMLElement).dataset.seen = "";
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -25% 0px" });
    root.querySelectorAll("[data-tone]").forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return <div className={styles.root} data-armed={armed || undefined}>
    <h2 id={headingId} className={styles.title}>From the first search to the offer.</h2>
    <ol ref={list} className={styles.steps}>
      {STEPS.map((step) => <li key={step.id} id={`step-${step.id}`} data-tone={step.id} className={styles.step}>
        <div className={styles.copy}>
          <h3 className={styles.heading}>{step.name} <span className={styles.lead}>{step.lead}</span></h3>
        </div>
        <div className={styles.picture}>
          {step.id === "find" && <FindSample jobs={jobs.slice(0, 4)} />}
          {step.id === "track" && <TrackSample companies={jobs.length >= 8 ? jobs.slice(4, 8) : jobs.slice(0, 4)} />}
          {step.id === "apply" && <SentSample />}
          {step.id === "follow" && <Reminders company={jobs[0]} />}
        </div>
      </li>)}
    </ol>
  </div>;
}

/* Today's real jobs, each with the site that holds its posting. */
function FindSample({ jobs }: { jobs: PublicJobSummary[] }) {
  return <div className={styles.card}>
    <div className={styles.cardBar}><span>Jobs</span></div>
    <ul className={styles.sources}>
      {jobs.map((job) => <li key={job.id}>
        <CompanyLogo name={job.company_name} domain={job.company_domain} size="row" />
        <span className={styles.sourceCopy}>
          <span className={styles.sourceTitle}>{job.title}</span>
          <span className={styles.quiet}>{[job.company_name, formatRowLocation(job.location)].filter(Boolean).join(" · ")}</span>
        </span>
        {sourceHost(job.url) && <span className={styles.host}>{sourceHost(job.url)}<ArrowSquareOut size={13} aria-hidden /></span>}
      </li>)}
    </ul>
  </div>;
}

const TRACK: { stage: StageMarkKind; label: string; when: string; nextStep: string }[] = [
  { stage: "interview", label: "Interview", when: "2d", nextStep: "Onsite · Dec 9" },
  { stage: "assessment", label: "Assessment", when: "4d", nextStep: "Take-home · Dec 8" },
  { stage: "applied", label: "Applied", when: "1w", nextStep: "" },
  { stage: "offer", label: "Offer", when: "3w", nextStep: "Reply · Dec 12" },
];

function TrackSample({ companies }: { companies: Company[] }) {
  const rows = TRACK.slice(0, companies.length).map((row, index) => ({ ...row, company: companies[index]! }));
  return <div className={styles.card}>
    <div className={styles.cardBar}><span>Tracker</span></div>
    <table className={styles.table}>
      <thead><tr><th scope="col">Company</th><th scope="col">Stage</th><th scope="col">Moved</th><th scope="col">Next step</th></tr></thead>
      <tbody>
        {rows.map((row) => <tr key={row.company.company_name}>
          <td><span className={styles.who}><CompanyLogo name={row.company.company_name} domain={row.company.company_domain} size="row" />{row.company.company_name}</span></td>
          <td><span className={styles.stage}><StageMark stage={row.stage} />{row.label}</span></td>
          <td className={styles.quiet}>{row.when}</td>
          <td className={styles.quiet}>{row.nextStep}</td>
        </tr>)}
      </tbody>
    </table>
  </div>;
}

/* Made up: the shape of the job pane's "What Pinkslip sent"
   (features/apply/SentSection.tsx). */
function SentSample() {
  return <div className={`${styles.card} ${styles.receipt}`}>
    <div className={styles.cardBar}><span>What Pinkslip sent</span></div>
    <div className={styles.sentSide}>
      <p className={styles.blockLabel}>Proof</p>
      <ol className={styles.proof}>
        <li data-now=""><span className={styles.dot} aria-hidden />Thank-you page<span className={styles.when}>2:14 PM</span></li>
        <li><span className={styles.dot} aria-hidden />Sent by Pinkslip<span className={styles.when}>2:14 PM</span></li>
      </ol>
      <p className={styles.blockLabel}>Resume</p>
      <p className={styles.file}><FileText size={18} aria-hidden />Resume.pdf</p>
    </div>
    <dl className={styles.answers}>
      <div><dt>Are you legally authorized to work in the United States?</dt><dd>Yes</dd></div>
      <div><dt>Will you now or in the future need sponsorship?</dt><dd>No</dd></div>
      <div><dt>How did you hear about this job?</dt><dd>Company careers page</dd></div>
    </dl>
  </div>;
}

/* What's due, as the phone shows it: Pinkslip's reminders stacked, newest on
   top. */
function Reminders({ company }: { company?: Company }) {
  const who = company?.company_name ?? "the company";
  const reminders = [
    { title: "Interview in an hour", text: `${who} · Video call · 2:00 PM`, when: "now" },
    { title: "Send the take-home", text: "Due by 6:00 PM", when: "9:00 AM" },
    { title: "Follow up with the recruiter", text: "A week since you applied", when: "8:30 AM" },
  ];
  return <div className={styles.lock}>
    <p className={styles.lockDate}>Tuesday, December 9</p>
    <ul className={styles.alerts}>
      {reminders.map((reminder) => <li key={reminder.title} className={styles.alert}>
        <img className={styles.alertIcon} src="/icons/apple-touch-icon-180.png" alt="" width={38} height={38} />
        <span className={styles.alertCopy}>
          <span className={styles.alertHead}><span>Pinkslip</span><span>{reminder.when}</span></span>
          <span className={styles.alertTitle}>{reminder.title}</span>
          <span className={styles.alertText}>{reminder.text}</span>
        </span>
      </li>)}
    </ul>
  </div>;
}
