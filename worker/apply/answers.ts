import type { ResumeProfile } from "../../shared/resume-profile";
import type { WorkAuthorization } from "../../shared/search-profile";
import type {
  ApplicationAnswerSource,
  ApplicationAnswerValue,
  ApplicationField,
  ApplicationFieldSection,
  ApplicationFieldType,
  PreparedApplicationField,
} from "../../shared/application-form";
import { isAnswered } from "../../shared/application-form";

/** Keys filled from the resume. Everything else comes from saved answers. */
const ABOUT_KEYS = new Set([
  "first_name", "last_name", "full_name", "preferred_name", "email", "phone",
  "location", "city", "linkedin", "github", "website", "resume", "cover_letter",
  "school", "degree", "discipline", "graduation", "gpa",
  "current_company", "current_title",
]);

/** Asked the same way everywhere, so one saved answer serves every form. */
const YES_NO_KEYS = new Set(["work_authorization", "sponsorship", "relocation", "over_18", "non_compete"]);

const YES_NO_TOPICS = [/sponsor/i, /authori[sz]|eligible to work|right to work/i, /relocat/i];
/** Sponsorship matches only "Will/Do you require sponsorship…", which reads
 * the same even when it names work authorization as the reason. */
const TOPIC_GUARDED_KEYS = new Set(["work_authorization", "relocation"]);

const DECLINE = /decline|don.?t wish|do not wish|prefer not|not to (say|answer|disclose)|choose not|rather not|\bnot declared\b|\bundeclared\b/i;

const SYSTEM_KEYS: Record<string, string> = {
  first_name: "first_name",
  last_name: "last_name",
  email: "email",
  phone: "phone",
  resume: "resume",
  cover_letter: "cover_letter",
  location: "location",
  gender: "gender",
  race: "race",
  hispanic_ethnicity: "hispanic",
  veteran_status: "veteran",
  disability_status: "disability",
  _systemfield_name: "full_name",
  _systemfield_email: "email",
  _systemfield_phone: "phone",
  _systemfield_resume: "resume",
  _systemfield_location: "location",
  _systemfield_eeoc_gender: "gender",
  _systemfield_eeoc_race: "race",
  _systemfield_eeoc_veteran_status: "veteran",
  _systemfield_eeoc_disability_status: "disability",
};

const LABEL_KEYS: Array<[RegExp, string]> = [
  // "Name Pronunciation" is how to say it, not the name again.
  [/^(legal |full )?name\b(?!\s*(pronunciation|pronounce))/i, "full_name"],
  [/^(legal |preferred )?(full name|first (and|&) last name)\b/i, "full_name"],
  [/preferred (first )?name/i, "preferred_name"],
  [/full legal name|legal full name/i, "full_name"],
  [/^(legal )?first name/i, "first_name"],
  [/^(legal |preferred )?(last name|surname)|family name/i, "last_name"],
  [/^e-?mail/i, "email"],
  // Workday asks the number beside its own extension, device type and
  // country code boxes, each starting "Phone".
  [/^(mobile |cell )?phone(?!\s*(extension|ext\b|device|type|country|code))/i, "phone"],
  [/linkedin/i, "linkedin"],
  [/github/i, "github"],
  [/website|portfolio|personal (site|page)/i, "website"],
  [/^resume|^cv\b/i, "resume"],
  [/cover letter/i, "cover_letter"],
  // Only the plain wordings: "Do you require sponsorship?" and "Are you
  // authorized to work?". A question that mixes the two, or flips one ("you
  // must already be authorized; no sponsorship"), answers differently and
  // stays specific to its form.
  [/^(?!.*\b(without|not|no)\b)(will|do|would|are|is) you\b.{0,60}\b(require|need)\b.{0,80}sponsor/i, "sponsorship"],
  [/^(?!.*sponsor).*(authori[sz]ed to work|eligible to work|work authori[sz]ation|right to work)/i, "work_authorization"],
  [/\b(open|willing|able|plan(ning)?)\b.{0,20}relocat/i, "relocation"],
  [/(at least|over) 18|18 years|18\+|18 or older|\b(of|minimum|the) legal (working )?age\b|legal age (to|for) work/i, "over_18"],
  // Worded a dozen ways, and one saved answer serves them all.
  [/\b(postal|post|zip) ?code\b/i, "postal_code"],
  // "Home Address City" and "…State" are other facts, asked on their own.
  [/\baddress line 1\b|^(street|home|mailing|residential) address\b(?!\s*(city|state|country|line 2))/i, "address"],
  [/\bnotice period\b/i, "notice_period"],
  // Asked once and kept: no rule can know it (Expedia and eBay, 2026-12-07).
  [/non.?compet/i, "non_compete"],
  // "Start date month" and "…year" belong to a job on the resume.
  [/earliest.*start|start date(?!\s*(month|year|day)\b)|available to start|when can you start|how soon (can|are|could|would) you( be)?( able to)? start|start-date/i, "start_date"],
  // Only a box for words: the saved answer reads "160000 a year" (validCommonAnswer).
  [/^salary\b|\bsalary\b.{0,40}(expect|requirement|desire|range|target)|\b(desired|expected|target(ing)?)\b.{0,30}\b(salary|compensation|pay)\b/i, "salary"],
  [/how did you (first )?(hear|find|learn)|where did you (first )?(hear|find|learn)|hear about|learn(ed)? about (this|the|us)|brought you to/i, "how_heard"],
  [/pronoun/i, "pronouns"],
  [/current ?(or|\/) ?(most recent |previous |last )?(company|employer)|current (company|employer)|(most recent|last) (company|employer)/i, "current_company"],
  [/current ?(or|\/) ?(most recent |previous |last )?(job |role )?title|current (job |role )?title|(most recent|last) (job |role )?title/i, "current_title"],
  [/\bgpa\b|grade point/i, "gpa"],
  [/graduat/i, "graduation"],
  [/school|university|college|institution/i, "school"],
  [/^degree|degree (type|level)|highest (level of )?education/i, "degree"],
  [/major|discipline|field of study|area of study/i, "discipline"],
  // A box for the city alone gets "Dallas", not "Dallas, TX".
  [/^(current |home )?city\b(?!.*\b(state|country|province|region)\b)|\baddress city\b/i, "city"],
  [/where are you (currently )?(located|based)|current (location|city)|^location\b|^city\b.*\b(state|country)\b|city.*(live|reside)/i, "location"],
];

