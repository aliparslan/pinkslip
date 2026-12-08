import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowSquareOut, CaretDown, CaretRight } from "@phosphor-icons/react";
import { plainText, ticketRows, ticketStub } from "@pinkslip/core/job-facts";
import { formatRowLocation, formatRowSalary } from "@pinkslip/core/job-format";
import { compactJobAge, jobTimingLabel } from "@pinkslip/core/job-timing";
import { usePublicJob, usePublicJobs } from "@pinkslip/data";
import type { CompanySourceType } from "@pinkslip/domain/company-sources";
import type { PublicJobSummary } from "@pinkslip/domain/public-jobs";
import { CompanyLogo, JobRow, Text, Ticket } from "../../ui";
import { extractPlainTextFromHtml } from "../jobs/job-content";
import { SPLIT_QUERY, useMediaQuery } from "../split/media";
import { useRenderTimeZone } from "../../platform/hydration";
import styles from "./LandingWindow.module.css";

const SHOWN = 8;
const PLACEHOLDER_ROWS = 6;
const CHIPS = ["Level", "Role", "Location", "Pay"];
const EXCERPT = 420;

const stamp = (job: PublicJobSummary) => Date.parse(job.posted_at ?? job.first_seen_at) || 0;

/** "boards.greenhouse.io" and "careers.acme.com" read as the site that holds
 * the posting; two labels is enough to check it by. */
export function sourceHost(url: string): string | null {
  try {
    const labels = new URL(url).hostname.replace(/^www\./, "").split(".");
    return labels.slice(-2).join(".") || null;
  } catch {
    return null;
  }
}

/** The hiring systems people know by name; anything else is the company's
 * own site, shown by its address. */
const SYSTEMS: Record<string, { type: CompanySourceType; name: string }> = {
  "greenhouse.io": { type: "greenhouse", name: "Greenhouse" },
  "lever.co": { type: "lever", name: "Lever" },
  "ashbyhq.com": { type: "ashby", name: "Ashby" },
  "myworkdayjobs.com": { type: "workday", name: "Workday" },
  "rippling.com": { type: "rippling", name: "Rippling" },
  "smartrecruiters.com": { type: "smartrecruiters", name: "SmartRecruiters" },
  "workable.com": { type: "workable", name: "Workable" },
};

/** The app's stub ("Posted Oct 9 · via Greenhouse"), or the company's own
 * site when the posting lives there. */
function stub(job: PublicJobSummary, host: string | null, timeZone: string | undefined): string {
  const system = host ? SYSTEMS[host] : undefined;
  const line = ticketStub({ ...job, source_type: system?.type }, timeZone);
  return host && !system ? `${line} · on ${host}` : line;
}

/** The freshest public jobs, newest first, one per company, so the list
 * reads as many employers rather than one employer's openings. */
export function useFreshJobs() {
  const query = usePublicJobs();
  const jobs = useMemo(() => {
    const seen = new Set<string>();
    return [...(query.data?.jobs ?? [])].sort((a, b) => stamp(b) - stamp(a)).filter((job) => {
      if (seen.has(job.company_name)) return false;
      seen.add(job.company_name);
      return true;
    });
  }, [query.data]);
  return { jobs, loading: query.isPending };
}

/**
 * The hero's product (owner, 2026-12-04: show the thing itself, framed, as
 * Zed and Rex do): the desktop site's two panes with today's real jobs. The
 * list is the Jobs list's own rows; pointing at one opens it on the right
 * with the posting's own opening lines, and either opens the job's page. It
 * starts on a job that lists its pay. A failed or empty read hides the
 * whole window: a broken frame on the front page is worse than none.
 */
