import { describe, expect, it } from "bun:test";
import { takeWorkdayVerifyLink, workdayVerifyKey, workdayVerifyLink } from "../worker/apply/workday-verify";

const LINK = "https://crowdstrike.wd5.myworkdayjobs.com/en-US/crowdstrikecareers/activate/abc123";

function bucket() {
  const files = new Map<string, string>();
  return {
    files,
    get: async (key: string) => files.has(key) ? { json: async () => JSON.parse(files.get(key)!) } : null,
    put: async (key: string, value: string) => { files.set(key, value); },
    delete: async (key: string) => { files.delete(key); },
  } as unknown as R2Bucket & { files: Map<string, string> };
}

describe("Workday's verify-your-email mail", () => {
  it("finds the link on the employer's Workday site", () => {
    expect(workdayVerifyLink("crowdstrike@myworkday.com", "Verify your candidate account", "Click to verify.",
      ["https://crowdstrike.wd5.myworkdayjobs.com/crowdstrikecareers", LINK])).toBe(LINK);
  });
  it("leaves other mail alone", () => {
    expect(workdayVerifyLink("someone@crowdstrike.com", "Verify your account", "", [LINK])).toBeNull();
    expect(workdayVerifyLink("crowdstrike@myworkday.com", "Thank you for applying", "We received it.", [LINK])).toBeNull();
    expect(workdayVerifyLink("crowdstrike@myworkday.com", "Verify your account", "", ["https://evil.test/activate?x=myworkdayjobs.com/"])).toBeNull();
  });
});

describe("the waiting link", () => {
  const now = new Date("2026-12-07T20:00:00Z");
  it("is handed once, to the same site", async () => {
    const files = bucket();
    files.files.set(workdayVerifyKey("u1"), JSON.stringify({ link: LINK, at: now.toISOString() }));
    expect(await takeWorkdayVerifyLink(files, "u1", "adobe.wd5.myworkdayjobs.com", now)).toBeNull();
    expect(await takeWorkdayVerifyLink(files, "u1", "crowdstrike.wd5.myworkdayjobs.com", now)).toBe(LINK);
    expect(await takeWorkdayVerifyLink(files, "u1", "crowdstrike.wd5.myworkdayjobs.com", now)).toBeNull();
  });
  it("goes stale after half an hour", async () => {
    const files = bucket();
    files.files.set(workdayVerifyKey("u1"), JSON.stringify({ link: LINK, at: "2026-12-07T19:00:00Z" }));
    expect(await takeWorkdayVerifyLink(files, "u1", "crowdstrike.wd5.myworkdayjobs.com", now)).toBeNull();
    expect(files.files.size).toBe(0);
  });
});
