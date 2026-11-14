import type { ATSAdapter, JobContent, JobListing } from "./types";
import { extractSalaryFromHtml } from "./salary";
import { isUsJobLocation } from "../us-jobs";
import { fetchWithTimeout } from "../http";

const PAGE_SIZE = 20;
const PAGE_CONCURRENCY = 6;
const WORKDAY_RESULT_CAP = 2000;
/** Workday now and then answers a page with postings that have no title or
 * link, which crashed the poller's title cleanup ("Cannot read properties of
 * undefined (reading 'replace')", 30 boards between 2026-11-09 and 11-13). A
 * second read is normally whole, so such a page is read again before the poll
 * gives up. Dropping the postings instead would count them as missing, and two
 * misses close a job. */
const INCOMPLETE_PAGE_ATTEMPTS = 3;
const INCOMPLETE_PAGE_RETRY_MS = 250;

interface WorkdaySource {
  origin: string;
  tenant: string;
  site: string;
  locale: string | null;
  country: "US";
  boardUrl: string;
}

interface WorkdayPosting {
  title: string;
  externalPath: string;
  locationsText?: string;
  postedOn?: string;
  // Workday tenants occasionally emit null placeholders in this nominally
  // string-only list. Keep the network shape honest and validate each value
  // before using it as a requisition ID.
  bulletFields?: unknown[];
}

interface WorkdayFacetValue {
  descriptor?: string;
  id?: string;
  count?: number;
  facetParameter?: string;
  values?: WorkdayFacetValue[];
}

interface WorkdayJobsResponse {
  total?: number;
  jobPostings?: WorkdayPosting[];
  facets?: WorkdayFacetValue[];
}

interface WorkdayJobDetail {
  jobPostingInfo?: {
    title?: string;
    jobDescription?: string;
    location?: string;
    additionalLocations?: string[];
    startDate?: string;
    jobReqId?: string;
    externalUrl?: string;
  };
}

function localeSegment(value: string) {
  return /^[a-z]{2}-[A-Z]{2}$/.test(value);
}

export function parseWorkdaySource(value: string): WorkdaySource {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Workday source must be a full myworkdayjobs.com board URL");
  }

  if (url.protocol !== "https:" || !url.hostname.endsWith(".myworkdayjobs.com")) {
    throw new Error("Workday source must use an HTTPS myworkdayjobs.com URL");
  }

  const tenant = url.hostname.split(".")[0]?.trim();
  const parts = url.pathname.split("/").filter(Boolean);
  const locale = parts[0] && localeSegment(parts[0]) ? parts.shift()! : null;
  const site = parts.shift()?.trim();

  if (!tenant || !site) {
    throw new Error("Workday source URL must include its public career-site name");
  }

  const country = "US";
  const boardPath = `/${locale ? `${locale}/` : ""}${site}`;
  const boardUrl = `${url.origin}${boardPath}?country=US`;

  return {
    origin: url.origin,
    tenant,
    site,
    locale,
    country,
    boardUrl,
  };
}

export function normalizeWorkdaySource(value: string) {
  return parseWorkdaySource(value).boardUrl;
}

function postedAtFromLabel(label: string | undefined, now = new Date()) {
  if (!label) return null;
  const normalized = label.trim().toLowerCase();
  const result = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  ));

  if (normalized === "posted today") return result.toISOString();
  if (normalized === "posted yesterday") {
    result.setUTCDate(result.getUTCDate() - 1);
    return result.toISOString();
  }

  // Workday buckets anything older than a month as "Posted 30+ Days Ago". The
  // optional `+` used to fall through to null, which is why 53% of open Workday
  // jobs had no posted_at while Greenhouse/Ashby/Lever had none missing at all.
  //
  // The bucketed form is a LOWER BOUND — the job is at least this old, possibly
  // far older. That is still strictly better than null: it sorts and displays
  // sensibly, and the feed applies its own explicit freshness policy, so
  // treating "30+" as exactly 30 cannot distort matching.
  const match = normalized.match(/^posted (\d+)\+? days? ago$/);
  if (!match) return null;
  result.setUTCDate(result.getUTCDate() - Number(match[1]));
  return result.toISOString();
}