const VOLUNTARY_KEYS: Array<[RegExp, string]> = [
  [/lgbt|sexual orientation/i, "orientation"],
  [/transgender/i, "transgender"],
  [/hispanic|latin[oxa]/i, "hispanic"],
  [/\bgender\b|\byour sex\b|^sex\b/i, "gender"],
  [/\brace\b|racial|ethnic/i, "race"],
  [/veteran/i, "veteran"],
  [/disabilit/i, "disability"],
];

export function normalizeQuestion(label: string): string {
  return label
    .toLowerCase()
    .replace(/&[a-z]+;/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, 200);
}

const CHOICE_TYPES = new Set<ApplicationFieldType>(["select", "multiselect", "boolean"]);

/** The key for this exact question, used when its answer can't be shared. */
export function questionKey(field: Pick<ApplicationField, "id" | "label">): string {
  const question = normalizeQuestion(field.label.replace(/^\(optional\)\s*/i, ""));
  return question ? `q:${question}` : `field:${field.id}`;
}

/** Where to save an answer: the shared key, unless it's a yes/no key and the
 * user picked something other than yes or no, which only fits this form. */
export function storageKey(field: ApplicationField, stored: ApplicationAnswerValue): string {
  if (YES_NO_KEYS.has(field.key) && stored !== "yes" && stored !== "no") return questionKey(field);
  return field.key;
}

/** The resume fact a question asks for, judged by its wording alone, so a
 * long dropdown of schools or countries can be matched against the resume. */
export function resumeKeyForLabel(label: string): string | null {
  const cleaned = label.replace(/^\(optional\)\s*/i, "").replace(/\s*\(required\)\s*$/i, "").trim();
  if (/^country\b|country of residence|which country|country\/region|\bcountry\b.*\b(reside|live|located|based)\b/i.test(cleaned)) return "country";
  if (/^state\b|\b(state|province)\b.*\b(reside|live|located|based)\b|state of residence|\baddress state\b/i.test(cleaned)) return "state";
  const match = LABEL_KEYS.find(([pattern]) => pattern.test(cleaned))?.[1];
  if (!match || !ABOUT_KEYS.has(match) || looksAlike(cleaned, match)) return null;
  return match;
}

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

/** Places people write without a state: their city and its state. */
const CITY_STATES: Record<string, [string, string]> = {
  nyc: ["New York", "New York"], "new york city": ["New York", "New York"],
  manhattan: ["New York", "New York"], brooklyn: ["New York", "New York"],
  sf: ["San Francisco", "California"], "san francisco": ["San Francisco", "California"],
  "bay area": ["", "California"], "sf bay area": ["", "California"],
  "los angeles": ["Los Angeles", "California"], seattle: ["Seattle", "Washington"],
  boston: ["Boston", "Massachusetts"], chicago: ["Chicago", "Illinois"],
  austin: ["Austin", "Texas"], dallas: ["Dallas", "Texas"], houston: ["Houston", "Texas"],
  atlanta: ["Atlanta", "Georgia"], denver: ["Denver", "Colorado"],
};

/** "Austin, TX", "Austin, Texas" or "NYC" → the state's name. */
function stateName(location: string): string {
  const parts = location.split(",").map((piece) => piece.trim());
  for (const part of parts) {
    const upper = part.toUpperCase();
    if (STATE_NAMES[upper]) return STATE_NAMES[upper];
    const full = Object.values(STATE_NAMES).find((name) => name.toLowerCase() === part.toLowerCase());
    if (full) return full;
  }
  return CITY_STATES[parts[0].toLowerCase()]?.[1] ?? "";
}

/** "Dallas, TX" → "Dallas"; "NYC" → "New York"; a state or country alone → "". */
function cityName(location: string): string {
  const first = location.split(",")[0].trim();
  const known = CITY_STATES[first.toLowerCase()];
  if (known) return known[0];
  if (!first || /^remote\b/i.test(first) || STATE_NAMES[first.toUpperCase()]) return "";
  if (Object.values(STATE_NAMES).some((name) => name.toLowerCase() === first.toLowerCase())) return "";
  if (/^(united states|usa?|u\.s\.a?\.?|america)$/i.test(first)) return "";
  return first;
}

