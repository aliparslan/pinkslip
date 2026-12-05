import type { FillStep, FormControl } from "../../shared/application-form";

/**
 * Whether the form shows what Pinkslip put in it. A box that's merely not
 * empty can still be wrong: a date box that turns 2027 into 2072, a list that
 * settled on another option, a site's resume autofill that kept its own
 * answer, a box that cut a long answer short. So every value is read back
 * before Submit.
 *
 * An empty box isn't judged here: a required one already stops the send, and
 * an optional one that stayed empty is the site's choice.
 */

export interface Misread {
  ref: string;
  label: string;
  /** What Pinkslip put in. */
  wanted: string;
  /** What the form shows. */
  shown: string;
}

const list = (value: string | string[]) => (Array.isArray(value) ? value : [value]);
const norm = (value: string) => value.replace(/\s+/g, " ").replace(/\s*[*✱]\s*$/, "").trim().toLowerCase();
/** Letters and digits only: spacing, punctuation and curly quotes a site rewrites don't count. */
const plain = (value: string) => norm(value).replace(/[^a-z0-9]/g, "");
const STOP_WORDS = new Set(["the", "and", "of", "at"]);
const words = (value: string) => new Set(norm(value).replace(/[^a-z0-9 ]/g, " ").split(" ").filter((word) => word.length > 2 && !STOP_WORDS.has(word)));

/**
 * The option the filler picks for a wanted answer: exact, then a prefix
 * either way, then one that contains it, then the most shared words. The
 * same rule as `bestMatch` in apps/native/autofill/form-filler.ts, which runs
 * in the page and can't be imported, so a pick it made counts as right here.
 */
export function bestOption(options: string[], wanted: string): string | undefined {
  const target = norm(wanted);
  const labelled = options.map((option) => [option, norm(option)] as const);
  const direct = labelled.find(([, label]) => label === target)
    ?? labelled.find(([, label]) => label.startsWith(target) || target.startsWith(label))
    ?? labelled.find(([, label]) => label.includes(target));
  if (direct) return direct[0];
  const wantedWords = words(target);
  let best: string | undefined;
  let bestScore = 0;
  for (const [option, label] of labelled) {
    const shared = [...words(label)].filter((word) => wantedWords.has(word)).length;
    const score = wantedWords.size > 0 ? shared / wantedWords.size : 0;
    if (score > bestScore) {
      best = option;
      bestScore = score;
    }
  }
  return bestScore >= 0.6 ? best : undefined;
}

/** A suggestion or option that could be the one picked for this answer. */
const couldBe = (wanted: string, shown: string) => bestOption([shown], wanted) !== undefined;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** A date's numbers, months as numbers and years as their last two digits,
 * so "April 2027", "04/2027" and "2027-04" read the same. */
function dateParts(value: string): number[] {
  return (norm(value).match(/[a-z]+|\d+/g) ?? []).flatMap((token) => {
    if (/^\d+$/.test(token)) {
      const number = Number(token);
      return [number >= 100 ? number % 100 : number];
    }
    const month = MONTHS.indexOf(token.slice(0, 3));
    return month >= 0 && token.length >= 3 ? [month + 1] : [];
  });
}

/** Every part of the wanted date is on the form; a day the site added to a
 * month and year is fine. */
function sameDate(wanted: string, shown: string): boolean {
  const want = dateParts(wanted);
  if (want.length === 0) return plain(wanted) === plain(shown);
  const have = dateParts(shown);
  return want.every((part) => {
    const at = have.indexOf(part);
    if (at < 0) return false;
    have.splice(at, 1);
    return true;
  });
}

/** The same number with a country code added or dropped. */
function samePhone(wanted: string, shown: string): boolean {
  const want = wanted.replace(/\D/g, "");
  const have = shown.replace(/\D/g, "");
  if (want === have) return true;
  const [short, long] = want.length < have.length ? [want, have] : [have, want];
  return short.length >= 7 && long.endsWith(short);
}

const bareUrl = (value: string) => norm(value).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");

function sameNumber(wanted: string, shown: string): boolean {
  const number = (value: string) => Number(value.replace(/[,$%\s]/g, ""));
  const want = number(wanted);
  return Number.isFinite(want) && want === number(shown) ? true : plain(wanted) === plain(shown);
}