function collectFacets(nodes: WorkdayFacetValue[] | undefined, output: WorkdayFacetValue[] = []) {
  for (const node of nodes ?? []) {
    if (node.facetParameter && Array.isArray(node.values)) output.push(node);
    collectFacets(node.values, output);
  }
  return output;
}

function normalizeCountry(value: string) {
  const normalized = value.trim().toLowerCase();
  if (["us", "usa", "united states", "united states of america"].includes(normalized)) {
    return "united states";
  }
  return normalized;
}

function usFacet(response: WorkdayJobsResponse) {
  const requested = normalizeCountry("US");
  const facets = collectFacets(response.facets);
  const candidates = facets.filter((facet) => {
    const key = `${facet.facetParameter ?? ""} ${facet.descriptor ?? ""}`.toLowerCase();
    return key.includes("country");
  });

  for (const facet of candidates) {
    const match = facet.values?.find((value) => {
      const descriptor = normalizeCountry(value.descriptor ?? "");
      return descriptor === requested
        || (requested === "united states" && descriptor.startsWith("united states"));
    });
    if (match?.id && facet.facetParameter) {
      return { parameter: facet.facetParameter, ids: [match.id] };
    }
  }

  for (const facet of facets) {
    const key = `${facet.facetParameter ?? ""} ${facet.descriptor ?? ""}`.toLowerCase();
    if (!key.includes("location") || key.includes("country")) continue;
    const ids = (facet.values ?? [])
      .filter((value) => {
        const descriptor = value.descriptor?.trim() ?? "";
        // Without a country facet, a bare "Remote" bucket may be worldwide.
        // Only select location values that positively identify the US.
        return value.id
          && isUsJobLocation(descriptor)
          && !/^(?:remote|distributed|work from home)$/i.test(descriptor);
      })
      .map((value) => value.id!);
    if (facet.facetParameter && ids.length > 0) {
      return { parameter: facet.facetParameter, ids };
    }
  }

  throw new Error("Workday board does not expose a United States country or location facet");
}

function workdayApiUrl(source: WorkdaySource, suffix: string) {
  return `${source.origin}/wday/cxs/${encodeURIComponent(source.tenant)}/${encodeURIComponent(source.site)}${suffix}`;
}

function isWholePosting(posting: Partial<WorkdayPosting> | null | undefined): boolean {
  return typeof posting?.title === "string" && typeof posting.externalPath === "string";
}

async function fetchPage(
  source: WorkdaySource,
  offset: number,
  appliedFacets: Record<string, string[]>
): Promise<WorkdayJobsResponse> {
  for (let attempt = 1; ; attempt += 1) {
    const page = await readPage(source, offset, appliedFacets);
    const incomplete = (page.jobPostings ?? []).filter((posting) => !isWholePosting(posting)).length;
    if (incomplete === 0) return page;
    if (attempt >= INCOMPLETE_PAGE_ATTEMPTS) {
      throw new Error(`Workday returned ${incomplete} posting${incomplete === 1 ? "" : "s"} without a title or link`);
    }
    await new Promise((resolve) => setTimeout(resolve, INCOMPLETE_PAGE_RETRY_MS * attempt));
  }
}

async function readPage(
  source: WorkdaySource,
  offset: number,
  appliedFacets: Record<string, string[]>
): Promise<WorkdayJobsResponse> {
  const response = await fetchWithTimeout(workdayApiUrl(source, "/jobs"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      appliedFacets,
      limit: PAGE_SIZE,
      offset,
      searchText: "",
    }),
  });

  if (!response.ok) {
    throw new Error(`Workday API ${response.status}`);
  }

  const data = await response.json() as WorkdayJobsResponse;
  if (!Array.isArray(data.jobPostings) || typeof data.total !== "number") {
    throw new Error(`Workday API returned an unexpected payload for ${source.boardUrl}`);
  }
  return data;
}

async function fetchRemainingPages(
  source: WorkdaySource,
  total: number,
  appliedFacets: Record<string, string[]>
) {
  const offsets: number[] = [];
  for (let offset = PAGE_SIZE; offset < total; offset += PAGE_SIZE) offsets.push(offset);

  const postings: WorkdayPosting[] = [];
  for (let index = 0; index < offsets.length; index += PAGE_CONCURRENCY) {
    const batch = await Promise.all(
      offsets.slice(index, index + PAGE_CONCURRENCY)
        .map((offset) => fetchPage(source, offset, appliedFacets))
    );
    for (const page of batch) postings.push(...(page.jobPostings ?? []));
  }
  return postings;
}

