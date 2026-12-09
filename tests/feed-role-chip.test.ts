import { describe, expect, test } from "bun:test";
import { availableRoles, chosenRoles, feedParams, filterCount, validateFeedSearch, withoutRefinements } from "../packages/core/src/feed-criteria";

describe("the Role chip", () => {
  test("offers only the roles in the saved search, in display order", () => {
    expect(availableRoles(["backend", "software_engineering", "security"])).toEqual(["software_engineering", "backend", "security"]);
  });

  test("shows forward-deployed roles as SWE, once", () => {
    expect(availableRoles(["software_engineering", "forward_deployed"])).toEqual(["software_engineering"]);
    expect(availableRoles(["forward_deployed"])).toEqual(["software_engineering"]);
  });

  test("offers nothing before the search has loaded", () => {
    expect(availableRoles(undefined)).toEqual([]);
  });

  test("keeps several roles in the order they were picked, once each", () => {
    expect(chosenRoles({ roles: "security,backend,security" })).toEqual(["security", "backend"]);
  });

  test("drops what isn't a role the chip offers", () => {
    expect(chosenRoles({ roles: "backend,forward_deployed,nonsense," })).toEqual(["backend"]);
    expect(chosenRoles({})).toEqual([]);
  });

  test("asks the server for every picked role, and for forward-deployed with SWE", () => {
    expect(feedParams({ roles: "backend" }, [], []).roles).toBe("backend");
    expect(feedParams({ roles: "backend,software_engineering" }, [], []).roles).toBe("backend,software_engineering,forward_deployed");
  });

  test("leaves the list alone until a role is picked", () => {
    expect(feedParams({}, [], [])).not.toHaveProperty("roles");
    expect(feedParams({ roles: "" }, [], [])).not.toHaveProperty("roles");
  });

  test("counts as one filter however many are picked, and Clear filters drops it", () => {
    expect(filterCount({ roles: "backend,security" }, [], [])).toBe(1);
    expect(withoutRefinements({ roles: "backend" })).not.toHaveProperty("roles");
  });
});

describe("the Following chip", () => {
  test("asks for followed companies' jobs only and counts as a filter", () => {
    expect(feedParams({ following: 1 }, [], []).following).toBe("1");
    expect(feedParams({}, [], []).following).toBeUndefined();
    expect(filterCount({ following: 1 }, [], [])).toBe(1);
  });

  test("survives a link and drops anything else", () => {
    expect(validateFeedSearch({ following: "1" }).following).toBe(1);
    expect(validateFeedSearch({ following: "yes" }).following).toBeUndefined();
  });
});
