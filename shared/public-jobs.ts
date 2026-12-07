/** Anonymous catalog data. Personal and administrative fields are never part of this contract. */
export interface PublicJobSummary {
  id: string;
  title: string;
  url: string;
  company_name: string;
  company_domain: string;
  location: string;
  department: string | null;
  salary: string | null;
  posted_at: string | null;
  first_seen_at: string;
  evergreen: boolean;
  /** The level and stated years, worded as the app's feed words them
   * ("New-grad role", "Asks for 3+ years"), for the ticket's Level and
   * Experience; null when the posting doesn't say. */
  match_fact?: string | null;
}
export interface PublicJob extends PublicJobSummary {
  description: string | null;
}
export interface PublicJobList {
  jobs: PublicJobSummary[];
}

/** A company's public page: who it is, and its open public jobs. */
export interface PublicCompany {
  company: { slug: string; name: string; website: string | null };
  jobs: PublicJobSummary[];
}

/**
 * The company's address on the web ("JPMorgan Chase" is `jpmorgan-chase`,
 * "AT&T" is `at-and-t`). Sources that share a name share a page, as the
 * iPhone app's company page joins them.
 */
export function companySlug(name: string): string {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