/** A Workday-style number beside its own country code box: "+1 571…" → "571…". */
export function nationalNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  // "+1" or "1 " leads; a bare eleven digits from 1 can be a Chinese mobile.
  if (digits.length === 11 && /^\+\s*1|^1[\s.(-]/.test(phone.trim())) return digits.slice(1);
  return phone.trim();
}

const US_STATE = /\b(A[LKZR]|C[AOT]|DE|DC|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY])\b|united states|\busa?\b/i;

/** A place in the US: a state's code or name, or the country. */
export function inUnitedStates(place: string): boolean {
  return Boolean(stateName(place)) || US_STATE.test(place);
}

/** A question worded like a known one that asks something else
 * (2026-12-07 answer test). */
function looksAlike(label: string, key: string): boolean {
  // A university email address is not the university (IMC).
  if (key !== "email" && /\be-?mail\b/i.test(label)) return true;
  if (key === "graduation" && /high school|secondary school/i.test(label)) return true;
  // "Leave it blank if your legal name is your preferred name" (Zoox).
  return /\b(do not|don'?t) need to (respond|answer)|leave (it |this )?blank if/i.test(label);
}

export function answerKey(
  fieldId: string,
  label: string,
  type: ApplicationFieldType,
  voluntary = false,
): string {
  const system = SYSTEM_KEYS[fieldId];
  if (system) return system;
  const cleaned = label.replace(/^\(optional\)\s*/i, "").replace(/\s*\(required\)\s*$/i, "").trim();
  const question = normalizeQuestion(cleaned);
  const custom = question ? `q:${question}` : `field:${fieldId}`;
  // "Other website" is a second link, not the same one again.
  if (/^other\b/i.test(cleaned)) return custom;

  // A long question is read by its opening: CrowdStrike's 500-word conflict
  // of interest question mentions a start date late on and was answered as
  // one (2026-12-07).
  const opening = cleaned.slice(0, 200);
  const match = (voluntary ? VOLUNTARY_KEYS : LABEL_KEYS).find(([pattern]) => pattern.test(opening))?.[1];
  if (!match || looksAlike(cleaned, match)) return custom;
  // A yes/no key only fits a choice, and a resume key only fits free text:
  // "If you'd need to relocate, where?" is not the relocation question.
  if (YES_NO_KEYS.has(match) && !CHOICE_TYPES.has(type)) return custom;
  if (match === "salary" && ((type !== "text" && type !== "textarea") || /€|£|\b(eur|gbp|cad|inr|aud)\b|amount only|numbers? only|digits|hourly|per hour|\/ ?h(ou)?r\b/i.test(cleaned))) return custom;
  // A question that touches two of these can mean either, so a saved yes/no
  // could answer it backwards. The user answers it on its own.
  if (TOPIC_GUARDED_KEYS.has(match) && YES_NO_TOPICS.filter((topic) => topic.test(cleaned)).length > 1) return custom;
  if (ABOUT_KEYS.has(match) && CHOICE_TYPES.has(type)) return custom;
  return match;
}

export function sectionFor(key: string, voluntary: boolean): ApplicationFieldSection {
  if (voluntary) return "voluntary";
  return ABOUT_KEYS.has(key) ? "about" : "questions";
}

function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { first: parts[0] ?? "", last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

function displayDegree(value: string | undefined): string {
  if (!value) return "";
  const names: Record<string, string> = {
    high_school: "High school",
    associate: "Associate's",
    bachelor: "Bachelor's",
    master: "Master's",
    doctorate: "Doctorate",
    professional: "Professional",
    certificate: "Certificate",
  };
  return names[value] ?? "";
}

/** What the resume says for a standard key, or "" when it doesn't say. */
export function resumeAnswer(profile: ResumeProfile, key: string): string {
  const { first, last } = splitName(profile.contact.name);
  const school = profile.education[0];
  const credential = school?.credentials[0];
  const job = profile.experience.find((entry) => entry.company.trim());
  switch (key) {
    case "first_name":
    case "preferred_name": return first;
    case "last_name": return last;
    case "full_name": return profile.contact.name.trim();
    case "email": return profile.contact.email.trim();
    case "phone": return profile.contact.phone.trim();
    case "location": return profile.contact.location.trim();
    case "city": return cityName(profile.contact.location);
    case "linkedin": return profile.contact.linkedin.trim();
    case "github": return profile.contact.github.trim();
    case "website": return (profile.contact.website || profile.contact.github).trim();
    case "resume": return profile.contact.name.trim() ? "Your resume" : "";
    case "school": return school?.institution.trim() ?? "";
    case "degree": return displayDegree(credential?.degreeType);
    case "discipline": return credential?.fieldsOfStudy[0]?.trim() ?? "";
    case "graduation": return school?.endDate.trim() ?? "";
    case "gpa": return school?.gpa?.trim() ?? "";
    case "current_company": return job?.company.trim() ?? "";
    case "current_title": return job?.title.trim() ?? "";
    case "country": return US_STATE.test(profile.contact.location) ? "United States" : "";
    case "state": return stateName(profile.contact.location);
    default: return "";
  }
}

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

const SYNONYMS: Record<string, string[]> = {
  male: ["man"],
  man: ["male"],
  female: ["woman"],
  woman: ["female"],
};

/** Maps a stored answer onto one of the field's options: yes/no and
 * "decline" by meaning, everything else by label. */
function matchOption(field: ApplicationField, stored: string): string | null {
  const options = field.options.map((option) => option.label);
  // Relocation asked with its own words: "Nationally / Internationally / No"
  // (Expedia), "Open to relocation / Remote only / Flexible" (eBay).
  if (field.key === "relocation" && (stored === "yes" || stored === "no")) {
    const wanted = stored === "yes" ? /^(yes\b|open to relocat|willing|nationally\b)/i : /^(no\b|not open|interested in remote only|remote only)/i;
    return options.find((label) => wanted.test(label)) ?? null;
  }
  if (stored === "yes") return options.find((label) => /^yes\b/i.test(label)) ?? null;
  // A plain "no" kept from a yes/no question still answers "I am not a
  // Veteran" on a list without a No (Blue Origin, 2026-12-08).
  if (stored === "no") {
    const plain = options.find((label) => /^no\b/i.test(label));
    if (plain || field.section !== "voluntary") return plain ?? null;
  }
  // "I am not a protected veteran" answers "Are you a veteran?" and "I am
  // not a veteran"; "No, I do not have a disability" answers its own kind.
  if (field.section === "voluntary" && /^(no\b|i am not\b|i do not have\b)/i.test(stored.trim()) && !DECLINE.test(stored)) {
    const negatives = options.filter((label) => /^(no\b|i am not\b|i do not have\b)/i.test(label.trim()) && !DECLINE.test(label));
    const exactish = negatives.filter((label) => sameText(label, stored));
    if (exactish.length === 1) return exactish[0]!;
    if (negatives.length === 1) return negatives[0]!;
  }
  if (stored === "decline") return options.find((label) => DECLINE.test(label)) ?? null;
  const exact = options.find((label) => sameText(label, stored));
  if (exact) return exact;
  // Where they heard, as a menu names it: "Job Board › LinkedIn" or
  // "LinkedIn - Job Posting". The first that names the site, a posting first.
  if (field.key === "how_heard") {
    const site = options.filter((label) => {
      const leaf = label.split(" › ").at(-1)!;
      return sameText(leaf, stored) || leaf.toLowerCase().startsWith(`${stored.trim().toLowerCase()} - `);
    });
    const posting = site.find((label) => /job|posting|board/i.test(label));
    if (posting ?? site[0]) return (posting ?? site[0])!;
  }
  const alternates = SYNONYMS[stored.trim().toLowerCase()] ?? [];
  const synonym = options.find((label) => alternates.some((alternate) => sameText(label, alternate)));
  if (synonym) return synonym;
  // The same answer worded shorter or longer: "He/him/his" and "He/Him".
  // Only when exactly one option fits.
  const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const target = words(stored);
  const near = options.filter((label) => {
    const option = words(label);
    return option !== "" && target !== "" && (option.startsWith(`${target} `) || target.startsWith(`${option} `));
  });
  return near.length === 1 ? near[0] : null;
}

/** Today as a US person reads it: Pacific time is never ahead of their own,
 * so a signature is never dated tomorrow. */
export function todayParts(now: Date): { month: string; day: string; year: string } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return { month: part("month"), day: part("day"), year: part("year") };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** An earliest start as a day, for a form that asks for a date: the Answers
 * page saves "Immediately", "In two weeks", "In a month" or "After
 * graduation", or a date picked on the website. "After graduation" is the
 * first of the month after it. Null when it can't be worked out. */
export function startDay(stored: string, now: Date, graduation: string): string | null {
  if (ISO_DAY.test(stored)) return stored;
  const today = todayParts(now);
  const base = new Date(Date.UTC(Number(today.year), Number(today.month) - 1, Number(today.day)));
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  switch (stored) {
    case "Immediately": return iso(base);
    case "In two weeks": return iso(new Date(base.getTime() + 14 * 86_400_000));
    case "In a month": {
      // Jan 31 plus a month is the last of February, not March 3.
      const next = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 1));
      const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(base.getUTCDate(), last));
      return iso(next);
    }
    case "After graduation": {
      const numeric = graduation.match(/^(\d{4})-(\d{2})/);
      const month = numeric ? Number(numeric[1]) * 12 + Number(numeric[2]) - 1 : monthSpan(graduation)?.[1];
      if (month === undefined) return null;
      const after = new Date(Date.UTC(Math.floor(month / 12), (month % 12) + 1, 1));
      // Already graduated: as soon as they can.
      return iso(after > base ? after : base);
    }
    default: return null;
  }
}