function mapPosting(source: WorkdaySource, posting: WorkdayPosting): JobListing {
  const externalId = posting.bulletFields
    ?.find((field): field is string =>
      typeof field === "string" && field.trim().length > 0
    )
    ?.trim() ?? posting.externalPath;
  const rawLocation = posting.locationsText?.trim() || "";
  const aggregateLocation = rawLocation.match(/^(\d+)\s+locations?$/i);
  return {
    externalId,
    title: posting.title,
    url: `${source.origin}/${source.site}${posting.externalPath}`,
    // The response is already scoped through Workday's US country facet. Its
    // aggregate labels are therefore safe to identify as US; never append a US
    // suffix to an explicit foreign location just to make it pass ingestion.
    location: aggregateLocation
      ? `${aggregateLocation[1]} US locations`
      : rawLocation || "United States",
    department: null,
    postedAt: postedAtFromLabel(posting.postedOn),
    description: null,
    salary: null,
  };
}

function detailPath(source: WorkdaySource, jobUrl: string | undefined, externalId: string) {
  if (!jobUrl) {
    if (externalId.startsWith("/job/")) return externalId;
    throw new Error("Workday job detail requires its public job URL");
  }

  const url = new URL(jobUrl);
  if (url.origin !== source.origin) {
    throw new Error("Workday job URL does not match its configured board");
  }

  const parts = url.pathname.split("/").filter(Boolean);
  const siteIndex = parts.indexOf(source.site);
  if (siteIndex < 0) throw new Error("Workday job URL is missing its career-site name");
  const path = `/${parts.slice(siteIndex + 1).join("/")}`;
  if (!path.startsWith("/job/")) throw new Error("Workday job URL is missing its job path");
  return path;
}

function startDateToIso(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return `${value}T00:00:00.000Z`;
}

export class WorkdayAdapter implements ATSAdapter {
  readonly name = "workday";

  async fetchJobs(slug: string): Promise<JobListing[]> {
    const source = parseWorkdaySource(slug);
    let appliedFacets: Record<string, string[]> = {};
    let firstPage = await fetchPage(source, 0, appliedFacets);

    // A globally empty board may not include any facet metadata. The payload is
    // still a complete, schema-valid zero-job snapshot, so return it instead of
    // turning a legitimate closure into a permanent source failure.
    if (firstPage.total === 0) return [];

    const facet = usFacet(firstPage);
    appliedFacets = { [facet.parameter]: facet.ids };
    firstPage = await fetchPage(source, 0, appliedFacets);

    const total = firstPage.total ?? 0;
    if (total >= WORKDAY_RESULT_CAP) {
      throw new Error(
        `Workday board reached its ${WORKDAY_RESULT_CAP}-job United States result cap`
      );
    }

    const postings = [
      ...(firstPage.jobPostings ?? []),
      ...await fetchRemainingPages(source, total, appliedFacets),
    ];

    if (postings.length !== total) {
      throw new Error(`Workday returned ${postings.length} of ${total} expected jobs`);
    }

    const unique = new Map<string, JobListing>();
    for (const posting of postings) {
      const listing = mapPosting(source, posting);
      unique.set(listing.externalId, listing);
    }
    return [...unique.values()];
  }

  async fetchJobContent(
    slug: string,
    externalId: string,
    jobUrl?: string
  ): Promise<JobContent> {
    const source = parseWorkdaySource(slug);
    const path = detailPath(source, jobUrl, externalId);
    const response = await fetchWithTimeout(workdayApiUrl(source, path));
    if (!response.ok) return { description: null, salary: null };

    const data = await response.json() as WorkdayJobDetail;
    const detail = data.jobPostingInfo;
    if (!detail) return { description: null, salary: null };

    const locations = [detail.location, ...(detail.additionalLocations ?? [])]
      .filter((location): location is string => Boolean(location?.trim()));
    const description = detail.jobDescription?.trim() || null;
    return {
      description,
      salary: extractSalaryFromHtml(description),
      location: [...new Set(locations)].join(" / ") || null,
      postedAt: startDateToIso(detail.startDate),
    };
  }
}
