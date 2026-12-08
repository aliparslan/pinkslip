import { Link, useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { plainText, ticketRows, ticketStub } from "@pinkslip/core/job-facts";
import { formatRowLocation, formatRowSalary } from "@pinkslip/core/job-format";
import { compactJobAge, jobTimingLabel } from "@pinkslip/core/job-timing";
import { usePublicJob, usePublicJobs } from "@pinkslip/data";
import type { CompanySourceType } from "@pinkslip/domain/company-sources";
import type { PublicJobSummary } from "@pinkslip/domain/public-jobs";
import { ApplyButton, CompanyLogo, JobRow, Text, Ticket } from "../../ui";
import { extractPlainTextFromHtml } from "../jobs/job-content";
import { SPLIT_QUERY, useMediaQuery } from "../split/media";
import { useRenderTimeZone } from "../../platform/hydration";
import styles from "./LandingWindow.module.css";

const SHOWN = 8;
const PLACEHOLDER_ROWS = 6;
const CHIPS = ["Level", "Role", "Location", "Pay"];
/** The most of a posting's opening the pane ever shows. */
const EXCERPT = 760;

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
 * under the job pane's own Save and Apply, with the posting's opening lines,
 * and a row opens the job's page. It starts on a job that lists its pay. A failed or empty read hides the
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

/** A full stop after one of these is not a sentence's end ("Inc. 5000"). */
const SHORTENED = /\b(?:Inc|Co|Corp|Ltd|LLC|vs|etc|e\.g|i\.e|U\.S|U\.K|Mr|Ms|Mrs|Dr|St|No|Sr|Jr)\.$/;

/** The opening's whole sentences, up to `EXCERPT`: always the first, cut at
 * a word if it alone runs longer. */
function wholeSentences(text: string): string[] {
  const sentences: string[] = [];
  for (const part of text.split(/(?<=[.!?])\s+(?=[A-Z“"(])/)) {
    const last = sentences.length - 1;
    if (last >= 0 && SHORTENED.test(sentences[last])) sentences[last] += ` ${part}`;
    else sentences.push(part);
  }
  const kept: string[] = [];
  let length = 0;
  for (const sentence of sentences) {
    if (kept.length > 0 && length + sentence.length > EXCERPT) break;
    kept.push(sentence);
    length += sentence.length + 1;
  }
  const first = kept[0] ?? "";
  if (first.length > EXCERPT) return [`${first.slice(0, EXCERPT).replace(/\s+\S*$/, "").replace(/[\s,;:–—-]+$/, "")}…`];
  return kept;
}

/** As many of those sentences as the pane has room for, so the excerpt ends
 * on a full stop near the window's foot whatever the ticket's height. Where
 * that would leave more than two lines empty (the next sentence is a long
 * one, or the first alone doesn't fit), it's cut by lines instead. `box` is
 * the room; its first child is the paragraph. */
function useFitted(text: string) {
  const box = useRef<HTMLDivElement>(null);
  const sentences = useMemo(() => wholeSentences(text), [text]);
  const [fit, setFit] = useState({ text, shown: sentences.length, lines: 0 });
  if (fit.text !== text) setFit({ text, shown: sentences.length, lines: 0 });
  useLayoutEffect(() => {
    const room = box.current;
    const words = room?.firstElementChild;
    if (!room || !(words instanceof HTMLElement) || room.clientHeight === 0 || fit.lines) return;
    const line = parseFloat(getComputedStyle(words).lineHeight);
    const lines = Math.max(1, Math.floor(room.clientHeight / line));
    const spare = room.clientHeight - words.offsetHeight;
    if (spare < 0) setFit(fit.shown > 1 ? { ...fit, shown: fit.shown - 1 } : { ...fit, lines });
    else if (fit.shown < sentences.length && spare > 2 * line) setFit({ ...fit, shown: fit.shown + 1, lines });
  });
  // The room changes with the window: fit again from the whole opening.
  useLayoutEffect(() => {
    const room = box.current;
    if (!room) return;
    let last = `${room.clientWidth}x${room.clientHeight}`;
    const watch = new ResizeObserver(() => {
      const now = `${room.clientWidth}x${room.clientHeight}`;
      if (now === last) return;
      last = now;
      setFit((was) => ({ ...was, shown: sentences.length, lines: 0 }));
    });
    watch.observe(room);
    return () => watch.disconnect();
  }, [sentences]);
  return { box, excerpt: sentences.slice(0, fit.shown).join(" "), lines: fit.lines };
}

/** The pointed-at job, as the job pane opens it (features/job-detail): its
 * toolbar's Save and Apply, the logo beside the company and title, the app's
 * ticket, then the posting's own opening lines. Apply opens the posting, as
 * it does for anyone; Save needs an account, so it goes to sign-in (owner,
 * 2026-12-08). */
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
  const navigate = useNavigate();
  const { box, excerpt, lines } = useFitted(detail.data?.description ? openingText(detail.data.description) : "");
  return <div className={styles.preview}>
    <div className={styles.tools}>
      <ApplyButton size="small" saved={false} state={{ kind: "apply", company: job.company_name, noLink: !job.url }}
        onSave={() => void navigate({ to: "/settings/account" })}
        onPress={() => { window.open(job.url, "_blank", "noopener,noreferrer"); }} />
    </div>
    <div className={styles.identity}>
      <CompanyLogo name={job.company_name} domain={job.company_domain} size="page" />
      <div className={styles.heading}>
        <Text role="subhead" weight="medium" tone="ink-2">{job.company_name}</Text>
        <Text as="h3" role="title2">{plainText(job.title)}</Text>
      </div>
    </div>
    <Ticket rows={rows} stub={stub(job, host, zone)} />
    <div ref={box} className={styles.room}>
      {excerpt && <p className={styles.excerpt} style={lines ? { WebkitLineClamp: lines } : undefined} data-clamped={lines ? "" : undefined}>{excerpt}</p>}
    </div>
  </div>;
}
