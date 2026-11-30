import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { formatRowLocation, formatRowSalary } from "@pinkslip/core/job-format";
import { compactJobAge } from "@pinkslip/core/job-timing";
import { usePublicJobs } from "@pinkslip/data";
import type { PublicJobSummary } from "@pinkslip/domain/public-jobs";
import { CompanyLogo, Text, Ticket } from "../../ui";
import styles from "./HeroTickets.module.css";

const HAND = 4;

const stamp = (job: PublicJobSummary) => Date.parse(job.posted_at ?? job.first_seen_at) || 0;

/** "boards.greenhouse.io" reads as greenhouse.io: the site holding the posting. */
function host(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").split(".").slice(-2).join(".") || null;
  } catch {
    return null;
  }
}

/**
 * The hero's hand of tickets (owner, 2026-11-30: the first landing page had
 * no character). Today's freshest real jobs printed as Pinkslip's paper
 * tickets, the app's own object, fanned like a hand of cards; the top one
 * carries the app's pink Applied stamp. They deal in one after another,
 * then drift as if held, and straighten when pointed at; the stamp comes
 * down once the hand is dealt. Each opens its job. Until the jobs arrive the
 * hand holds blank paper, so the page doesn't jump; with none it shows the
 * blank hand rather than a broken one.
 */
export function HeroTickets() {
  const query = usePublicJobs();
  const jobs = useMemo(() => [...(query.data?.jobs ?? [])].sort((a, b) => stamp(b) - stamp(a)).slice(0, HAND), [query.data]);

  return <div className={styles.hand} aria-label={jobs.length > 0 ? "Some of today’s jobs" : undefined} role={jobs.length > 0 ? "list" : undefined}>
    {jobs.length === 0
      ? Array.from({ length: HAND }, (_, index) => <div key={index} className={styles.card} aria-hidden>
        <div className={styles.blank} />
      </div>)
      : jobs.map((job, index) => {
        const pay = formatRowSalary(job.salary);
        const source = host(job.url);
        return <Link key={job.id} to="/jobs/$jobId" params={{ jobId: job.id }} className={styles.card} role="listitem"
          aria-label={`${job.title} at ${job.company_name}`}>
          <span className={styles.drift}><Ticket
            head={<span className={styles.head}>
              <CompanyLogo name={job.company_name} domain={job.company_domain} />
              <span className={styles.who}>
                <Text role="subhead" tone="ink-2">{job.company_name}</Text>
                <Text role="body" weight="medium" lines={2}>{job.title}</Text>
              </span>
            </span>}
            rows={[[{ label: "Location", value: formatRowLocation(job.location) ?? "Not listed" }, { label: "Pay", value: pay ?? "Not listed" }]]}
            stub={`Posted ${compactJobAge(job) ?? "recently"} ago${source ? ` · ${source}` : ""}`}
          /></span>
          {index === 1 && <span className={styles.stamp} aria-hidden>Applied</span>}
        </Link>;
      })}
  </div>;
}
