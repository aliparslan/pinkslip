import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { formatRowLocation, formatRowSalary } from "@pinkslip/core/job-format";
import { compactJobAge, jobTimingLabel } from "@pinkslip/core/job-timing";
import { usePublicJobs } from "@pinkslip/data";
import type { PublicJobSummary } from "@pinkslip/domain/public-jobs";
import { JobRow, Text } from "../../ui";
import layout from "./Landing.module.css";
import styles from "./LandingJobs.module.css";

const SHOWN = 8;
const PLACEHOLDER_ROWS = 5;

const stamp = (job: PublicJobSummary) => Date.parse(job.posted_at ?? job.first_seen_at) || 0;

/** "boards.greenhouse.io" and "careers.acme.com" read as the site that holds
 * the posting; two labels is enough to check it by. */
function sourceHost(url: string): string | null {
  try {
    const labels = new URL(url).hostname.replace(/^www\./, "").split(".");
    return labels.slice(-2).join(".") || null;
  } catch {
    return null;
  }
}

/**
 * The freshest public jobs, as the Jobs list draws them (the app kit's
 * two-line row), read-only, each opening its job page. The line under them
 * says where they came from using the postings' own addresses. A failed or
 * empty read hides the whole section: a broken panel on the front page is
 * worse than none.
 */
export function LandingJobs() {
  const query = usePublicJobs();
  const jobs = useMemo(() => {
    const list = query.data?.jobs ?? [];
    return [...list].sort((a, b) => stamp(b) - stamp(a)).slice(0, SHOWN);
  }, [query.data]);
  const hosts = useMemo(() => [...new Set(jobs.map((job) => sourceHost(job.url)).filter((host): host is string => Boolean(host)))].slice(0, 3), [jobs]);

  const loading = query.isPending;
  if (!loading && jobs.length === 0) return null;

  return <section className={layout.split} aria-labelledby="landing-jobs">
    <div className={layout.copy}>
      <h2 id="landing-jobs" className={layout.heading}>Jobs from the company’s own page.</h2>
      <p className={layout.body}>
        Each job is taken from the employer’s careers page and links back to it, with the date it was posted.
      </p>
    </div>
    <div>
      <div className={layout.panel} role="region" aria-label="Latest jobs">
        <div className={layout.toolbar}><Text role="subhead" weight="medium">Jobs</Text></div>
        <div className={styles.list} aria-busy={loading || undefined}>
          {loading
            ? Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => <div key={index} className={styles.placeholder} aria-hidden>
              <span className={styles.logo} />
              <span className={styles.lines}><span className={styles.line} /><span className={styles.short} /></span>
            </div>)
            : jobs.map((job) => <JobRow
              key={job.id}
              density="two"
              title={job.title}
              company={job.company_name}
              domain={job.company_domain}
              place={formatRowLocation(job.location)}
              pay={formatRowSalary(job.salary)}
              age={compactJobAge(job)}
              ageLabel={jobTimingLabel(job)}
              render={(row) => <Link to="/jobs/$jobId" params={{ jobId: job.id }} {...row} />}
            />)}
        </div>
      </div>
      {!loading && hosts.length > 0 && <p className={styles.source}>
        <Text role="footnote" tone="ink-3">{`Taken from ${hosts.join(", ")} and other careers pages. Open any job to see the original posting.`}</Text>
      </p>}
    </div>
  </section>;
}
