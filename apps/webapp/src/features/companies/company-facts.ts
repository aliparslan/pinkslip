import type { Company, PublicCompanyStat } from "@pinkslip/core/api";
import { compactJobAge } from "@pinkslip/core/job-timing";
import { SENDABLE_ATS } from "@pinkslip/domain/auto-apply";
import { companySlug } from "@pinkslip/domain/public-jobs";

/** One company on the Companies page: its sources joined by name, as its
 * page joins them, with the numbers the public catalog gives it. */
export interface DirectoryCompany {
  slug: string;
  name: string;
  /** The site as a host ("stripe.com"), from the first source that has one. */
  website: string | null;
  /** Every source under this name; hiding hides them all. */
  ids: string[];
  /** Hidden from Jobs: every source is. */
  hidden: boolean;
  /** Pinkslip can apply to its roles (a Greenhouse or Ashby board). */
  sends: boolean;
  /** Undefined when it has no public roles. */
  stat?: PublicCompanyStat;
}

export const hostOf = (website: string) => website.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[/?#].*$/, "").toLowerCase();

/** The followed sources, one entry per name, with their stats. */
export function directoryCompanies(companies: readonly Company[], stats: readonly PublicCompanyStat[]): DirectoryCompany[] {
  const statBySlug = new Map(stats.map((stat) => [stat.slug, stat]));
  const bySlug = new Map<string, DirectoryCompany & { blocked: number }>();
  for (const company of companies) {
    if (!company.enabled) continue;
    const slug = companySlug(company.name);
    if (!slug) continue;
    const site = company.website ? hostOf(company.website) || null : null;
    const known = bySlug.get(slug);
    if (known) {
      known.ids.push(company.id);
      known.blocked += company.blocked ? 1 : 0;
      known.website ??= site;
      known.sends ||= SENDABLE_ATS.has(company.ats_type);
      continue;
    }
    bySlug.set(slug, {
      slug, name: company.name, website: site, ids: [company.id], hidden: false, blocked: company.blocked ? 1 : 0,
      sends: SENDABLE_ATS.has(company.ats_type), stat: statBySlug.get(slug),
    });
  }
  return [...bySlug.values()].map(({ blocked, ...company }) => ({ ...company, hidden: blocked === company.ids.length }));
}

const thousands = (dollars: number) => `$${Math.round(dollars / 5000) * 5}k`;

/** "$150k–$190k", or one figure when both ends round alike. */
export function payLabel(pay: PublicCompanyStat["pay"]): string | null {
  if (!pay) return null;
  const [low, high] = [thousands(pay.low), thousands(pay.high)];
  return low === high ? low : `${low}–${high}`;
}

/** "Seattle, Austin +3". */
export function citiesLabel(stat: PublicCompanyStat | undefined): string | null {
  if (!stat?.cities.length) return null;
  return `${stat.cities.join(", ")}${stat.more_cities ? ` +${stat.more_cities}` : ""}`;
}

/** "7d", "3h": how long since its newest role was posted. */
export const lastPostedAge = (stat: PublicCompanyStat | undefined) =>
  stat?.last_posted ? compactJobAge({ posted_at: stat.last_posted, first_seen_at: stat.last_posted }) : null;
