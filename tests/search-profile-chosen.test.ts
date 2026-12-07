import { describe, expect, it } from "bun:test";
import { chosenWorkAuthorization, DEFAULT_SEARCH_PROFILE, searchChosen } from "../shared/search-profile";

describe("a search the person chose", () => {
  it("isn't the one every new account starts with", () => {
    expect(searchChosen({ ...DEFAULT_SEARCH_PROFILE })).toBe(false);
    expect(searchChosen({ ...DEFAULT_SEARCH_PROFILE, notifications_enabled: true })).toBe(false);
    expect(searchChosen({ ...DEFAULT_SEARCH_PROFILE, roles: [...DEFAULT_SEARCH_PROFILE.roles].reverse() })).toBe(false);
  });

  it("is any change to the search, or a finished setup", () => {
    expect(searchChosen({ ...DEFAULT_SEARCH_PROFILE, location_ids: ["seattle"] })).toBe(true);
    expect(searchChosen({ ...DEFAULT_SEARCH_PROFILE, years_experience: 3 })).toBe(true);
    expect(searchChosen({ ...DEFAULT_SEARCH_PROFILE, onboarding_completed_at: "2026-12-07T00:00:00Z" })).toBe(true);
  });
});

describe("work authorization the person chose", () => {
  it("leaves the default unanswered until setup", () => {
    expect(chosenWorkAuthorization(DEFAULT_SEARCH_PROFILE)).toBeNull();
    expect(chosenWorkAuthorization({ ...DEFAULT_SEARCH_PROFILE, onboarding_completed_at: "2026-12-07T00:00:00Z" })).toBe("authorized");
    expect(chosenWorkAuthorization({ ...DEFAULT_SEARCH_PROFILE, work_authorization: "sponsorship" })).toBe("sponsorship");
  });
});
