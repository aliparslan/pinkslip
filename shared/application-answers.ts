import type { ApplicationAnswerValue } from "./application-form";
import type { WorkAuthorization } from "./search-profile";

/** One row of the user's answers bank, as the answers screen lists it. */
export interface SavedApplicationAnswer {
  /** A standard key such as "relocation", or "q:<question text>". */
  key: string;
  label: string;
  value: ApplicationAnswerValue;
  updated_at: string;
}

/**
 * Questions the user can answer up front, before any form asks. They live in
 * the answers bank like any other answer. The keys forms already share
 * (relocation, start date, graduation, pronouns) fill fields directly; every
 * one of them also reaches Jev as an applicant fact, so a question no rule
 * matches, such as days in the office, is still answered.
 *
 * Sponsorship isn't here: it's the work authorization in job preferences.
 * Citizenship, other citizenships, clearance and government ties settle the
 * legal questions forms word dozens of ways, so once they're stated Jev may
 * answer those (owner, 2026-12-06; worker/apply/jev-answers.ts).
 */
export const COMMON_QUESTIONS = [
  { key: "office_days", label: "Days in an office", fact: "Days a week the applicant will work from an office" },
  { key: "relocation", label: "Open to relocation", fact: "Willing to relocate for the job" },
  { key: "start_date", label: "Earliest start", fact: "Earliest start date" },
  { key: "graduation", label: "Graduation", fact: "Graduation date" },
  { key: "salary", label: "Salary expectation", fact: "Salary expectation" },
  { key: "pronouns", label: "Pronouns", fact: "Pronouns" },
  { key: "citizenship", label: "Citizenship", fact: "US citizenship" },
  { key: "other_citizenship", label: "Other citizenships", fact: "Citizenship, nationality or permanent residence outside the US" },
  { key: "security_clearance", label: "Security clearance", fact: "US security clearance" },
  { key: "government_official", label: "Government official", fact: "Government officials, in the last five years" },
] as const;

export const CITIZENSHIP_OPTIONS = { us_citizen: "US citizen", permanent_resident: "Permanent resident", visa: "On a visa", other: "Other" } as const;
export const CLEARANCE_OPTIONS = { none: "None", active: "Active", past: "Held before" } as const;
export const GOVERNMENT_OPTIONS = { none: "No", self: "Yes, me", relative: "Yes, a close relative" } as const;
/** Other citizenships: "none", or the countries as typed. */
export const NO_OTHER_CITIZENSHIP = "none";

export type CommonQuestionKey = (typeof COMMON_QUESTIONS)[number]["key"];

/** Office days: 0 is fully remote only, 1–4 hybrid up to that many, 5 fully onsite. */
export const OFFICE_DAYS_MAX = 5;
export const PRONOUN_OPTIONS = ["He/him", "She/her", "They/them"] as const;

const COMMON_KEYS = new Set<string>(COMMON_QUESTIONS.map((question) => question.key));
const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function isCommonQuestionKey(key: string): key is CommonQuestionKey {
  return COMMON_KEYS.has(key);
}

export function commonQuestion(key: CommonQuestionKey) {
  return COMMON_QUESTIONS.find((question) => question.key === key)!;
}

/** The value to store for a common question, or null when it doesn't fit. */
export function validCommonAnswer(key: CommonQuestionKey, value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  switch (key) {
    case "office_days":
      return /^[0-5]$/.test(text) ? text : null;
    case "relocation":
      return text === "yes" || text === "no" ? text : null;
    case "start_date":
      // A date from the picker, or what a form was told ("Immediately").
      return ISO_DATE.test(text) || text.length <= 60 ? text : null;
    case "graduation":
      return text.length <= 40 ? text : null;
    case "salary":
      return text.length <= 120 ? text : null;
    case "pronouns":
      return text.length <= 40 ? text : null;
    case "citizenship":
      return text in CITIZENSHIP_OPTIONS ? text : null;
    case "other_citizenship":
      return text.length <= 120 ? text : null;
    case "security_clearance":
      return text in CLEARANCE_OPTIONS ? text : null;
    case "government_official":
      return text in GOVERNMENT_OPTIONS ? text : null;
  }
}

