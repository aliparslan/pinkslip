import { beforeEach, describe, expect, it, mock } from "bun:test";
import {
  normalizeWorkdaySource,
  parseWorkdaySource,
  WorkdayAdapter,
} from "@worker/adapters/workday";
import { isEligibleJobListing } from "@worker/job-scope";

const SOURCE_URL =
  "https://example.wd5.myworkdayjobs.com/en-US/ExternalCareerSite";
const API_URL =
  "https://wd5.myworkdaysite.com/wday/cxs/example/ExternalCareerSite/jobs";

function response(json: unknown, ok = true, status = 200, headers: Record<string, string> = {}) {
  return { ok, status, headers: new Headers(headers), json: async () => json };
}

const US_COUNTRY_FACET = [{
  facetParameter: "locationMainGroup",
  values: [{
    facetParameter: "locationCountry",
    descriptor: "Country",
    values: [{
      descriptor: "United States of America",
      id: "country-us",
      count: 100,
    }],
  }],
}];

describe("WorkdayAdapter", () => {
  let adapter: WorkdayAdapter;

  beforeEach(() => {
    adapter = new WorkdayAdapter();
    mock.restore();
  });

  it("parses and normalizes a public Workday board URL", () => {
    expect(parseWorkdaySource(`${SOURCE_URL}/job/Austin/Test_R123`).site)
      .toBe("ExternalCareerSite");
    expect(normalizeWorkdaySource(`${SOURCE_URL}/job/Austin/Test_R123?country=US`))
      .toBe(`${SOURCE_URL}?country=US`);
    expect(normalizeWorkdaySource(SOURCE_URL)).toBe(`${SOURCE_URL}?country=US`);
    expect(normalizeWorkdaySource(`${SOURCE_URL}?country=CA`)).toBe(`${SOURCE_URL}?country=US`);
  });

  it("fetches and maps a single page of jobs", async () => {
    const fetchMock = mock()
      .mockResolvedValueOnce(response({
        total: 100,
        jobPostings: [],
        facets: US_COUNTRY_FACET,
      }))
      .mockResolvedValueOnce(response({
        total: 2,
        jobPostings: [
          {
            title: "Software Engineer",
            externalPath: "/job/Austin/Software-Engineer_R123",
            locationsText: "Austin, TX",
            postedOn: "Posted Today",
            // NVIDIA currently emits a null placeholder before the public
            // requisition ID. It must not take down the entire company poll.
            bulletFields: [null, " R123 "],
          },
          {
            title: "Product Designer",
            externalPath: "/job/Remote/Product-Designer_R456",
            locationsText: "2 Locations",
            postedOn: "Posted 4 Days Ago",
            bulletFields: ["R456"],
          },
        ],
        facets: [],
      }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const jobs = await adapter.fetchJobs(SOURCE_URL);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(API_URL, expect.objectContaining({
      method: "POST",
    }));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      appliedFacets: { locationCountry: ["country-us"] },
      limit: 20,
      offset: 0,
      searchText: "",
    });
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toEqual(expect.objectContaining({
      externalId: "R123",
      title: "Software Engineer",
      location: "Austin, TX",
      url: "https://example.wd5.myworkdayjobs.com/ExternalCareerSite/job/Austin/Software-Engineer_R123",
      description: null,
    }));
    expect(jobs[1].location).toBe("2 US locations");
  });

  it("accepts a complete zero-job board even when Workday omits facets", async () => {
    const fetchMock = mock().mockResolvedValueOnce(response({
      total: 0,
      jobPostings: [],
      facets: [],
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(await adapter.fetchJobs(SOURCE_URL)).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reads a board whose every listed place is abroad as having no jobs", async () => {
    const abroad = ["Dubai, United Arab Emirates", "Mexico City, Mexico", "Riyadh, Saudi Arabia"];
    const fetchMock = mock().mockResolvedValue(response({
      total: 3,
      jobPostings: abroad.map((place, index) => ({
        title: "Analyst", externalPath: `/job/Abroad/Analyst_R${index}`, locationsText: place, bulletFields: [`R${index}`],
      })),
      facets: [{
        facetParameter: "locationMainGroup",
        values: [{
          facetParameter: "locations",
          descriptor: "Locations",
          values: abroad.map((descriptor, index) => ({ descriptor, id: `place-${index}`, count: 1 })),
        }],
      }],
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(await adapter.fetchJobsSnapshot(SOURCE_URL)).toEqual({ jobs: [], complete: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reads a board whose country list leaves out the United States as having no jobs", async () => {
    globalThis.fetch = mock().mockResolvedValue(response({
      total: 4,
      jobPostings: [],
      facets: [{
        facetParameter: "locationCountry",
        descriptor: "Country",
        values: [{ descriptor: "Canada", id: "country-ca", count: 4 }],
      }],
    })) as unknown as typeof fetch;

    expect(await adapter.fetchJobs(SOURCE_URL)).toEqual([]);
  });

  it("still fails a board with jobs that lists no places", async () => {
    globalThis.fetch = mock().mockResolvedValue(response({
      total: 4,
      jobPostings: [],
      facets: [
        { facetParameter: "jobFamilyGroup", descriptor: "Job Category", values: [{ descriptor: "Other", id: "other" }] },
        { facetParameter: "locationMainGroup", values: [{ facetParameter: "locations", descriptor: "Locations", values: [] }] },
      ],
    })) as unknown as typeof fetch;

    await expect(adapter.fetchJobs(SOURCE_URL)).rejects.toThrow("does not expose a United States country or location facet");
  });

  it("still fails a board that names the United States with nothing to filter on", async () => {
    globalThis.fetch = mock().mockResolvedValue(response({
      total: 4,
      jobPostings: [],
      facets: [{
        facetParameter: "locationCountry",
        descriptor: "Country",
        values: [{ descriptor: "United States of America", count: 4 }, { descriptor: "Canada", id: "country-ca", count: 1 }],
      }],
    })) as unknown as typeof fetch;

    await expect(adapter.fetchJobs(SOURCE_URL)).rejects.toThrow("does not expose a United States country or location facet");
  });

  it("never relabels an explicit foreign location as United States", async () => {
    globalThis.fetch = mock()
      .mockResolvedValueOnce(response({ total: 1, jobPostings: [], facets: US_COUNTRY_FACET }))
      .mockResolvedValueOnce(response({
        total: 1,
        jobPostings: [{
          title: "Mechanical Product Engineer",
          externalPath: "/job/Vietnam/Mechanical-Product-Engineer_R789",
          locationsText: "Vietnam, Remote",
          bulletFields: ["R789"],
        }],
        facets: [],
      })) as unknown as typeof fetch;

    const jobs = await adapter.fetchJobs(SOURCE_URL);
    expect(jobs[0].location).toBe("Vietnam, Remote");
  });

  it("marks the \"Posted 30+ Days Ago\" bucket as stale", async () => {
    // Workday buckets anything older than a month as "Posted 30+ Days Ago".
    // The optional "+" used to fall through to null, leaving 53% of open
    // Workday jobs undated while every other source had none missing.
    const fetchMock = mock()
      .mockResolvedValueOnce(response({ total: 1, jobPostings: [], facets: US_COUNTRY_FACET }))
      .mockResolvedValueOnce(response({
        total: 2,
        jobPostings: [
          {
            title: "Old Engineer",
            externalPath: "/job/Austin/Old-Engineer_R900",
            locationsText: "Austin, TX",
            postedOn: "Posted 30+ Days Ago",
            bulletFields: ["R900"],
          },
          {
            title: "Unparseable Engineer",
            externalPath: "/job/Austin/Unparseable_R901",
            locationsText: "Austin, TX",
            postedOn: "Sometime last quarter",
            bulletFields: ["R901"],
          },
        ],
        facets: [],
      }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const jobs = await adapter.fetchJobs(SOURCE_URL);

    // Lower bound, not an exact date: at least 30 days old.
    expect(jobs[0].postedAt).not.toBeNull();
    const ageDays =
      (Date.now() - new Date(jobs[0].postedAt as string).getTime()) / 86_400_000;
    expect(ageDays).toBeGreaterThanOrEqual(29.5);
    expect(ageDays).toBeLessThan(31.5);
    expect(isEligibleJobListing(jobs[0])).toBe(false);

    expect(jobs[1].postedAt).toBeNull();
  });

  it("paginates in 20-job pages", async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => ({
      title: `Job ${index}`,
      externalPath: `/job/Test/Job-${index}_R${index}`,
      locationsText: "Remote",
      bulletFields: [`R${index}`],
    }));
    const fetchMock = mock()
      .mockResolvedValueOnce(response({
        total: 100,
        jobPostings: [],
        facets: US_COUNTRY_FACET,
      }))
      .mockResolvedValueOnce(response({
        total: 21,
        jobPostings: firstPage,
        facets: [],
      }))
      .mockResolvedValueOnce(response({
        total: 0,
        jobPostings: [{
          title: "Job 20",
          externalPath: "/job/Test/Job-20_R20",
          locationsText: "Remote",
          bulletFields: ["R20"],
        }],
        facets: [],
      }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const jobs = await adapter.fetchJobs(SOURCE_URL);

    expect(jobs).toHaveLength(21);
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).offset).toBe(20);
  });

  it("reads a page again when Workday leaves a posting without a title", async () => {
    const whole = { title: "Software Engineer", externalPath: "/job/Test/Software-Engineer_R1", locationsText: "Remote", bulletFields: ["R1"] };
    const fetchMock = mock()
      .mockResolvedValueOnce(response({ total: 100, jobPostings: [], facets: US_COUNTRY_FACET }))
      .mockResolvedValueOnce(response({ total: 1, jobPostings: [{ bulletFields: ["R1"], locationsText: "Remote" }], facets: [] }))
      .mockResolvedValueOnce(response({ total: 1, jobPostings: [whole], facets: [] }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const jobs = await adapter.fetchJobs(SOURCE_URL);

    expect(jobs.map((job) => job.title)).toEqual(["Software Engineer"]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("keeps one address for a board with no data center in its hostname", async () => {
    const fetchMock = mock().mockResolvedValueOnce(response({ total: 0, jobPostings: [] }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await adapter.fetchJobs("https://example.myworkdayjobs.com/Careers");

    expect(fetchMock.mock.calls[0][0]).toBe("https://example.myworkdayjobs.com/wday/cxs/example/Careers/jobs");
  });

  it("names Pinkslip in every request", async () => {
    const fetchMock = mock().mockResolvedValueOnce(response({ total: 0, jobPostings: [] }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await adapter.fetchJobs(SOURCE_URL);

    expect(fetchMock.mock.calls[0][1].headers["user-agent"]).toBe("Pinkslip/1.0 (+https://pinkslip.work)");
  });

  it("tells a Cloudflare challenge from a rate limit", async () => {
    globalThis.fetch = mock()
      .mockResolvedValueOnce(response(null, false, 429, { "cf-mitigated": "challenge" })) as unknown as typeof fetch;
    await expect(adapter.fetchJobs(SOURCE_URL)).rejects.toThrow("Workday API 429 (Cloudflare challenge)");

    globalThis.fetch = mock().mockResolvedValueOnce(response(null, false, 429)) as unknown as typeof fetch;
    await expect(adapter.fetchJobs(SOURCE_URL)).rejects.toThrow(/^Workday API 429$/);
  });

  it("fails the poll plainly when the page stays incomplete", async () => {
    const fetchMock = mock()
      .mockResolvedValueOnce(response({ total: 100, jobPostings: [], facets: US_COUNTRY_FACET }))
      .mockResolvedValue(response({ total: 1, jobPostings: [{ externalPath: "/job/Test/Untitled_R2" }], facets: [] }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(adapter.fetchJobs(SOURCE_URL)).rejects.toThrow("Workday returned 1 posting without a title or link");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("leaves a lone broken posting out of a poll and marks the snapshot incomplete", async () => {
    const whole = { title: "Software Engineer", externalPath: "/job/Test/Software-Engineer_R1", locationsText: "Remote", bulletFields: ["R1"] };
    const fetchMock = mock()
      .mockResolvedValueOnce(response({ total: 100, jobPostings: [], facets: US_COUNTRY_FACET }))
      .mockResolvedValue(response({ total: 2, jobPostings: [whole, { externalPath: "/job/Test/Untitled_R2" }], facets: [] }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const snapshot = await adapter.fetchJobsSnapshot(SOURCE_URL);

    expect(snapshot.complete).toBe(false);
    expect(snapshot.jobs.map((job) => job.externalId)).toEqual(["R1"]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("calls a whole board's snapshot complete", async () => {
    const whole = { title: "Software Engineer", externalPath: "/job/Test/Software-Engineer_R1", locationsText: "Remote", bulletFields: ["R1"] };
    globalThis.fetch = mock()
      .mockResolvedValueOnce(response({ total: 100, jobPostings: [], facets: US_COUNTRY_FACET }))
      .mockResolvedValueOnce(response({ total: 1, jobPostings: [whole], facets: [] })) as unknown as typeof fetch;

    expect(await adapter.fetchJobsSnapshot(SOURCE_URL)).toEqual({ jobs: [expect.objectContaining({ externalId: "R1" })], complete: true });
  });

  it("still fails a poll when more than a few postings are broken", async () => {
    const broken = Array.from({ length: 4 }, (_, i) => ({ externalPath: `/job/Test/Untitled_R${i}` }));
    globalThis.fetch = mock()
      .mockResolvedValueOnce(response({ total: 100, jobPostings: [], facets: US_COUNTRY_FACET }))
      .mockResolvedValue(response({ total: 4, jobPostings: broken, facets: [] })) as unknown as typeof fetch;

    await expect(adapter.fetchJobsSnapshot(SOURCE_URL)).rejects.toThrow("Workday returned 4 postings without a title or link");
  });

  it("applies an explicit country facet before pagination", async () => {
    const fetchMock = mock()
      .mockResolvedValueOnce(response({
        total: 2000,
        jobPostings: [],
        facets: [{
          facetParameter: "locationMainGroup",
          values: [{
            facetParameter: "locationCountry",
            descriptor: "Country",
            values: [{
              descriptor: "United States of America",
              id: "country-us",
              count: 1,
            }],
          }],
        }],
      }))
      .mockResolvedValueOnce(response({
        total: 1,
        jobPostings: [{
          title: "US Engineer",
          externalPath: "/job/Remote/US-Engineer_R1",
          locationsText: "US, Remote",
          bulletFields: ["R1"],
        }],
        facets: [],
      }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const jobs = await adapter.fetchJobs(SOURCE_URL);

    expect(jobs).toHaveLength(1);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).appliedFacets)
      .toEqual({ locationCountry: ["country-us"] });
  });

  it("falls back to US location values when a country facet is unavailable", async () => {
    const fetchMock = mock()
      .mockResolvedValueOnce(response({
        total: 200,
        jobPostings: [],
        facets: [{
          facetParameter: "locations",
          descriptor: "Locations",
          values: [
            { descriptor: "Los Gatos", id: "los-gatos" },
            { descriptor: "London", id: "london" },
            { descriptor: "Remote", id: "global-remote" },
            { descriptor: "USA - Remote", id: "us-remote" },
          ],
        }],
      }))
      .mockResolvedValueOnce(response({
        total: 0,
        jobPostings: [],
        facets: [],
      }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await adapter.fetchJobs(SOURCE_URL);

    expect(JSON.parse(fetchMock.mock.calls[1][1].body).appliedFacets)
      .toEqual({ locations: ["los-gatos", "us-remote"] });
  });

  it("rejects a US-filtered board at Workday's result cap", async () => {
    globalThis.fetch = mock()
      .mockResolvedValueOnce(response({
        total: 3000,
        jobPostings: [],
        facets: US_COUNTRY_FACET,
      }))
      .mockResolvedValueOnce(response({
        total: 2000,
        jobPostings: [],
        facets: [],
      })) as unknown as typeof fetch;

    await expect(adapter.fetchJobs(SOURCE_URL)).rejects.toThrow(
      "United States result cap"
    );
  });

  it("fetches detail content and structured metadata", async () => {
    const detailUrl =
      "https://wd5.myworkdaysite.com/wday/cxs/example/ExternalCareerSite/job/Austin/Software-Engineer_R123";
    const fetchMock = mock().mockResolvedValue(response({
      jobPostingInfo: {
        jobDescription: "<p>Expected pay is $120,000 - $160,000 annually.</p>",
        location: "Austin, TX",
        additionalLocations: ["US, Remote"],
        startDate: "2026-06-08",
      },
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const content = await adapter.fetchJobContent(
      SOURCE_URL,
      "R123",
      `${SOURCE_URL}/job/Austin/Software-Engineer_R123`
    );

    expect(fetchMock).toHaveBeenCalledWith(
      detailUrl,
      expect.objectContaining({ signal: expect.anything() })
    );
    expect(content).toEqual({
      description: "<p>Expected pay is $120,000 - $160,000 annually.</p>",
      salary: "$120,000 - $160,000",
      location: "Austin, TX / US, Remote",
      postedAt: "2026-06-08T00:00:00.000Z",
    });
  });

  it("rejects non-Workday URLs", () => {
    expect(() => parseWorkdaySource("https://example.com/jobs"))
      .toThrow("myworkdayjobs.com");
  });
});
