import { describe, expect, it } from "bun:test";
import { bestOption, misreads, placeMatch, showsWanted } from "@worker/apply/read-back";
import type { FillStep, FormControl } from "../shared/application-form";
import { PLACE_MATCH_CASES } from "../shared/place-match-cases";

const step = (kind: FillStep["kind"], value: FillStep["value"], extra: Partial<FillStep> = {}): FillStep => ({ ref: "r", kind, value, ...extra });
const shows = (kind: FillStep["kind"], wanted: FillStep["value"], shown: string | string[], options: string[] = [], extra: Partial<FillStep> = {}) =>
  showsWanted(step(kind, wanted, extra), shown, options);

describe("reading an answer back", () => {
  it("holds text to what went in, apart from spacing, case and punctuation", () => {
    expect(shows("text", "Ali Arslan", "ali  arslan")).toBe(true);
    expect(shows("text", "I'm moving to New York", "I’m moving to New York.")).toBe(true);
    expect(shows("text", "Ali", "Alex")).toBe(false);
    // A box that cut the answer short.
    expect(shows("textarea", "I build payment systems and love it", "I build payment systems")).toBe(false);
  });

  it("reads dates by their numbers, and catches a rewritten year", () => {
    expect(shows("date", "04/2027", "04/2072")).toBe(false);
    expect(shows("date", "04/2027", "2027-04")).toBe(true);
    expect(shows("date", "April 2027", "04/2027")).toBe(true);
    expect(shows("date", "2027-05-12", "05/12/2027")).toBe(true);
    // A day the site added to a month and year.
    expect(shows("date", "05/2027", "05/01/2027")).toBe(true);
    expect(shows("date", "2027-05-12", "05/13/2027")).toBe(false);
  });

  it("reads phone numbers by their digits, with or without a country code", () => {
    expect(shows("tel", "+1 (555) 123-4567", "5551234567")).toBe(true);
    expect(shows("tel", "555-123-4567", "+1 555 123 4567")).toBe(true);
    expect(shows("tel", "5551234567", "5551239999")).toBe(false);
  });

  it("takes links, numbers and emails as the same when only their form differs", () => {
    expect(shows("url", "linkedin.com/in/ali", "https://www.linkedin.com/in/ali/")).toBe(true);
    expect(shows("url", "linkedin.com/in/ali", "linkedin.com/in/alex")).toBe(false);
    expect(shows("number", "100000", "100,000")).toBe(true);
    expect(shows("number", "3.8", "3.5")).toBe(false);
    expect(shows("email", "Ali@Example.com", "ali@example.com")).toBe(true);
  });

  it("counts the option the filler would pick as right, and another as wrong", () => {
    const degrees = ["Bachelor's Degree", "Master's Degree"];
    expect(bestOption(degrees, "Bachelor's")).toBe("Bachelor's Degree");
    expect(shows("select", "Bachelor's", "Bachelor's Degree", degrees)).toBe(true);
    expect(shows("select", "Bachelor's", "Master's Degree", degrees)).toBe(false);
    expect(shows("radio", "Yes", "No", ["Yes", "No"])).toBe(false);
    // No options read: anything that could be the pick passes.
    expect(shows("buttons", "Yes", "Yes, I am", [])).toBe(true);
  });

  it("reads a phone, a link or a date in a plain text box as what it is", () => {
    expect(shows("text", "+1 (555) 123-4567", "5551234567")).toBe(true);
    expect(shows("text", "5551234567", "5551230000")).toBe(false);
    expect(shows("text", "linkedin.com/in/ali", "https://www.linkedin.com/in/ali")).toBe(true);
    expect(shows("text", "https://github.com/ali", "github.com/ali/")).toBe(true);
    expect(shows("text", "05/2027", "05/01/2027")).toBe(true);
    expect(shows("text", "05/2027", "05/2072")).toBe(false);
  });

  it("lets a typed search show the longer suggestion it picked, but not another place", () => {
    expect(shows("combobox", "New York, NY", "New York, New York, United States", [], { pick: true, place: true })).toBe(true);
    expect(shows("combobox", "New York, NY", "Newark, New Jersey", [], { pick: true, place: true })).toBe(false);
    expect(shows("text", "Austin, TX", "Austin, Texas, United States", [], { pick: true, place: true })).toBe(true);
  });

  it("reads a place short form as the place it names, never a town with the same start", () => {
    // The three towns a bare "NYC" prefix settled on in production.
    for (const kind of ["text", "combobox"] as const) {
      expect(shows(kind, "NYC", "Nycklebyn, Vastra Gotaland, Sweden", [], { pick: true, place: true })).toBe(false);
      expect(shows(kind, "NYC", "Nychum, Queensland, Australia", [], { pick: true, place: true })).toBe(false);
      expect(shows(kind, "NYC", "Nychalakh, Sakha, Russia", [], { pick: true, place: true })).toBe(false);
      expect(shows(kind, "NYC", "New York, New York, United States", [], { pick: true, place: true })).toBe(true);
    }
    // The state or country after the city has to agree with the one given.
    expect(shows("text", "Austin, TX", "Austin, Minnesota, United States", [], { pick: true, place: true })).toBe(false);
    expect(shows("text", "San Francisco, CA", "San Francisco, California, United States", [], { pick: true, place: true })).toBe(true);
    expect(shows("text", "Toronto, Canada", "Toronto, Ontario, Canada", [], { pick: true, place: true })).toBe(true);
    // A province the tables don't know isn't a contradiction.
    expect(shows("text", "Toronto, ON", "Toronto, Ontario, Canada", [], { pick: true, place: true })).toBe(true);
    expect(shows("text", "Vancouver, BC", "Vancouver, British Columbia, Canada", [], { pick: true, place: true })).toBe(true);
    // A location saved without a comma still names a region.
    expect(shows("text", "Austin TX", "Austin, Texas, United States", [], { pick: true, place: true })).toBe(true);
    expect(shows("text", "New York NY", "New York, New York, United States", [], { pick: true, place: true })).toBe(true);
    // A pick that isn't a place keeps the looser rule, so schools still pass.
    expect(shows("combobox", "Stanford", "Stanford University", [], { pick: true })).toBe(true);
  });

  it("runs the same place table through read-back that the filler runs", () => {
    for (const { wanted, label, matches } of PLACE_MATCH_CASES) {
      expect(placeMatch(wanted, label), `${wanted} vs ${label}`).toBe(matches);
    }
  });

  it("wants every chosen box among those ticked", () => {
    expect(shows("checkboxes", ["Python", "Go"], ["Go", "Python", "Rust"])).toBe(true);
    expect(shows("checkboxes", ["Python", "Go"], ["Python"])).toBe(false);
  });
});

describe("misreads", () => {
  const control = (ref: string, kind: FormControl["kind"], value: FormControl["value"], options: string[] = []): FormControl => ({
    ref, kind, label: `Label ${ref}`, required: false, options, searchable: false, value,
  });

  it("lists only filled boxes that show something else, leaving files, consents and empty boxes alone", () => {
    const steps: FillStep[] = [
      { ref: "a", kind: "text", value: "Ali" },
      { ref: "b", kind: "date", value: "04/2027" },
      { ref: "c", kind: "text", value: "Arslan" },
      { ref: "d", kind: "file", value: "resume" },
      { ref: "e", kind: "checkbox", value: "yes" },
      { ref: "f", kind: "select", value: "Yes" },
    ];
    const controls = [
      control("a", "text", "Ali"),
      control("b", "date", "04/2072"),
      control("c", "text", null),
      control("d", "file", "Resume.pdf"),
      control("e", "checkbox", "checked"),
      control("f", "select", "No", ["Yes", "No"]),
    ];
    expect(misreads(steps, controls)).toEqual([
      { ref: "b", label: "Label b", wanted: "04/2027", shown: "04/2072" },
      { ref: "f", label: "Label f", wanted: "Yes", shown: "No" },
    ]);
  });
});