/** A text box that spells out a date format, as "Start date (MM/DD/YYYY)". */
const US_DATE_BOX = /mm\s*\/\s*dd\s*\/\s*(yy)?yy/i;

/** The saved earliest start, shaped for this box: a day for a date box or
 * one that spells out MM/DD/YYYY, the words for anything else. */
function startForField(field: ApplicationField, stored: ApplicationAnswerValue, now: Date, graduation: string): ApplicationAnswerValue {
  if (typeof stored !== "string") return stored;
  const dateBox = field.type === "date";
  const usBox = field.type === "text" && US_DATE_BOX.test(field.label);
  if (!dateBox && !usBox) return stored;
  const day = startDay(stored, now, graduation);
  if (!day) return stored;
  if (dateBox) return day;
  const [year, month, date] = day.split("-");
  return `${month}/${date}/${year}`;
}

function fitToField(field: ApplicationField, stored: ApplicationAnswerValue): ApplicationAnswerValue | null {
  if (field.type === "select" || field.type === "boolean") {
    const value = Array.isArray(stored) ? stored[0] : stored;
    return value === undefined ? null : matchOption(field, value);
  }
  if (field.type === "multiselect") {
    const values = (Array.isArray(stored) ? stored : [stored])
      .map((value) => matchOption(field, value))
      .filter((value): value is string => value !== null);
    return values.length > 0 ? [...new Set(values)] : null;
  }
  if (field.type === "date") {
    const value = Array.isArray(stored) ? stored[0] : stored;
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  }
  return Array.isArray(stored) ? stored.join(", ") : stored;
}

