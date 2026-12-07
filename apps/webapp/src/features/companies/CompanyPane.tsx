import { Link } from "@tanstack/react-router";
import { ArrowSquareOut, ArrowUUpLeft, EyeSlash, Flag } from "@phosphor-icons/react";
import { compactJobAge } from "@pinkslip/core/job-timing";
import { formatCompactSalaryText, formatJobLocation } from "@pinkslip/core/job-format";
import { usePublicCompany, useViewedJobs } from "@pinkslip/data";
import { Button, CompanyLogo, EmptyNote, JobRow, Spinner } from "../../ui";
import { InlineFailure } from "../states/LoadStates";
import { payLabel, type DirectoryCompany } from "./company-facts";
import styles from "./CompanyPane.module.css";

/**
 * A company open beside the Companies table or grid, laid out as Sources'
 * pane is (owner, 2026-12-07): the name in the pane's bar, then the logo and
 * its site, the facts the table gives in a row, what can be done, and its
 * open roles, each opening the job.
 */
export function CompanyPane({ company, signedIn, onHide, onReport }: {
  company: DirectoryCompany;
  signedIn: boolean;
  onHide: () => void;
  onReport: () => void;
}) {
  const { stat } = company;
  const pay = payLabel(stat?.pay ?? null);
  return <div className={styles.root}>
    <div className={styles.top}>
      <div className={styles.identity}>
        <CompanyLogo name={company.name} domain={company.website} size="card" />
        {company.website && <a className={styles.site} href={`https://${company.website}`} target="_blank" rel="noopener noreferrer">
          {company.website}<ArrowSquareOut size={13} aria-hidden />
        </a>}
      </div>
      <dl className={styles.facts}>
        <div><dt>Open roles</dt><dd>{stat ? `${stat.open}${stat.fresh ? ` · ${stat.fresh} new this week` : ""}` : "None right now"}</dd></div>
        {pay && <div><dt>Typical pay</dt><dd>{pay}</dd></div>}
        {stat && stat.sponsors !== null && <div><dt>Sponsors visas</dt><dd>{stat.sponsors ? "On some roles" : "No"}</dd></div>}
        <div><dt>Apply for me</dt><dd>{company.sends ? "Pinkslip can apply for you" : "Apply on their site"}</dd></div>
      </dl>
      {signedIn && <div className={styles.actions}>
        <Button size="small" icon={company.hidden ? ArrowUUpLeft : EyeSlash} onClick={onHide}>{company.hidden ? "Show in Jobs" : "Hide from Jobs"}</Button>
        <Button size="small" variant="plain" icon={Flag} onClick={onReport}>Report a problem</Button>
      </div>}
    </div>
    {stat ? <Roles company={company} signedIn={signedIn} />
      : <EmptyNote title="No open roles" message={`${company.name}’s new roles show up here as they’re posted.`} />}
  </div>;
}

function Roles({ company, signedIn }: { company: DirectoryCompany; signedIn: boolean }) {
  const page = usePublicCompany(company.slug);
  const viewed = useViewedJobs(signedIn);
  const jobs = page.data?.jobs ?? [];
  return <section aria-labelledby="company-pane-roles">
    <h3 className={styles.label} id="company-pane-roles">Open roles</h3>
    {page.isPending ? <div className={styles.waiting}><Spinner label="Loading roles" /></div>
      : page.isError && !page.data ? <InlineFailure title="Roles didn't load" onRetry={() => void page.refetch()} retrying={page.isFetching} />
      : <ul className={styles.list} aria-label={`Open roles at ${company.name}`}>
        {jobs.map((job, index) => <li key={job.id}>
          <JobRow bare density="two" title={job.title} company={company.name}
            place={formatJobLocation(job.location)} pay={formatCompactSalaryText(job.salary ?? "") || null}
            age={compactJobAge(job)} unread={signedIn && !viewed.data?.has(job.id)} last={index === jobs.length - 1}
            render={(row) => <Link to="/jobs/$jobId" params={{ jobId: job.id }} search={{ from: "company", company: company.slug }} {...row} />} />
        </li>)}
      </ul>}
  </section>;
}