export function LandingWindow() {
  const { jobs: fresh, loading } = useFreshJobs();
  const jobs = fresh.slice(0, SHOWN);
  const [openId, setOpenId] = useState<string | null>(null);
  // Below this the window is the list alone (LandingWindow.module.css), and
  // a row with nothing open beside it isn't the open one.
  const alone = useMediaQuery("(max-width: 56.249rem)");
  // It opens on the job that shows the product best: pay listed, a real
  // posted date, a title short enough to fit its row.
  // It opens near the top, on a job that shows the product best: pay
  // listed, a real posted date, a title that fits its row.
  const early = jobs.slice(0, 3);
  const open = jobs.find((job) => job.id === openId)
    ?? early.find((job) => formatRowSalary(job.salary) && !job.evergreen && job.title.length <= 40)
    ?? early.find((job) => formatRowSalary(job.salary))
    ?? jobs.find((job) => formatRowSalary(job.salary)) ?? jobs[0];

  if (!loading && jobs.length === 0) return null;

  return <div className={styles.stage}>
    <div className={styles.frame}>
      <div className={styles.list} role="region" aria-label="Latest jobs">
        <div className={styles.bar}>
          <span className={styles.title}>Jobs</span>
        </div>
        <div className={styles.chips} aria-hidden>
          {CHIPS.map((chip) => <span key={chip} className={styles.chip}>{chip}<CaretDown size={10} weight="bold" /></span>)}
        </div>
        <div className={styles.rows} aria-busy={loading || undefined}>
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
              selected={!alone && open?.id === job.id}
              render={(row) => <Link to="/jobs/$jobId" params={{ jobId: job.id }} {...row}
                onMouseEnter={() => setOpenId(job.id)} onFocus={() => setOpenId(job.id)} />}
            />)}
        </div>
      </div>
      <div className={styles.reading} aria-live="polite">
        {open && <JobPreview key={open.id} job={open} />}
      </div>
    </div>
  </div>;
}

/** A posting's first real paragraphs, past any short heading ("About the
 * Team") at the top. Postings sometimes arrive with their HTML escaped, so it
 * is read once as text and again as markup when that happens. */
function openingText(description: string): string {
  if (typeof document === "undefined") return "";
  const node = document.createElement("div");
  node.innerHTML = description;
  if (node.children.length === 0 && /<[a-z]/i.test(node.textContent ?? "")) node.innerHTML = node.textContent ?? "";
  const paragraphs = [...node.querySelectorAll("p, li")].map((block) => (block.textContent ?? "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const start = paragraphs.findIndex((paragraph) => paragraph.length > 60);
  return start >= 0 ? paragraphs.slice(start).join(" ") : extractPlainTextFromHtml(description);
}

/** The pointed-at job, as the job pane opens it (features/job-detail): the
 * logo beside the company and title, the app's ticket with its facts in one
 * row and the places under them, then the posting's own opening lines. */
function JobPreview({ job }: { job: PublicJobSummary }) {
  const detail = usePublicJob(job.id);
  const host = sourceHost(job.url);
  // Two rows of three beside a wide list; where the pane narrows, two to a
  // row so the facts keep their room.
  const wide = useMediaQuery(SPLIT_QUERY);
  const rows = useMemo(() => {
    // The app's facts the posting gives (Level and Experience from the feed's
    // match fact; a public job has no visa reading), with the team ahead of
    // them. Pay shows either way. The site that holds the posting is the
    // stub's to say, once.
    const facts = ticketRows(job).flat().filter((fact) => fact.value !== "Not listed" || fact.label === "Pay");
    const team = job.department ? [{ label: "Team", value: plainText(job.department) }] : [];
    const all = [...team, ...facts];
    const per = wide && all.length > 4 ? 3 : 2;
    return Array.from({ length: Math.ceil(all.length / per) }, (_, index) => all.slice(index * per, index * per + per));
  }, [job, wide]);
  const zone = useRenderTimeZone();
  const text = detail.data?.description ? openingText(detail.data.description) : "";
  // Cut at a word, and never leave a comma or a dash hanging before the ellipsis.
  const excerpt = text.length > EXCERPT ? `${text.slice(0, EXCERPT).replace(/\s+\S*$/, "").replace(/[\s,;:–—-]+$/, "")}…` : text;
  return <div className={styles.preview}>
    <div className={styles.identity}>
      <CompanyLogo name={job.company_name} domain={job.company_domain} size="page" />
      <div className={styles.heading}>
        <Text role="subhead" weight="medium" tone="ink-2">{job.company_name}</Text>
        <Text as="h3" role="title2">{plainText(job.title)}</Text>
      </div>
    </div>
    <Ticket rows={rows} stub={stub(job, host, zone)} />
    {excerpt && <p className={styles.excerpt}>{excerpt}</p>}
    <div className={styles.previewActions}>
      <Link to="/jobs/$jobId" params={{ jobId: job.id }} className={styles.openLink}>Open the job <CaretRight size={12} weight="bold" aria-hidden /></Link>
      {host && <a href={job.url} target="_blank" rel="noopener noreferrer" className={styles.sourceLink}>Original posting <ArrowSquareOut size={13} aria-hidden /></a>}
    </div>
  </div>;
}