/** Turns what the user picked into what gets saved, so it carries over to
 * forms that word the options differently. */
export function storedAnswer(field: ApplicationField, value: ApplicationAnswerValue): ApplicationAnswerValue {
  const canonical = (label: string) => {
    if (YES_NO_KEYS.has(field.key) || field.type === "boolean") {
      if (/^yes\b/i.test(label)) return "yes";
      if (/^no\b/i.test(label)) return "no";
    }
    if (field.section === "voluntary" && DECLINE.test(label)) return "decline";
    return label.trim();
  };
  return Array.isArray(value) ? value.map(canonical) : canonical(value);
}

/** What job preferences already say about work authorization. "Not sure"
 * says nothing, and needing sponsorship doesn't settle current authorization. */
export function impliedAnswers(workAuthorization: WorkAuthorization | null): Map<string, ApplicationAnswerValue> {
  if (workAuthorization === "authorized") return new Map([["work_authorization", "yes"], ["sponsorship", "no"]]);
  if (workAuthorization === "sponsorship") return new Map([["sponsorship", "yes"]]);
  return new Map();
}

/** Choices for "How did you hear about us?", best first. Pinkslip lists jobs
 * from many employers, so "job board" is the honest answer. */
const HOW_HEARD_PREFERENCES = [
  /job board|job site|job search/i,
  /online|internet/i,
  /career(s)? (page|site)|company website|website/i,
  /other/i,
];
/** Options that would claim a connection the user may not have. */
const HOW_HEARD_EXCLUDED = /internal|employee|referr|friend|colleague|recruiter|event|fair|universit|school|grow\b/i;

/** Asks the applicant to acknowledge a document or give a routine consent. */
const ACKNOWLEDGEMENT = /acknowledg|privacy|arbitration|terms (of|and)|polic(y|ies)|\bconsent\b|\bi (agree|understand|certify|attest)\b|agree to|read and understood|accurate and complete|double.?check/i;
/** Wording strong enough to count even when phrased as a question. */
const EXPLICIT_ACKNOWLEDGEMENT = /acknowledg|\bconsent\b|privacy|arbitration/i;
const FACTUAL_QUESTION = /^(are|do|did|have|has|is|was|were|will|would|can|could)\b/i;
/** Statements about the applicant's legal status or history are never a formality. */
const NEVER_ASSUMED = /citizen|permanent resident|asylee|refugee|export|itar|convict|indict|criminal|sanction|ineligible|non.?compete|non.?solicit|post.?employment|restrict|relationship|employed by|worked (for|at)/i;
const AFFIRMATIVE = /^(yes\b|i (acknowledge|agree|understand|confirm|consent|accept|certify|attest|have (read|reviewed))|acknowledge|agree|accept|confirm|understood)/i;

export function isAcknowledgement(label: string): boolean {
  if (!ACKNOWLEDGEMENT.test(label) || NEVER_ASSUMED.test(label)) return false;
  return !FACTUAL_QUESTION.test(label) || EXPLICIT_ACKNOWLEDGEMENT.test(label);
}

/** Consent to more than the application: other roles, a talent community,
 * texts, marketing, keeping the resume. Never given unless the form
 * requires it to apply (Spotify's was ticked in phase 0). */
const OPTIONAL_CONSENT = /future (job |career |employment )?(opportunit|role|position|opening|vacanc|recruit)|other (job |open )?(roles|positions|opportunit|openings|vacancies)|talent (community|network|pool|pipeline)|newsletter|marketing|promotion|\b(text|sms) (messages?|alerts?|updates?)\b|\bsms\b|keep me (informed|updated|posted)|stay in touch|contact(ed)? me (about|regarding|for)|send me|subscribe|(retain|keep|store) (my|your) (data|information|details|application|resume|cv) (for|to)|retention of (my|your)/i;
const DECLINE_CONSENT = /^(no\b|i do not|i don'?t|do not|don'?t|decline|opt.?out|not (now|interested)|no thanks)/i;