/** Dial code at the end of a phone-country option ("United States +1" → "+1").
 * One to four digits: a calling code, or that code plus a short area group. */
function dialCode(value: string): string | undefined {
  const code = norm(value).replace(/[()]/g, "").match(/(\+\d{1,4}(?:[ \-]\d{1,4})*)\s*$/)?.[1];
  return code && code.replace(/\D/g, "").length <= 4 ? code : undefined;
}

/** Greenhouse lists a phone country as "United States +1" and, once picked,
 * shows only "+1". The shown text has to be that code alone, so another
 * country that ends with the same code is still a different answer. */
function showsDialCode(expected: string, shown: string): boolean {
  const code = dialCode(expected);
  return code !== undefined && norm(shown).replace(/[()]/g, "") === code;
}

/** Whether a filled control shows what its step put there. */
export function showsWanted(step: FillStep, shown: string | string[], options: string[]): boolean {
  const wanted = list(step.value);
  const showing = list(shown);
  // One chosen country can show its dial code. A multi-select can't: "+1"
  // is shared by several countries, so it would count as all of them.
  const dialCodeOk = step.kind !== "checkboxes" && wanted.length === 1;
  const matches = (expected: string, entry: string) =>
    norm(entry) === norm(expected) || (dialCodeOk && showsDialCode(expected, entry));
  switch (step.kind) {
    case "file":
    case "checkbox":
      return true;
    case "select":
    case "radio":
    case "buttons": {
      const expected = options.length > 0 ? bestOption(options, wanted[0]!) : undefined;
      return expected ? matches(expected, showing[0]!) : couldBe(wanted[0]!, showing[0]!);
    }
    case "combobox":
    case "checkboxes":
      return wanted.every((value) => {
        const expected = options.length > 0 && !step.pick ? bestOption(options, value) : undefined;
        return showing.some((entry) => (expected ? matches(expected, entry) : couldBe(value, entry)));
      });
    case "date":
      return sameDate(wanted.join(" "), showing.join(" "));
    case "tel":
      return samePhone(wanted.join(""), showing.join(""));
    case "number":
      return sameNumber(wanted.join(", "), showing.join(", "));
    case "email":
      return norm(wanted.join(", ")) === norm(showing.join(", "));
    case "url":
      return bareUrl(wanted.join(", ")) === bareUrl(showing.join(", "));
    default: {
      // A search typed and picked shows the suggestion, which may say more.
      if (step.pick) return couldBe(wanted[0]!, showing.join(", "));
      const want = wanted.join(", ");
      const have = showing.join(", ");
      // Plain text boxes that hold a phone number, a link or a date, which
      // sites reformat as they're typed.
      if (/^[\d\s()+.-]{7,}$/.test(want) && /\d{7,}/.test(want.replace(/\D/g, ""))) return samePhone(want, have);
      if (/^\S+\.\S+\/\S*$/.test(want.trim()) || /^https?:\/\//i.test(want.trim())) return bareUrl(want) === bareUrl(have);
      if (/^\d{1,4}[/-]\d{1,4}([/-]\d{1,4})?$/.test(want.trim())) return sameDate(want, have);
      return plain(want) === plain(have);
    }
  }
}

const isEmpty = (value: FormControl["value"]) =>
  value === null || (Array.isArray(value) ? value.length === 0 : value.trim() === "");

/** The filled controls that show something other than what Pinkslip put there. */
export function misreads(steps: FillStep[], controls: FormControl[]): Misread[] {
  const out: Misread[] = [];
  for (const step of steps) {
    if (step.kind === "file" || step.kind === "checkbox") continue;
    const control = controls.find((entry) => entry.ref === step.ref);
    if (!control || isEmpty(control.value)) continue;
    if (showsWanted(step, control.value!, control.options)) continue;
    out.push({
      ref: step.ref,
      label: control.label.slice(0, 300),
      wanted: list(step.value).join(", ").slice(0, 300),
      shown: list(control.value!).join(", ").slice(0, 300),
    });
  }
  return out;
}
