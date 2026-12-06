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

const PLACE_ALIASES: Record<string, string> = {
  nyc: "New York", "new york city": "New York", sf: "San Francisco", "san fran": "San Francisco",
  la: "Los Angeles", dc: "Washington", philly: "Philadelphia", atx: "Austin",
};
const COUNTRY_ALIASES: Record<string, string> = {
  us: "united states", "u.s.": "united states", usa: "united states", "u.s.a.": "united states",
  america: "united states", "united states": "united states", "united states of america": "united states",
  uk: "united kingdom", "u.k.": "united kingdom", "great britain": "united kingdom", "united kingdom": "united kingdom",
  canada: "canada", mexico: "mexico", ireland: "ireland", australia: "australia", "new zealand": "new zealand",
  france: "france", germany: "germany", spain: "spain", italy: "italy", netherlands: "netherlands",
  sweden: "sweden", norway: "norway", denmark: "denmark", india: "india", china: "china", japan: "japan",
  "south korea": "south korea", brazil: "brazil", singapore: "singapore", switzerland: "switzerland",
};
const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas",
  KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts",
  MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico",
  NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
  OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
  TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington",
  WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};
const STATE_CODES = new Map(Object.entries(STATE_NAMES).map(([code, name]) => [name.toLowerCase(), code] as const));
/** A region the tables know: a US state or a country. Anything else (a
 * Canadian province, an Australian state) is neutral, not a contradiction. */
function recognisedRegion(part: string): { kind: "state" | "country"; name: string } | null {
  if (STATE_NAMES[part.toUpperCase()]) return { kind: "state", name: STATE_NAMES[part.toUpperCase()]!.toLowerCase() };
  if (STATE_CODES.has(part)) return { kind: "state", name: part };
  const country = COUNTRY_ALIASES[part];
  return country ? { kind: "country", name: country } : null;
}
const expandCity = (part: string) => norm(PLACE_ALIASES[norm(part)] ?? part);
/** "NYC, NY" → "New York, NY", and "Austin TX" → "Austin, TX". */
function placeParts(value: string): string[] {
  const trimmed = value.trim();
  if (trimmed.includes(",")) return trimmed.split(",").map((part) => norm(part)).filter(Boolean);
  const words = trimmed.split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] ?? "";
  const lastTwo = words.slice(-2).join(" ");
  if (words.length > 2 && COUNTRY_ALIASES[norm(lastTwo)]) {
    return [norm(words.slice(0, -2).join(" ")), norm(lastTwo)];
  }
  if (words.length > 1 && (recognisedRegion(norm(last)) || /^[A-Z]{2,3}$/.test(last))) {
    return [norm(words.slice(0, -1).join(" ")), norm(last)];
  }
  return [norm(trimmed)];
}

/**
 * Whether the suggestion a place search picked is the place it was given: the
 * city (or a short form of it) must be the same whole word, not merely the
 * start of the name, and the state or country after the city mustn't name a
 * different region. A province the tables don't know doesn't contradict the
 * answer. "NYC" is New York, never Nycklebyn. The same rule is inside
 * `fillForm` in apps/native/autofill/form-filler.ts; shared/place-match-cases.ts
 * runs the same table through both copies.
 */
export function placeMatch(wanted: string, label: string): boolean {
  const want = placeParts(wanted);
  const have = placeParts(label);
  if (want.length === 0 || have.length === 0) return false;
  if (expandCity(want[0]!) !== expandCity(have[0]!)) return false;
  const regions = have.slice(1)
    .map((part) => recognisedRegion(part))
    .filter((region): region is NonNullable<ReturnType<typeof recognisedRegion>> => Boolean(region));
  for (const part of want.slice(1)) {
    const region = recognisedRegion(part);
    // A region the tables don't know is neutral, and so is a label that names
    // no region at all: the city alone decides.
    if (!region || regions.length === 0) continue;
    if (region.kind === "state") {
      if (regions.some((entry) => entry.kind === "state" && entry.name === region.name)) continue;
      if (regions.some((entry) => entry.kind === "state")) return false;
      if (regions.some((entry) => entry.kind === "country" && entry.name !== "united states")) return false;
      continue;
    }
    if (regions.some((entry) => entry.kind === "country" && entry.name === region.name)) continue;
    if (regions.some((entry) => entry.kind === "country")) return false;
  }
  return true;
}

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

/** Greenhouse's phone country picker shows only "+1" once "United States +1"
 * is picked. */
function showsDialCodeOf(shown: string, option: string): boolean {
  const code = norm(shown);
  return /^\+\d{1,4}$/.test(code) && norm(option).endsWith(` ${code}`);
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

/** Whether a filled control shows what its step put there. */
export function showsWanted(step: FillStep, shown: string | string[], options: string[]): boolean {
  const wanted = list(step.value);
  const showing = list(shown);
  switch (step.kind) {
    case "file":
    case "checkbox":
      return true;
    case "select":
    case "radio":
    case "buttons": {
      const expected = options.length > 0 ? bestOption(options, wanted[0]!) : undefined;
      return expected ? norm(showing[0]!) === norm(expected) : couldBe(wanted[0]!, showing[0]!);
    }
    case "combobox":
    case "checkboxes":
      return wanted.every((value) => {
        const expected = options.length > 0 && !step.pick ? bestOption(options, value) : undefined;
        return showing.some((entry) => (expected
          ? norm(entry) === norm(expected) || showsDialCodeOf(entry, expected)
          : step.place && step.pick ? placeMatch(value, entry) : couldBe(value, entry)));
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
      // A search typed and picked shows the suggestion, which may say more. A
      // place pick has to name the same place, not just start the same way.
      if (step.pick) {
        return step.place
          ? placeMatch(wanted[0]!, showing.join(", "))
          : couldBe(wanted[0]!, showing.join(", "));
      }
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