export function isOptionalConsent(label: string): boolean {
  return OPTIONAL_CONSENT.test(label);
}

/** An answer Pinkslip can pick without asking: the only option, a
 * confirmation, how the user found the job, or declining a voluntary survey
 * or an optional consent. */
export function defaultAnswer(field: ApplicationField): ApplicationAnswerValue | null {
  const choice = field.type === "select" || field.type === "multiselect" || field.type === "boolean";
  if (field.section === "voluntary") return fitToField(field, "decline");
  if (choice && isOptionalConsent(field.label)) {
    const decline = field.options.find((candidate) => DECLINE_CONSENT.test(candidate.label));
    if (decline) return field.type === "multiselect" ? null : decline.label;
    if (!field.required) return null;
  }
  if (choice && field.options.length === 1) {
    return field.type === "multiselect" ? [field.options[0].label] : field.options[0].label;
  }
  // The resume's number is the one people carry.
  if (choice && /\bphone (device |number )?type\b/i.test(field.label)) {
    const mobile = field.options.find((candidate) => /\b(mobile|cell)/i.test(candidate.label));
    if (mobile) return mobile.label;
  }
  if (field.key === "how_heard") {
    if (!choice) return "Job board";
    // Workday's menu with levels reads "Job Board › LinkedIn": the leaf is
    // the answer, so a named site under "Job Board" claims that site.
    const leaf = (label: string) => label.split(" › ").at(-1)!;
    const group = (label: string) => (label.includes(" › ") ? label.split(" › ")[0]! : "");
    // The company's own site as its menu names it ("Adobe Source ›
    // Adobe.com"): where the application is made.
    const ownSite = (label: string) => group(label) !== ""
      && /^[a-z0-9-]+\.(com|io|ai|co|org|net)$/i.test(leaf(label))
      && !/job|board|social|media|event|organi[sz]ation|universit|school|agenc|referr|partner/i.test(group(label));
    for (const [index, preference] of HOW_HEARD_PREFERENCES.entries()) {
      const option = field.options.find((candidate) =>
        (preference.test(leaf(candidate.label)) || (index === 2 && ownSite(candidate.label)))
        && !HOW_HEARD_EXCLUDED.test(candidate.label));
      if (option) return field.type === "multiselect" ? [option.label] : option.label;
    }
    return null;
  }
  if (choice && isAcknowledgement(field.label)) {
    const option = field.options.find((candidate) => AFFIRMATIVE.test(candidate.label));
    if (option) return field.type === "multiselect" ? [option.label] : option.label;
  }
  return null;
}

const PLACE_KEYS = new Set(["city", "state", "country"]);

export function prepareFields(
  fields: ApplicationField[],
  profile: ResumeProfile,
  saved: Map<string, ApplicationAnswerValue>,
  implied: Map<string, ApplicationAnswerValue> = new Map(),
  /** An unattended send declines a self-identification question with no
   * saved answer, so it doesn't stop on one. With the person watching it's
   * left for them, answered once and kept (owner, 2026-12-07). */
  { declineVoluntary = true, now = new Date() }: { declineVoluntary?: boolean; now?: Date } = {},
): PreparedApplicationField[] {
  return fields.map((field) => {
    const fill = (value: ApplicationAnswerValue | null, source: ApplicationAnswerSource) =>
      isAnswered(value) ? { ...field, answer: value, source } : null;

    // Where the person lives comes from one place, the resume's location,
    // ahead of an answer typed on an older form: a saved "NYC" filled
    // Workday's City beside a Texas address (owner, 2026-12-07).
    const placeKey = PLACE_KEYS.has(field.key) ? field.key : resumeKeyForLabel(field.label);
    if (placeKey && PLACE_KEYS.has(placeKey)) {
      const fromPlace = fill(fitToField(field, knownAnswer(profile, saved, placeKey)), "resume");
      if (fromPlace) return fromPlace;
    }

    const own = field.key === questionKey(field) ? undefined : saved.get(questionKey(field));
    const answer = own ?? saved.get(field.key);
    const stored = answer !== undefined && field.key === "start_date"
      ? startForField(field, answer, now, knownAnswer(profile, saved, "graduation"))
      : answer;
    const fromSaved = stored !== undefined ? fill(fitToField(field, stored), "saved") : null;
    if (fromSaved) return fromSaved;
    // A saved answer that fits none of the options is still theirs: never
    // swapped for "decline" (Spotify's ethnicity list, 2026-12-07).
    if (field.section === "voluntary" && (stored !== undefined || !declineVoluntary)) return { ...field, answer: null, source: null };

    const impliedValue = implied.get(field.key);
    const fromProfile = impliedValue !== undefined ? fill(fitToField(field, impliedValue), "profile") : null;
    if (fromProfile) return fromProfile;

    const fromResume = ABOUT_KEYS.has(field.key)
      ? fill(fitToField(field, resumeAnswer(profile, field.key)), "resume")
      : null;
    if (fromResume) return fromResume;

    return fill(defaultAnswer(field), "default") ?? { ...field, answer: null, source: null };
  });
}

/** A resume fact, or else the applicant's own answer to it on an earlier
 * form: a GPA the resume leaves off, a city typed once. Country and state
 * come from wherever the location does (owner, 2026-11-04: a tester gave his
 * country four ways because his resume has no city). */
