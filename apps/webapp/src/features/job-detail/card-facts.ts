import { formatRowLocation, formatRowSalary } from "@pinkslip/core/job-format";
import type { PublicJob } from "@pinkslip/domain/public-jobs";

/** The job card's design: part of its address, so a redesign isn't served
 * from caches holding the old one. */
export const JOB_CARD_VERSION = 2;

export function cardFacts(job: Pick<PublicJob, "salary" | "location">): string {
  return [formatRowSalary(job.salary), formatRowLocation(job.location)].filter(Boolean).join(" · ");
}

const TITLE_LIMIT = 58;

export function cardTitle(title: string): string {
  const clean = title.replace(/\s+/g, " ").trim();
  if (clean.length <= TITLE_LIMIT) return clean;
  const cut = clean.slice(0, TITLE_LIMIT);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), TITLE_LIMIT - 12)).replace(/[\s,–-]+$/, "")}…`;
}
