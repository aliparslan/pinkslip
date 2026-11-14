import type { ATSAdapter, JobListing, JobContent } from "./types";
import { extractSalaryFromHtml, formatLeverSalary } from "./salary";
import { fetchWithTimeout } from "../http";

interface LeverPosting {
  id: string;
  text: string;
  categories: {
    location: string;
    department?: string | null;
  };
  hostedUrl: string;
  createdAt: number;
  descriptionPlain?: string;
  description?: string;
  salaryRange?: { min: number; max: number; currency: string; interval: string };
}

/** Lever sometimes takes more than the usual 15 seconds to start answering a
 * board from Cloudflare (331 timeouts on 58 boards, 2026-11-09 to 11-14), while
 * the same board answers in about a second elsewhere. A board gets 30 seconds
 * and one more try after a timeout or a 5xx. */
const LIST_TIMEOUT_MS = 30_000;
const LIST_ATTEMPTS = 2;

async function fetchBoard(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    const last = attempt >= LIST_ATTEMPTS;
    try {
      const response = await fetchWithTimeout(url, {}, LIST_TIMEOUT_MS);
      if (response.status >= 500 && !last) continue;
      return response;
    } catch (error) {
      const timedOut = error instanceof Error && error.message.startsWith("Request timed out");
      if (!timedOut || last) throw error;
    }
  }
}

export class LeverAdapter implements ATSAdapter {
  readonly name = "lever";

  async fetchJobs(slug: string): Promise<JobListing[]> {
    try {
      const url = `https://api.lever.co/v0/postings/${slug}?mode=json`;
      const response = await fetchBoard(url);

      if (!response.ok) {
        throw new Error(`Lever API ${response.status}`);
      }

      const data: LeverPosting[] = await response.json();

      return data.map((posting) => {
        const salary = formatLeverSalary(posting.salaryRange) ?? extractSalaryFromHtml(posting.description ?? posting.descriptionPlain ?? null);
        return {
          externalId: posting.id,
          title: posting.text,
          url: posting.hostedUrl,
          location: posting.categories.location,
          department: posting.categories.department ?? null,
          postedAt: new Date(posting.createdAt).toISOString(),
          description: posting.description || null,
          salary,
        };
      });
    } catch (e) {
      throw e instanceof Error ? e : new Error(String(e));
    }
  }

  async fetchJobContent(slug: string, externalId: string): Promise<JobContent> {
    const url = `https://api.lever.co/v0/postings/${slug}/${externalId}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return { description: null, salary: null };
    const posting: LeverPosting = await res.json();
    return {
      description: posting.description || null,
      salary: formatLeverSalary(posting.salaryRange) ?? extractSalaryFromHtml(posting.description ?? posting.descriptionPlain ?? null),
    };
  }
}
