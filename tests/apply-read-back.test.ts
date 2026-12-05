import { describe, expect, it } from "bun:test";
import { bestOption, misreads, showsWanted } from "@worker/apply/read-back";
import type { FillStep, FormControl } from "../shared/application-form";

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

  it("reads a phone country that shows only its dial code as the country that was picked", () => {
    const countries = ["Canada +1", "United States +1", "United Kingdom +44", "Åland Islands +358", "Bahamas +1242"];
    expect(shows("combobox", "United States +1", "+1", countries)).toBe(true);
    expect(shows("select", "United States +1", "+1", countries)).toBe(true);
    expect(shows("combobox", "United Kingdom +44", "+44", countries)).toBe(true);
    expect(shows("combobox", "Åland Islands +358", "+358", countries)).toBe(true);
    expect(shows("combobox", "Bahamas +1242", "+1242", countries)).toBe(true);
    // The name alone still resolves to that option, whose code is what's on screen.
    expect(shows("combobox", "United States", "+1", countries)).toBe(true);
    // Another country, another code, or a longer code that only begins with it.
    expect(shows("combobox", "United States +1", "Canada +1", countries)).toBe(false);
    expect(shows("combobox", "United States +1", "American Samoa +1", ["United States +1", "American Samoa +1"])).toBe(false);
    expect(shows("combobox", "United States +1", "+44", countries)).toBe(false);
    expect(shows("combobox", "United Kingdom +44", "+1", countries)).toBe(false);
    expect(shows("combobox", "United States +1", "+1242", countries)).toBe(false);
    expect(shows("combobox", "Bahamas +1242", "+1", countries)).toBe(false);
    expect(shows("combobox", "United States +44", "+1", countries)).toBe(false);
    // Not the dial code: the country name, a loose overlap, a plain text box, no options.
    expect(shows("combobox", "United States +1", "United States", countries)).toBe(false);
    expect(shows("combobox", "1", "+1", countries)).toBe(false);
    expect(shows("combobox", "United States +1", "+1", [])).toBe(false);
    expect(shows("text", "United States +1", "+1")).toBe(false);
    // A suffix that isn't a dial code is still a different answer.
    expect(shows("select", "Bachelor's Degree", "Degree", ["Bachelor's Degree", "Master's Degree"])).toBe(false);
    expect(shows("buttons", "Yes", "Yes, I am", ["Yes", "Yes, I am"])).toBe(false);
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
    expect(shows("combobox", "New York, NY", "New York, New York, United States", [], { pick: true })).toBe(true);
    expect(shows("combobox", "New York, NY", "Newark, New Jersey", [], { pick: true })).toBe(false);
    expect(shows("text", "Austin, TX", "Austin, Texas, United States", [], { pick: true })).toBe(true);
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

  it("does not flag a phone country control that shows the picked country's dial code", () => {
    const countries = ["Canada +1", "United States +1"];
    const steps: FillStep[] = [{ ref: "p5", kind: "combobox", value: "United States +1" }];
    expect(misreads(steps, [control("p5", "combobox", "+1", countries)])).toEqual([]);
    expect(misreads(steps, [control("p5", "combobox", "Canada +1", countries)])).toEqual([
      { ref: "p5", label: "Label p5", wanted: "United States +1", shown: "Canada +1" },
    ]);
  });
});
