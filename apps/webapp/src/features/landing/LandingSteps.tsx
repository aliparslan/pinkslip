import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FileText } from "@phosphor-icons/react";
import type { PublicJobSummary } from "@pinkslip/domain/public-jobs";
import { CompanyLogo, DateTile, StageMark, type StageMarkKind } from "../../ui";
import { useFreshJobs } from "./LandingWindow";
import styles from "./LandingSteps.module.css";

type Company = Pick<PublicJobSummary, "company_name" | "company_domain">;

const STEPS = [
  { id: "find", number: "01", name: "Find", lead: "Every job links back to the company’s own posting." },
  { id: "track", number: "02", name: "Track", lead: "Every application in one place." },
  { id: "apply", number: "03", name: "Apply", lead: "Apply for me, with a copy of what it sent." },
  { id: "follow", number: "04", name: "Follow up", lead: "What’s due, every day." },
] as const;

/**
 * "Everything you need, with tools for each step" (owner, 2026-12-04), laid
 * out as Questions is: the heading and the four steps' names on the left,
 * staying in view and marking the step being read; on the right each step's
 * claim at the headline's size and the part of Pinkslip that does it, all
 * one width, on the page itself. Apply, the step only Pinkslip has, gets the most room.
 * The companies are today's real ones; the applications, the sent record and
 * the day are examples, and say so.
 */
export function LandingSteps({ headingId }: { headingId: string }) {
  const { jobs } = useFreshJobs();
  const companies: Company[] = jobs;
  const [current, setCurrent] = useState<string>(STEPS[0].id);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const root = list.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    // The step crossing the window's upper middle is the one being read.
    const observer = new IntersectionObserver((entries) => {
      const seen = entries.filter((entry) => entry.isIntersecting).map((entry) => (entry.target as HTMLElement).dataset.step);
      if (seen[0]) setCurrent(seen[0]);
    }, { rootMargin: "-35% 0px -60% 0px" });
    root.querySelectorAll("[data-step]").forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return <div className={styles.layout}>
    <div className={styles.aside}>
      <h2 id={headingId} className={styles.title}>From the first search to the offer.</h2>
      <ol className={styles.index}>
        {STEPS.map((step) => <li key={step.id}>
          <a href={`#step-${step.id}`} className={styles.indexLink} aria-current={current === step.id ? "step" : undefined}>
            <span className={styles.number}>{step.number}</span>{step.name}
          </a>
        </li>)}
      </ol>
    </div>
    <ol ref={list} className={styles.steps}>
      {STEPS.map((step) => <li key={step.id} id={`step-${step.id}`} data-step={step.id} className={styles.step}>
        <h3 className={styles.heading}>{step.lead}</h3>
        <div className={styles.picture}>
          {step.id === "find" && <Gems companies={companies.slice(0, 7)} />}
          {step.id === "track" && <TrackSample companies={companies.slice(0, 4)} />}
          {step.id === "apply" && <SentSample />}
          {step.id === "follow" && <TodaySample alert={jobs[0]} company={companies[1]} />}
        </div>
      </li>)}
    </ol>
  </div>;
}

/** Today's companies as tiles with depth and light: real things you'd want
 * to pick up (after Rex's gems; the look is Pinkslip's own). */
function Gems({ companies }: { companies: Company[] }) {
  if (companies.length === 0) return null;
  return <div className={styles.gems} aria-label="Some of today’s companies" role="img">
    {companies.map((company, index) => <span key={company.company_name} className={styles.gem} style={{ "--_i": index } as CSSProperties}>
      <CompanyLogo name={company.company_name} domain={company.company_domain} size="card" />
    </span>)}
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
    <div className={styles.cardBar}><span>Tracker</span><span className={styles.example}>Example</span></div>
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

/* Made up, and labelled Example: the shape of the job pane's "What Pinkslip
   sent" (features/apply/SentSection.tsx). */
function SentSample() {
  return <div className={`${styles.card} ${styles.wide}`}>
    <div className={styles.cardBar}><span>What Pinkslip sent</span><span className={styles.example}>Example</span></div>
    <div className={styles.sent}>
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
    </div>
  </div>;
}

function TodaySample({ alert, company }: { alert?: PublicJobSummary; company?: Company }) {
  return <div className={styles.today}>
    {/* An alert as iOS shows it: the app's own icon, its name and the time,
        then what happened. */}
    {alert && <div className={styles.alert}>
      <img className={styles.alertIcon} src="/icons/apple-touch-icon-180.png" alt="" width={38} height={38} />
      <span className={styles.alertCopy}>
        <span className={styles.alertHead}><span>Pinkslip</span><span>now</span></span>
        <span className={styles.alertTitle}>New job at {alert.company_name}</span>
        <span className={styles.alertText}>{alert.title}</span>
      </span>
    </div>}
    <div className={styles.card}>
      <div className={styles.cardBar}><span>Today</span><span className={styles.example}>Example</span></div>
      <ul className={styles.day}>
        <li><span className={styles.date}><DateTile month="Dec" day="9" /></span><span className={styles.dayCopy}><span>Interview{company ? ` · ${company.company_name}` : ""}</span><span className={styles.quiet}>2:00 PM · Video call</span></span></li>
        <li><span className={styles.date}><DateTile month="Dec" day="11" /></span><span className={styles.dayCopy}><span>Follow up with the recruiter</span><span className={styles.quiet}>A week since you applied</span></span></li>
      </ul>
    </div>
  </div>;
}