/** "2027-06-01" → "June 1, 2027". Anything else stays as written. */
export function formatAnswerDate(value: string): string {
  if (!ISO_DATE.test(value)) return value;
  const [year, month, day] = value.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

/** How Jev reads a common answer. */
export function describeCommonAnswer(key: CommonQuestionKey, value: ApplicationAnswerValue): string {
  const text = Array.isArray(value) ? value.join(", ") : value;
  switch (key) {
    case "office_days": {
      const days = Number(text);
      if (days === 0) return "None; fully remote roles only";
      if (days >= OFFICE_DAYS_MAX) return "Any, including fully onsite (5 days a week)";
      return Number.isInteger(days) && days > 0 ? `Up to ${days} (hybrid); not more` : text;
    }
    case "relocation":
      return text === "yes" ? "Yes" : text === "no" ? "No" : text;
    case "start_date":
      return formatAnswerDate(text);
    case "citizenship":
      return {
        us_citizen: "US citizen",
        permanent_resident: "US lawful permanent resident (green card holder), not a US citizen",
        visa: "In the US on a visa; not a US citizen or permanent resident",
        other: "Not a US citizen or permanent resident",
      }[text] ?? text;
    case "other_citizenship":
      return text === NO_OTHER_CITIZENSHIP
        ? "None: no citizenship, nationality or permanent residence in any country but the US"
        : `Also a citizen, national or permanent resident of: ${text}`;
    case "security_clearance":
      return { none: "Has never held a US security clearance", active: "Holds an active US security clearance", past: "Held a US security clearance before; none active now" }[text] ?? text;
    case "government_official":
      return {
        none: "Not a government official in the last five years, and no close relative is one",
        self: "Is, or in the last five years was, a government official",
        relative: "Not a government official, but a close relative is one",
      }[text] ?? text;
    default:
      return text;
  }
}

/**
 * Saved answers that a newly chosen work authorization makes stale. A saved
 * answer outranks job preferences when a form is filled, so an old
 * sponsorship answer would otherwise keep winning.
 */
export function staleAuthorizationKeys(
  choice: WorkAuthorization,
  answers: Pick<SavedApplicationAnswer, "key" | "value">[],
): string[] {
  return answers
    .filter((answer) => answer.key === "sponsorship"
      || (answer.key === "work_authorization" && choice === "authorized" && answer.value !== "yes"))
    .map((answer) => answer.key);
}

/** The sponsorship answer forms get: a saved answer first, then job preferences. */
export function effectiveAuthorization(
  preference: WorkAuthorization,
  answers: Pick<SavedApplicationAnswer, "key" | "value">[],
): WorkAuthorization {
  const saved = answers.find((answer) => answer.key === "sponsorship")?.value;
  if (saved === "yes") return "sponsorship";
  if (saved === "no") return "authorized";
  return preference;
}

/** The Answers page's groups for answers given on forms, in page order. */
export const ANSWER_TOPICS = [
  "Work status", "Start and pay", "Office and location", "Experience", "Education", "Why this company", "About you", "Consents",
  "Written answers", "Other questions",
] as const;
export type AnswerTopic = (typeof ANSWER_TOPICS)[number];

/** A written answer this long reads as an essay, whatever the question. */
const WRITTEN_LENGTH = 120;
/** Checked in this order: "Are you authorized to work where you live?" is work status, not location. */
const TOPIC_RULES: Array<[AnswerTopic, RegExp]> = [
  ["Work status", /citizen|permanent resident|sponsor|authori[sz]|\bvisa\b|h-?1b|immigration|export control|nationality|clearance|government|public official|legally eligible|eligible to (work|begin)|work permit/i],
  ["Consents", /opt[- ]?in|talent community|newsletter|share my resume|receive (whatsapp |text |sms )?messages|marketing/i],
  ["Why this company", /^why\b|why (are you|do you want)|interested in (working|joining)|excites you|great fit|impression of/i],
  ["Experience", /start date (month|year)|end date (month|year)/i],
  ["Start and pay", /\bstart\b|notice period|available to|salary|compensation|\bpay\b/i],
  ["Office and location", /office|onsite|on-site|in-person|in person|hybrid|remote|relocat|located|location|reside|live in|based in|payroll|commut|work (out )?of|intend to work|working in|^country$|postal|zip|address/i],
  ["Experience", /experience|employ|worked (for|at|with|embedded)|company|\btitle\b|non-?compet|agreement|restriction|interview|applied (to|for)|years of|products?\b|on-call/i],
  ["Education", /school|university|college|degree|\bgpa\b|graduat|major|enrolled|student|\b(sat|act|gre) score|coursework|education|discipline/i],
  ["About you", /name|pronoun|e-?mail|phone|linkedin|github|website|portfolio|hear about|heard about|referr|military|veteran|service member|language|accommodation|discover|learn(ed)? about|know anyone/i],
];

/** Where an answer given on a form sits on the Answers page. Display only:
 * nothing is filled from it. */
export function answerTopic(answer: { label: string; value: ApplicationAnswerValue }): AnswerTopic {
  if (typeof answer.value === "string" && answer.value.length > WRITTEN_LENGTH) return "Written answers";
  return TOPIC_RULES.find(([, pattern]) => pattern.test(answer.label))?.[0] ?? "Other questions";
}

/** Answers given on forms, grouped by topic in page order, newest first in each. */
export function answersByTopic<T extends Pick<SavedApplicationAnswer, "label" | "value" | "updated_at">>(answers: readonly T[]): Array<{ topic: AnswerTopic; answers: T[] }> {
  const groups = new Map<AnswerTopic, T[]>();
  for (const answer of [...answers].sort((a, b) => b.updated_at.localeCompare(a.updated_at))) {
    const topic = answerTopic(answer);
    groups.set(topic, [...(groups.get(topic) ?? []), answer]);
  }
  return ANSWER_TOPICS.flatMap((topic) => (groups.has(topic) ? [{ topic, answers: groups.get(topic)! }] : []));
}
