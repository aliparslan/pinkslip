import { describe, it, expect, mock, beforeEach } from "bun:test";
import { GreenhouseAdapter } from "@worker/adapters/greenhouse";
import { stubFetchRejected, stubFetchResolved } from "../mock-fetch";

const MOCK_RESPONSE = {
  jobs: [
    {
      id: 4567890,
      title: "Software Engineer, Backend",
      location: { name: "San Francisco, CA" },
      departments: [{ name: "Engineering" }],
      absolute_url: "https://boards.greenhouse.io/anthropic/jobs/4567890",
      updated_at: "2026-05-01T12:00:00Z",
      first_published: "2026-02-01T09:00:00Z",
    },
    {
      id: 9999999,
      title: "Product Designer",
      location: { name: "Remote" },
      departments: [],
      absolute_url: "https://boards.greenhouse.io/anthropic/jobs/9999999",
      updated_at: "2026-04-20T08:00:00Z",
    },
  ],
};

describe("GreenhouseAdapter", () => {
  let adapter: GreenhouseAdapter;

  beforeEach(() => {
    adapter = new GreenhouseAdapter();
    mock.restore();
  });

  it("has the correct name", () => {
    expect(adapter.name).toBe("greenhouse");
  });

  it("fetches from the correct URL", async () => {
    const fetchMock = stubFetchResolved({
      ok: true,
      json: async () => MOCK_RESPONSE,
    });

    await adapter.fetchJobs("anthropic");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://boards-api.greenhouse.io/v1/boards/anthropic/jobs?content=true&pay_transparency=true",
      expect.objectContaining({ signal: expect.anything() })
    );
  });

  it("correctly maps job fields", async () => {
    stubFetchResolved({
      ok: true,
      json: async () => MOCK_RESPONSE,
    });

    const jobs = await adapter.fetchJobs("anthropic");

    expect(jobs).toHaveLength(2);

    const first = jobs[0];
    expect(first.externalId).toBe("4567890");
    expect(first.title).toBe("Software Engineer, Backend");
    expect(first.location).toBe("San Francisco, CA");
    expect(first.department).toBe("Engineering");
    expect(first.url).toBe("https://boards.greenhouse.io/anthropic/jobs/4567890");
    expect(first.postedAt).toBe("2026-02-01T09:00:00Z");
  });

  it("maps null department when departments array is empty", async () => {
    stubFetchResolved({
      ok: true,
      json: async () => MOCK_RESPONSE,
    });

    const jobs = await adapter.fetchJobs("anthropic");
    expect(jobs[1].department).toBeNull();
  });

  it("gives no date when the first published one is missing", async () => {
    stubFetchResolved({ ok: true, json: async () => MOCK_RESPONSE });

    // The last edit is never a posting date; without one the job reads "Found".
    expect((await adapter.fetchJobs("anthropic"))[1].postedAt).toBeNull();
  });

  it("falls back to the last edit only while real dates are off", async () => {
    stubFetchResolved({ ok: true, json: async () => MOCK_RESPONSE });

    expect((await new GreenhouseAdapter(false).fetchJobs("anthropic"))[0].postedAt).toBe("2026-05-01T12:00:00Z");
  });

  it("throws on non-ok HTTP response", async () => {
    stubFetchResolved({
      ok: false,
      status: 404,
    });

    await expect(adapter.fetchJobs("unknown-company")).rejects.toThrow("Greenhouse API 404");
  });

  it("throws on network error", async () => {
    stubFetchRejected(new Error("Network failure"));

    await expect(adapter.fetchJobs("anthropic")).rejects.toThrow("Network failure");
  });
});