export function knownAnswer(profile: ResumeProfile, saved: Map<string, ApplicationAnswerValue>, key: string): string {
  const fromResume = resumeAnswer(profile, key);
  if (fromResume) return fromResume;
  const own = (name: string) => {
    const value = saved.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  if (key === "country" || key === "state" || key === "city") {
    const location = profile.contact.location.trim() || own("location");
    if (key === "state") return stateName(location);
    if (key === "city") return cityName(location);
    return US_STATE.test(location) ? "United States" : "";
  }
  return ABOUT_KEYS.has(key) ? own(key) : "";
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** The months a season covers, for graduation: spring ends in May or June,
 * fall in December. */
const SEASONS: Record<string, [number, number]> = { winter: [0, 1], spring: [2, 5], summer: [6, 7], fall: [8, 11], autumn: [8, 11] };

/** "May 2025", "Spring 2027" or "2026" as a span of months, inclusive. */
export function monthSpan(text: string): [number, number] | null {
  const year = Number(text.match(/\b(19|20)\d{2}\b/)?.[0]);
  if (!year) return null;
  const word = text.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(19|20)\d{2}\b|\b(winter|spring|summer|fall|autumn)\s+(19|20)\d{2}\b/);
  if (word?.[1]) {
    const month = year * 12 + MONTHS.indexOf(word[1]);
    return [month, month];
  }
  if (word?.[3]) {
    const [from, to] = SEASONS[word[3]]!;
    return [year * 12 + from, year * 12 + to];
  }
  return [year * 12, year * 12 + 11];
}

/** What a date choice covers: "Earlier than Fall 2026", "Fall 2027 or
 * later", "Dec 2025 – May 2026", or one term. */
function dateRange(option: string): [number, number] | null {
  const parts = option.split(/\s+(?:-|–|—|to|through)\s+/i);
  if (parts.length === 2) {
    const from = monthSpan(parts[0]!);
    const to = monthSpan(parts[1]!);
    return from && to ? [from[0], to[1]] : null;
  }
  const span = monthSpan(option);
  if (!span) return null;
  if (/\b(earlier than|before|prior to)\b/i.test(option)) return [-Infinity, span[0] - 1];
  if (/\bor (later|after)\b|\b(after)\b|\band (later|beyond)\b|\+/i.test(option)) {
    return /\bafter\b/i.test(option) && !/\bor after\b/i.test(option) ? [span[1] + 1, Infinity] : [span[0], Infinity];
  }
  return span;
}

/** What a GPA choice covers on a 4.0 scale: "3.1 - 3.3", "3.6 or above",
 * "2.4 or below". Percentages and other scales don't count. */
function gpaRange(option: string): [number, number] | null {
  if (/%|out of (5|10|100)|\/ ?(5|10|100)\b/i.test(option)) return null;
  const text = option.replace(/\(?\s*(out of|on a|\/)\s*4(\.0+)?(\s*scale)?\s*\)?/gi, " ");
  const numbers = [...text.matchAll(/\b[0-4](?:\.\d{1,2})?\b/g)].map((match) => Number(match[0]));
  const [low, high] = numbers;
  if (low === undefined) return null;
  if (high !== undefined && /\d\s*(?:-|–|—|to)\s*\d/.test(text)) return [low, high];
  if (/or (above|higher|more|greater)|\babove\b|\bover\b|\+|>/i.test(text)) return [low, Infinity];
  if (/or (below|lower|less)|\bbelow\b|\bunder\b|<|less than/i.test(text)) return [-Infinity, low];
  return null;
}

/** The one choice whose range holds a known date or GPA ("May 2025" is
 * "Earlier than Fall 2026"; 3.7 is "3.6 or above"), or null when none or
 * several do. */
export function rangeOption(options: string[], key: string, fact: string): string | null {
  if (key === "graduation") {
    const span = monthSpan(fact.replace(/^expected\s+/i, ""));
    if (!span) return null;
    const fits = options.filter((option) => {
      const range = dateRange(option);
      return range !== null && range[0] <= span[0] && span[1] <= range[1];
    });
    return fits.length === 1 ? fits[0]! : null;
  }
  if (key === "gpa") {
    const value = Number(fact.match(/\b[0-4](?:\.\d{1,3})?\b/)?.[0]);
    if (!Number.isFinite(value) || /\/ ?(5|10|100)\b|%/.test(fact)) return null;
    const fits = options.filter((option) => {
      const range = gpaRange(option);
      return range !== null && range[0] <= value && value <= range[1];
    });
    return fits.length === 1 ? fits[0]! : null;
  }
  return null;
}

const COUNTRY_NAMES: Record<string, string[]> = {
  "united states": ["united states", "united states of america", "usa", "us", "u s", "u s a", "america"],
};

/**
 * The choice for where the applicant lives, from the most specific match
 * down: the city ("Chicago Metro"), the state ("US - Texas"), then the
 * country ("United States +1", "USA", "US - Other").
 */
export function placeOption(options: string[], location: string, country: string): string | null {
  const words = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  // "Dallas, TX" names a city; "Illinois" alone doesn't.
  const city = location.includes(",") || CITY_STATES[location.trim().toLowerCase()] ? cityName(location) : "";
  const state = stateName(location);
  const names = COUNTRY_NAMES[country.toLowerCase()] ?? (country ? [country.toLowerCase()] : []);
  const inCountry = (option: string) => names.some((name) => words(option).includes(` ${name} `));
  const only = (found: string[]) => (found.length === 1 ? found[0]! : null);

  if (state) {
    const stateOptions = options.filter((option) => words(option).includes(` ${state.toLowerCase()} `));
    const withCity = city ? stateOptions.filter((option) => words(option).includes(` ${city.toLowerCase()} `)) : [];
    const picked = only(withCity) ?? (stateOptions.length > 1 && city
      // "Chicago Metro" and "Chicago Non-Metro": a city named is the metro.
      ? only(stateOptions.filter((option) => !/\bnon.?metro\b/i.test(option) && words(option).includes(` ${city.toLowerCase()} `)))
      : only(stateOptions));
    if (picked) return picked;
    if (stateOptions.length > 0) return null;
  }
  if (!names.length) return null;
  const exact = options.filter((option) => names.includes(words(option).trim()) || names.some((name) => words(option).startsWith(` ${name} `) && !/ - /.test(option)));
  if (exact.length === 1) return exact[0]!;
  // A list of regions with one catch-all for the country: "US - Other".
  return only(options.filter((option) => inCountry(option) && /\bother\b/i.test(option)));
}

/** Specific statuses an option may claim; being authorized doesn't say which. */
const SPECIFIC_STATUS = /citizen|permanent resident|green card|\bvisa\b|\bh-?1b\b|\bopt\b|\bstem\b|\bf-?1\b|\btn\b|\bead\b|asylee|refugee/i;
const UNSURE = /unknown|not sure|unsure|prefer not|don.?t know/i;
/** Authorized, but only for one employer or with conditions: more than a plain yes says. */
const LIMITED = /\b(present|current) employer only\b|\bonly for\b|\bwith (restrictions|conditions)\b|\brestricted\b/i;
const NEEDS_SPONSOR = /\b(require|requires|need|needs|needing|requiring)\b.{0,50}\b(sponsor\w*|renewal)\b/i;
const NEGATED = /\b(do not|don.?t|does not|doesn.?t|will not|won.?t|never|no longer|without|not)\b/i;
const AUTHORIZED = /\b(am|are|is)\b.{0,20}\b(legally )?(authori[sz]ed|eligible|permitted|allowed)\b.{0,10}\bto work\b/i;

/**
 * For someone authorized to work in the US who needs no sponsorship, the
 * sentence choice that says so, when a work-authorization question words its
 * choices as statements (Intercom's "I am authorised to work in the country
 * which this role is located (citizen, permanent resident etc)"). Only for a
 * US role, only one plain statement of authorization, never one that claims
 * a particular status.
 */
export function workStatusOption(label: string, options: string[], authorizedWithoutSponsorship: boolean, usRole: boolean): string | null {
  if (!authorizedWithoutSponsorship || !usRole) return null;
  if (!YES_NO_TOPICS.slice(0, 2).some((topic) => topic.test(label))) return null;
  // Plain Yes and No go by the saved yes/no answers instead.
  if (options.length < 2 || options.every((option) => /^(yes|no)\.?$/i.test(option.trim()))) return null;
  const fits = options.filter((option) => {
    // "(citizen, permanent resident etc)" gives examples; it claims nothing.
    const plain = option.replace(/\([^)]*\)/g, " ").trim();
    if (UNSURE.test(plain) || SPECIFIC_STATUS.test(plain) || LIMITED.test(plain)) return false;
    const sponsorship = NEEDS_SPONSOR.test(plain);
    if (sponsorship && !NEGATED.test(plain)) return false;
    const authorized = AUTHORIZED.test(plain) && !/\bnot\b.{0,20}\b(authori[sz]ed|eligible|permitted|allowed)\b/i.test(plain);
    // "I am authorized to work…" or "I won't need sponsorship".
    return authorized || sponsorship;
  });
  return fits.length === 1 ? fits[0]! : null;
}

const CITIZENSHIP_QUESTION = /^(what is your |please (select|indicate) your )?(u\.?s\.? )?citizenship( status)?\??$/i;
const CITIZENSHIP_STATUS: Record<string, RegExp> = {
  us_citizen: /^(u\.?s\.?a?|united states) citizen\b|^citizen\b/i,
  permanent_resident: /permanent resident|green card/i,
};

/** "Citizenship Status" asked as a list, answered from the citizenship the
 * person saved: their status's one option ("U.S. Citizen or National",
 * Blue Origin, 2026-12-08), never one that says "not". */
export function citizenshipOption(label: string, options: string[], saved: ApplicationAnswerValue | undefined): string | null {
  const status = typeof saved === "string" ? CITIZENSHIP_STATUS[saved] : undefined;
  if (!status || !CITIZENSHIP_QUESTION.test(label.trim())) return null;
  const fits = options.filter((option) => status.test(option.trim()) && !/\bnot\b|\bnon-/i.test(option));
  return fits.length === 1 ? fits[0]! : null;
}
