import { linkedinUrl, workdayEntriesWanted, workdayEntryAnswer, workdaySkills } from "./workday-entries";
import { getUserProfile } from "../account";
import { aiBudgetStatus } from "../ai-budget";
import type { Env } from "../types";
import type { ResumeProfile } from "../../shared/resume-profile";
import type { WorkAuthorization } from "../../shared/search-profile";
import type {
  ApplicationAnswerValue,
  ApplicationField,
  ApplicationFieldType,
  ApplyPlan,
  FillStep,
  FormControl,
  FormControlKind,
} from "../../shared/application-form";
import { isAnswered } from "../../shared/application-form";
import {
  answerKey,
  citizenshipOption,
  impliedAnswers,
  inUnitedStates,
  isAcknowledgement,
  isOptionalConsent,
  knownAnswer,
  todayParts,
  nationalNumber,
  monthSpan,
  placeOption,
  prepareFields,
  questionKey,
  rangeOption,
  resumeKeyForLabel,
  sectionFor,
  storageKey,
  storedAnswer,
  workStatusOption,
} from "./answers";
import { acceptedJevAnswer, answerWithJev, jevBarForRequired, type JevQuestion } from "./jev-answers";
import { commonAnswerFacts } from "./answer-bank";
import { COMMON_QUESTIONS } from "../../shared/application-answers";
import type { JevRunner } from "../jev";
import { preferredWorkAuthorization, savedAnswers } from "./prepare";
import { writeAnswers, type WriterClient, type WrittenValue } from "./writer";
import { asksAboutAiUse } from "./drafter";
import { draftPage } from "./written";

const BARE_AGREEMENT = /^(i )?(agree|accept|consent|understand|confirm|acknowledge)\.?$|^yes\.?$/i;
// "Your sex" or a bare "Sex" is the gender question (Asana's "Please identify
// your sex."); a criminal-record question that mentions it isn't.
const VOLUNTARY = /gender|\byour sex\b|^sex\b|\brace\b|racial|ethnic|hispanic|latin[oxa]|veteran|disabilit|lgbt|sexual orientation|transgender/i;
const CHOICE_KINDS = new Set<FormControlKind>(["select", "combobox", "radio", "buttons", "checkboxes"]);
/** Longer option lists (every university, every country) aren't worth asking Jev. */
const MAX_JEV_OPTIONS = 40;

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The option a resume fact most plausibly means: "UT Austin" style
 * abbreviations aside, schools and degrees differ mostly by prefixes. */
export function fuzzyOption(options: string[], fact: string): string | null {
  const target = norm(fact).replace(/^the /, "");
  if (!target) return null;
  const labelled = options.map((option) => [option, norm(option).replace(/^the /, "")] as const);
  const found = labelled.find(([, label]) => label === target)
    ?? labelled.find(([, label]) => label.startsWith(target) || target.startsWith(label))
    ?? labelled.find(([, label]) => label.includes(target) || (label.length > 3 && target.includes(label)));
  return found?.[0] ?? null;
}

/** The option a known fact means: a date or GPA by its range, a place by
 * city, state or country, anything else by name. */
export function factOption(options: string[], key: string, fact: string, place: { location: string; country: string }): string | null {
  if (key === "graduation" || key === "gpa") {
    const ranged = rangeOption(options, key, fact);
    if (ranged) return ranged;
  }
  const named = fuzzyOption(options, fact);
  if (named) return named;
  if (key === "location" || key === "country" || key === "state") return placeOption(options, place.location, place.country);
  return null;
}

const WORKED_THERE = /\b(worked|employed|interned)\s+(at|for|by|with)\b|\bemployed,? or (otherwise )?engaged,? (by|with)\b|\b(employee|intern|contractor)\s+(of|at|for|with)\b|\b(current|former|previous)\s+(or\s+(current|former)\s+)?(employee|intern|contractor)\b|\bworked here\b/i;
const NOT_ABOUT_APPLICANT = /relative|family|friend|spouse|partner|related|know (any|some)one|refer|applied|interview|products?|technolog|platform|^\s*if\b|specify|explain|elaborate/i;
const NEGATIVE = /^\s*no\b|\b(not|never|haven'?t)\b/i;
const EVASIVE = /prefer not|not to (say|answer|disclose)|decline|not listed/i;

/** "Have you worked at Affirm before?" The resume lists every employer, so
 * when the company isn't on it the answer is no. When it is, the kind of
 * employment is Jev's to pick. */
export function formerEmployerAnswer(control: FormControl, profile: ResumeProfile, company: string): string | null {
  const name = norm(company);
  const label = control.label.trim();
  if (!name || control.kind === "checkbox" || control.kind === "file") return null;
  if (!WORKED_THERE.test(label) || NOT_ABOUT_APPLICANT.test(label)) return null;
  if (!/^(have|are|were|did|do)\b/i.test(label) && !/\b(current|former|previous)\b/i.test(label)) return null;
  if (!` ${norm(label)} `.includes(` ${name} `) && !/\b(for|with|at|by) (us|our company|this company)\b|\bhere\b/i.test(label)) return null;
  // Without a resume there's no employer list to trust.
  if (profile.experience.length === 0 && profile.education.length === 0) return null;
  const employers = profile.experience.map((entry) => norm(entry.company)).filter(Boolean);
  if (employers.some((employer) => employer === name || employer.startsWith(`${name} `) || name.startsWith(`${employer} `))) return null;
  if (control.options.length === 0) return CHOICE_KINDS.has(control.kind) ? null : "No";
  return control.options.find((option) => NEGATIVE.test(option) && !EVASIVE.test(option)) ?? null;
}

const LIVES_IN = /^(are|do) you (currently |presently )?(located|based|living|live|reside|residing|resident)\b[^?]*?\bin\b/i;
const NOT_WHERE_YOU_LIVE = /relocat|willing|open to|able to|\bplan|intend|commut|travel|within|miles|near|hybrid|on.?site|office|time ?zone/i;
const NAMES_US = /\b(u\.?s\.?a?|united states|america)\b/i;

/** "Are you located in the US or Canada?" The profile says where the person
 * lives, so when it's in the US and the question names the US, it's Yes
 * (owner, 2026-11-04: GitLab asked it of someone in Dallas). Moving,
 * commuting and other places stay with Jev or the person. */
export function residenceAnswer(control: FormControl, place: { location: string; country: string }): string | null {
  const label = control.label.trim();
  if (control.kind === "checkbox" || control.kind === "file") return null;
  const asked = LIVES_IN.exec(label);
  if (!asked || NOT_WHERE_YOU_LIVE.test(label)) return null;
  const livesInUs = inUnitedStates(place.location) || NAMES_US.test(place.country);
  if (!livesInUs || !NAMES_US.test(label.slice(asked[0].length))) return null;
  if (control.options.length === 0) return CHOICE_KINDS.has(control.kind) ? null : "Yes";
  return control.options.find((option) => /^\s*yes\b/i.test(option)) ?? null;
}

const STUDYING = /^(are|do)\b.*\b(currently|presently)\b.{0,40}\b(pursuing|enrolled|attending|studying|in (full[- ]?time )?(education|school|college|university))\b|^are you (a )?(current|currently a) (\w+ )?student\b/i;
const NOT_YES_NO = /\b(which|what|where|when)\b|\bgraduat/i;
const ONGOING = /present|current|ongoing/i;

/** A resume's end date against this month: null when it doesn't say. */
function stillRunning(endDate: string, thisMonth: number): boolean | null {
  if (ONGOING.test(endDate)) return true;
  const span = monthSpan(endDate);
  return span ? span[1] >= thisMonth : null;
}

/** The degree a question names, as the resume's degree types. */
function degreeAsked(label: string): RegExp | null {
  if (/undergrad|bachelor/i.test(label)) return /bachelor|associate/;
  if (/master|\bmba\b/i.test(label)) return /master|mba/;
  if (/\bph\.?d\b|doctora/i.test(label)) return /phd|doctor/;
  return null;
}

/** "Are you currently pursuing your undergraduate degree?" The resume's dates
 * say. Null when they don't, and for full-time study beside a current job,
 * which could be either. */
export function currentlyStudyingAnswer(control: FormControl, profile: ResumeProfile, now: Date): string | null {
  const label = control.label.trim();
  if (control.kind === "checkbox" || control.kind === "file" || !STUDYING.test(label) || NOT_YES_NO.test(label)) return null;
  if (profile.education.length === 0) return null;
  const degree = degreeAsked(label);
  if (degree && profile.education.some((entry) => entry.credentials.length === 0 || entry.credentials.some((credential) => !credential.degreeType))) return null;
  const thisMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const states = profile.education
    .filter((entry) => !degree || entry.credentials.some((credential) => degree.test(credential.degreeType ?? "")))
    .map((entry) => stillRunning(entry.endDate, thisMonth));
  const studying = states.includes(true) ? true : states.includes(null) ? null : false;
  if (studying === null) return null;
  if (studying && /full[- ]?time/i.test(label) && profile.experience.some((entry) => stillRunning(entry.endDate, thisMonth) === true)) return null;
  if (control.options.length === 0) return CHOICE_KINDS.has(control.kind) ? null : studying ? "Yes" : "No";
  return control.options.find((option) => (studying ? /^\s*yes\b/i : /^\s*no\b/i).test(option)) ?? null;
}

/** How a page control maps onto the answer rules written for ATS forms. */
export function fieldForControl(control: FormControl): ApplicationField {
  const choice = CHOICE_KINDS.has(control.kind) && control.options.length > 0;
  const yesNo = control.options.length === 2 && control.options.every((option) => /^(yes|no)\b/i.test(option));
  const type: ApplicationFieldType = control.kind === "checkboxes"
    ? "multiselect"
    : choice
      ? (control.kind === "buttons" && yesNo ? "boolean" : "select")
      : control.kind === "tel"
        ? "phone"
        : control.kind === "combobox"
          ? (/location|city|address/i.test(control.label) ? "location" : "text")
          : control.kind === "checkbox"
            ? "boolean"
            : control.kind === "radio" || control.kind === "buttons" || control.kind === "select"
              ? "select"
              : control.kind;
  // Workday's disability form asks "Please check one of the boxes below:"
  // and names the topic only in its options (Expedia, eBay, 2026-12-07).
  const disabilityByOptions = !VOLUNTARY.test(control.label) && control.options.some((option) => /\bhave a disability\b/i.test(option));
  const voluntary = VOLUNTARY.test(control.label) || disabilityByOptions;
  const key = answerKey(control.ref, disabilityByOptions ? "Disability status" : control.label, type, voluntary);
  return {
    id: control.ref,
    label: control.label,
    type,
    required: control.required,
    options: control.options.map((label) => ({ label, value: label })),
    section: sectionFor(key, voluntary),
    key,
  };
}

function describeWorkAuthorization(value: WorkAuthorization | null): string {
  if (value === "authorized") return "Authorized to work in the US; does not need visa sponsorship now or later.";
  if (value === "sponsorship") return "Needs visa sponsorship to work in the US.";
  return "Not stated.";
}

const DATE_PART = /^(month|day|year)$/i;
const SIGNATURE_DATE = /^(today'?s date|date|current date|signature date|date signed|date of signature)$/i;

/** A box for the date a form is signed: Workday's disability form asks for
 * it as bare Month, Day and Year boxes. Today's date, or null. */
export function signatureDate(control: FormControl, signing: boolean, now: Date): string | null {
  if (control.kind !== "text" && control.kind !== "number" && control.kind !== "date") return null;
  const label = control.label.replace(/\s*\*\s*$/, "").trim();
  const today = todayParts(now);
  if (signing && DATE_PART.test(label)) return today[label.toLowerCase() as "month" | "day" | "year"];
  if (!SIGNATURE_DATE.test(label)) return null;
  return control.kind === "date" ? `${today.year}-${today.month}-${today.day}` : `${today.month}/${today.day}/${today.year}`;
}

/** Everything Jev may rely on, written as plain facts. */
export function applicantFacts(input: {
  profile: ResumeProfile;
  name: string;
  workAuthorization: WorkAuthorization | null;
  answered: Array<{ label: string; value: ApplicationAnswerValue }>;
  /** Up-front answers from the answers screen, always included in full. */
  preferences?: Array<{ label: string; value: string }>;
  job: { title: string; company: string; location: string } | null;
}): string {
  const { profile } = input;
  const education = profile.education.map((entry) => {
    const credential = entry.credentials[0];
    const degree = [credential?.degreeType?.replace(/_/g, " "), credential?.fieldsOfStudy.join(" and ")].filter(Boolean).join(" in ");
    return `${degree || "Studies"} at ${entry.institution} (${[entry.startDate, entry.endDate].filter(Boolean).join(" to ")})`
      + (entry.gpa ? `, GPA ${entry.gpa}` : "");
  });
  const work = profile.experience
    .filter((entry) => entry.company.trim())
    .map((entry) => `${entry.title} at ${entry.company} (${[entry.startDate, entry.endDate || "present"].filter(Boolean).join(" to ")})`);
  const lines = [
    "Applicant facts:",
    `Name: ${profile.contact.name || input.name || "Not stated"}`,
    `Lives in: ${profile.contact.location || "Not stated"}`,
    `Education: ${education.join("; ") || "Not stated"}`,
    `Every employer the applicant has worked for: ${work.join("; ") || "none listed"}`,
    `Work authorization: ${describeWorkAuthorization(input.workAuthorization)}`,
  ];
  if (input.preferences && input.preferences.length > 0) {
    lines.push("Answers the applicant set for every application:");
    for (const { label, value } of input.preferences) lines.push(`- ${label}: ${value.slice(0, 200)}`);
  }
  if (input.answered.length > 0) {
    lines.push("Answers the applicant gave on earlier applications:");
    for (const { label, value } of input.answered.slice(0, 40)) {
      lines.push(`- ${label.slice(0, 200)}: ${Array.isArray(value) ? value.join(", ") : value}`);
    }
  }
  if (input.job) lines.push(`Applying to: ${input.job.title} at ${input.job.company}${input.job.location ? ` (${input.job.location})` : ""}.`);
  return lines.join("\n");
}

/** The most recent answers learned from forms. Up-front answers are left out
 * here because `commonAnswerFacts` always lists them. */
async function answeredLabels(db: D1Database, userId: string) {
  const common = COMMON_QUESTIONS.map(() => "?").join(", ");
  const rows = await db.prepare(
    `SELECT label, value_json FROM application_answers
     WHERE user_id = ? AND answer_key NOT IN (${common})
     ORDER BY updated_at DESC LIMIT 40`
  ).bind(userId, ...COMMON_QUESTIONS.map((question) => question.key)).all<{ label: string; value_json: string }>();
  return (rows.results ?? []).flatMap((row) => {
    try {
      return [{ label: row.label, value: JSON.parse(row.value_json) as ApplicationAnswerValue }];
    } catch {
      return [];
    }
  });
}

/** Adds to the month's AI spend without touching the shadow classifier's call quota. */
async function recordAiSpend(db: D1Database, now: Date, costUsd: number) {
  if (!(costUsd > 0)) return;
  await db.prepare(
    `INSERT INTO classification_daily_budget (day, calls, reported_cost_usd) VALUES (?, 0, ?)
     ON CONFLICT(day) DO UPDATE SET reported_cost_usd = reported_cost_usd + excluded.reported_cost_usd`
  ).bind(now.toISOString().slice(0, 10), costUsd).run();
}

function isEmpty(value: FormControl["value"]): boolean {
  return value === null || (Array.isArray(value) ? value.length === 0 : value.trim() === "");
}

/**
 * Works out how to fill a page: rules and saved answers first, then resume
 * facts matched against long dropdowns, then Jev for the multiple-choice
 * questions left. Anything without a confident answer goes to `needs`.
 * Controls that already hold a value are left alone.
 *
 * Jev only guesses at optional questions unless `guessRequired`: a send
 * presses Submit with nobody watching, so a required question Jev could only
 * infer stays empty and waits for the person with the rest of what's left,
 * all at once (owner, 2026-10-29). Assisted apply guesses, since the person
 * looks the form over before they submit it.
 */
/** What Pinkslip never fills in or remembers, whatever the form calls it. An
 * older app can still send a password box as an ordinary question. */
const SECRET_QUESTION = new RegExp([
  String.raw`\bpass\s?(word|code|phrase)\b`,
  String.raw`\bssn\b|social (security|insurance)`,
  String.raw`\b(routing|bank account|credit card|card) number\b|\bcvv\b`,
  // A number is a secret; "Do you have a valid passport?" is a question.
  String.raw`passport (number|no\b|#)|\b(driver['’]?s?|driving) licen[cs]e (number|no\b|#)`,
  String.raw`\bdate of birth\b|\bbirth ?(date|day)\b|\bdob\b`,
  String.raw`\bnational (id|identification|identity|insurance)\b|\btax(payer)? (id|identification)\b|\bitin\b`,
  String.raw`\b(security|secret) (question|answer)\b|mother['’]?s maiden name`,
  // India's "PIN code" is a postcode.
  String.raw`\bpin\b(?!\s*code)`,
].join("|"), "i");
export const isSecretQuestion = (label: string) => SECRET_QUESTION.test(label);

/** The writer also fills contact boxes, so it gets them, and today's date. */
export function writerFacts(facts: string, profile: ResumeProfile, now: Date): string {
  const { contact } = profile;
  const today = todayParts(now);
  return [
    facts,
    `Email: ${contact.email || "Not stated"}`,
    `Phone: ${contact.phone || "Not stated"}`,
    `LinkedIn: ${contact.linkedin || "none"}`,
    `GitHub: ${contact.github || "none"}`,
    `Website: ${contact.website || "none"}`,
    `Today's date: ${today.year}-${today.month}-${today.day}`,
  ].join("\n");
}

/** A choice written as text, as the option it means. */
function optionFor(options: string[], value: string): string | null {
  return options.find((option) => option === value)
    ?? options.find((option) => option.toLowerCase() === value.toLowerCase())
    ?? fuzzyOption(options, value);
}

/** The writer's answer as a fill step, or null when it gave none that fits. */
export function writtenStep(control: FormControl, value: WrittenValue, phoneCodeBox: boolean): FillStep | null {
  if (value === null) return null;
  if (control.kind === "checkbox") return value === "checked" ? { ref: control.ref, kind: "checkbox", value: "checked" } : null;
  const list = Array.isArray(value) ? value : [value];
  if (control.kind === "checkboxes") {
    const picked = list.map((item) => optionFor(control.options, item));
    return picked.length > 0 && picked.every(Boolean) ? { ref: control.ref, kind: control.kind, value: picked as string[] } : null;
  }
  const text = list[0]!;
  const field = fieldForControl(control);
  const place = field.type === "location";
  const searched = control.searchable || control.options.length === 0 || control.options.length > 300;
  if (CHOICE_KINDS.has(control.kind) && !searched) {
    const option = optionFor(control.options, text);
    return option ? { ref: control.ref, kind: control.kind, value: option } : null;
  }
  const pick = control.kind === "combobox" || place;
  return {
    ref: control.ref,
    kind: control.kind,
    value: field.key === "phone" && phoneCodeBox ? nationalNumber(text) : text,
    ...(pick ? { pick: true } : {}),
    ...(place ? { place: true } : {}),
  };
}

export async function planApplication(
  env: Env,
  userId: string,
  input: {
    jobId: string | null;
    controls: FormControl[];
    guessRequired?: boolean;
    /** Claude answers every question but files and Workday's entry rows
     * (an admin's Kit switch); the rules take what it leaves blank, and the
     * whole page if the call fails. */
    writer?: WriterClient;
    /** Stands in for Claude drafting written answers, in tests. */
    drafter?: WriterClient;
  },
  ai: JevRunner | undefined = env.AI as unknown as JevRunner | undefined,
  now = new Date(),
): Promise<ApplyPlan & { cost_usd: number }> {
  input = { ...input, controls: input.controls.filter((control) => !isSecretQuestion(control.label)) };
  const [profile, saved, workAuthorization, user, job, answered] = await Promise.all([
    getUserProfile(env.DB, userId),
    savedAnswers(env.DB, userId),
    preferredWorkAuthorization(env.DB, userId),
    env.DB.prepare("SELECT name FROM users WHERE id = ?").bind(userId).first<{ name: string }>(),
    input.jobId
      ? env.DB.prepare(
        `SELECT j.title, c.name AS company, j.location FROM jobs j JOIN companies c ON c.id = j.company_id WHERE j.id = ?`
      ).bind(input.jobId).first<{ title: string; company: string; location: string }>()
      : Promise.resolve(null),
    answeredLabels(env.DB, userId),
  ]);

  const pending = input.controls.filter((control) => isEmpty(control.value));
  const implied = impliedAnswers(workAuthorization);
  const statusAnswer = (key: string) => implied.get(key) ?? saved.get(key);
  const authorizedWithoutSponsorship = statusAnswer("work_authorization") === "yes" && statusAnswer("sponsorship") === "no";
  const place = { location: knownAnswer(profile.data, saved, "location"), country: knownAnswer(profile.data, saved, "country") };
  const prepared = new Map(prepareFields(
    pending.filter((control) => control.kind !== "checkbox").map(fieldForControl),
    profile.data,
    saved,
    implied,
    { declineVoluntary: !input.guessRequired, now },
  ).map((field) => [field.id, field]));

  // Workday asks the country code in a box of its own, so the number goes
  // in without "+1" (owner, 2026-12-07: the phone number failed).
  // A self-identification form signed with a name and today's date.
  const signing = input.controls.some((control) => /\bdisabilit|self.?identif|\bsignature\b/i.test(`${control.label} ${control.options.join(" ")}`));
  const phoneCodeBox = input.controls.some((control) => /\b(country )?phone code\b|\bphone country\b|^country code\b/i.test(control.label));
  const steps: FillStep[] = [];
  const needs: ApplyPlan["needs"] = [];
  const inferred: ApplyPlan["inferred"] = [];
  const jevQuestions: Record<string, JevQuestion> = {};
  const jevBars = new Map<string, number>();
  const jevOnRequired = env.AUTO_APPLY_JEV_REQUIRED?.trim().toLowerCase() === "on";
  /** Facts the person stated: their answers, and a work authorization they chose. */
  const stated = (fact: string) => fact === "work_authorization"
    ? workAuthorization === "authorized" || workAuthorization === "sponsorship"
    : saved.has(fact);
  const byRef = new Map(pending.map((control) => [control.ref, control]));
  const facts = () => applicantFacts({
    profile: profile.data,
    name: user?.name ?? "",
    workAuthorization,
    answered,
    preferences: commonAnswerFacts(saved),
    job: job ?? null,
  });

  // Files, Workday's job and degree rows, its Skills and a signing date stay with the rules.
  const ruled = (control: FormControl) => control.kind === "file"
    || workdayEntryAnswer(control, profile.data) !== undefined
    || workdaySkills(control, profile.data) !== undefined
    || signatureDate(control, signing, now) !== null;
  // Written answers the person turned on: drafted before anything else
  // guesses, from what saved answers and rules left empty.
  const drafts = await draftPage(env, {
    userId,
    jobId: input.jobId,
    job: job ?? null,
    profile: profile.data,
    controls: input.controls,
    open: pending.filter((control) => !isAnswered(prepared.get(control.ref)?.answer ?? null)),
    answered,
    watching: Boolean(input.guessRequired),
    now,
    client: input.drafter,
  });
  let costUsd = drafts.costUsd;
  if (drafts.costUsd > 0) await recordAiSpend(env.DB, now, drafts.costUsd).catch(() => undefined);
  const drafted = (control: FormControl) => drafts.fill.has(control.ref) || drafts.propose.has(control.ref);
  let written: Map<string, WrittenValue> | null = null;
  const toWrite = pending.filter((control) => !ruled(control) && !drafted(control));
  if (input.writer && toWrite.length > 0 && !(await aiBudgetStatus(env, now)).exhausted) {
    try {
      const result = await writeAnswers(input.writer, writerFacts(facts(), profile.data, now), toWrite);
      written = result.answers;
      costUsd += result.costUsd;
      await recordAiSpend(env.DB, now, result.costUsd).catch(() => undefined);
    } catch (error) {
      console.error("Writer application answers failed", { error: error instanceof Error ? error.message : String(error) });
    }
  }
  const need = (control: FormControl) => {
    if (control.required) {
      needs.push({ ref: control.ref, label: control.label, kind: control.kind, options: control.options, required: true });
    }
  };
  const asValue = (control: FormControl, value: ApplicationAnswerValue): ApplicationAnswerValue =>
    control.kind === "checkboxes" && !Array.isArray(value) ? [value] : value;

  for (const control of pending) {
    const skills = workdaySkills(control, profile.data);
    if (skills !== undefined) {
      if (skills.length > 0) steps.push({ ref: control.ref, kind: control.kind, value: skills, skills: true });
      else need(control);
      continue;
    }
    const fromEntry = workdayEntryAnswer(control, profile.data);
    if (fromEntry !== undefined) {
      if (fromEntry) steps.push({ ref: control.ref, kind: control.kind, value: control.kind === "checkbox" ? "checked" : asValue(control, fromEntry) });
      else if (fromEntry === "" && control.kind !== "checkbox") need(control);
      continue;
    }
    const draft = drafts.fill.get(control.ref);
    if (draft) {
      steps.push({ ref: control.ref, kind: control.kind, value: draft });
      // Shown like a guess, so the person reads it before they submit.
      inferred.push({ ref: control.ref, label: control.label, answer: draft, confidence: 1 });
      continue;
    }
    const proposed = drafts.propose.get(control.ref);
    if (proposed) {
      if (control.required) needs.push({ ref: control.ref, label: control.label, kind: control.kind, options: control.options, required: true, draft: proposed });
      continue;
    }
    // "Did you use AI?" with written answers on: yes once a draft went in,
    // otherwise the person's to answer. Never a saved "No" from another form.
    if (drafts.on && control.kind !== "checkbox" && asksAboutAiUse(control.label)) {
      const yes = drafts.aiUsed && (CHOICE_KINDS.has(control.kind) && control.options.length > 0
        ? control.options.find((option) => /^yes\b/i.test(option.trim()))
        : "Yes");
      if (yes) steps.push({ ref: control.ref, kind: control.kind, value: asValue(control, yes) });
      else need(control);
      continue;
    }
    // What the writer leaves blank goes on to the rules.
    const step = written && !ruled(control) ? writtenStep(control, written.get(control.ref) ?? null, phoneCodeBox) : null;
    if (step) {
      steps.push(step);
      // Watched, so a correction is learned.
      if (typeof step.value === "string" && step.kind !== "checkbox") inferred.push({ ref: control.ref, label: control.label, answer: step.value, confidence: 1 });
      continue;
    }
    if (control.kind === "checkbox") {
      // A statement the person answered for a send that stopped on it.
      const field = fieldForControl(control);
      const remembered = saved.get(questionKey(field)) ?? saved.get(field.key);
      if (remembered === "yes") {
        steps.push({ ref: control.ref, kind: "checkbox", value: "checked" });
        continue;
      }
      if (remembered === "no") {
        need(control);
        continue;
      }
      // A box labelled only "I agree" hides what it agrees to (Column's asks
      // to contact you for two years), so it's ticked only when required.
      if (!control.required && (isOptionalConsent(control.label) || BARE_AGREEMENT.test(control.label.trim()))) continue;
      // A required "I agree" with the person watching: they read the page
      // before they submit it (owner, 2026-12-07).
      if (isAcknowledgement(control.label) || (input.guessRequired && BARE_AGREEMENT.test(control.label.trim()))) {
        steps.push({ ref: control.ref, kind: "checkbox", value: "checked" });
      } else if (control.required && !input.guessRequired) {
        need(control);
      } else if (control.required) {
        // "I certify I am a U.S. citizen": tick it only if it's true.
        jevQuestions[control.ref] = {
          label: `Is this statement true for the applicant? "${control.label}"`,
          options: ["Yes", "No"],
        };
      }
      continue;
    }
    if (control.kind === "file") {
      if (/resume|\bcv\b/i.test(control.label)) steps.push({ ref: control.ref, kind: "file", value: "resume" });
      else need(control);
      continue;
    }

    const dated = signatureDate(control, signing, now);
    if (dated) {
      steps.push({ ref: control.ref, kind: control.kind, value: dated });
      continue;
    }


    const field = prepared.get(control.ref);
    if (field && field.answer !== null) {
      const place = field.type === "location";
      const pick = (control.kind === "combobox" && control.searchable) || place;
      steps.push({
        ref: control.ref,
        kind: control.kind,
        value: asValue(control, typeof field.answer !== "string" ? field.answer
          : field.key === "phone" && phoneCodeBox ? nationalNumber(field.answer)
            : field.key === "linkedin" ? linkedinUrl(field.answer)
              : field.answer),
        ...(pick ? { pick: true } : {}),
        ...(place ? { place: true } : {}),
      });
      continue;
    }

    const formerEmployer = job ? formerEmployerAnswer(control, profile.data, job.company) : null;
    if (formerEmployer) {
      steps.push({ ref: control.ref, kind: control.kind, value: asValue(control, formerEmployer) });
      continue;
    }

    const residence = residenceAnswer(control, place);
    if (residence) {
      steps.push({ ref: control.ref, kind: control.kind, value: asValue(control, residence) });
      continue;
    }

    const studying = currentlyStudyingAnswer(control, profile.data, now);
    if (studying) {
      steps.push({ ref: control.ref, kind: control.kind, value: asValue(control, studying) });
      continue;
    }

    // Authorized with no sponsorship, said in a sentence: Intercom's "I am
    // authorised to work in the country which this role is located".
    const usRole = Boolean(job && inUnitedStates(job.location)) || /\b(u\.?s\.?a?|united states|america)\b/i.test(control.label);
    const status = CHOICE_KINDS.has(control.kind) ? workStatusOption(control.label, control.options, authorizedWithoutSponsorship, usRole) : null;
    if (status) {
      steps.push({ ref: control.ref, kind: control.kind, value: asValue(control, status) });
      continue;
    }
    const citizenship = CHOICE_KINDS.has(control.kind) ? citizenshipOption(control.label, control.options, saved.get("citizenship")) : null;
    if (citizenship) {
      steps.push({ ref: control.ref, kind: control.kind, value: asValue(control, citizenship) });
      continue;
    }

    // A resume fact asked as a search or a long dropdown: school, degree,
    // country; or one the applicant answered on an earlier form.
    const resumeKey = resumeKeyForLabel(control.label);
    const fact = resumeKey ? knownAnswer(profile.data, saved, resumeKey) : "";
    if (fact) {
      if (control.searchable || control.options.length === 0) {
        const place = field?.type === "location";
        steps.push({
          ref: control.ref,
          kind: control.kind,
          value: fact,
          pick: control.kind === "combobox" || place,
          ...(place ? { place: true } : {}),
        });
        continue;
      }
      const option = factOption(control.options, resumeKey!, fact, place);
      if (option) {
        steps.push({ ref: control.ref, kind: control.kind, value: asValue(control, option) });
        continue;
      }
    }

    const askable = CHOICE_KINDS.has(control.kind)
      && control.options.length >= 2
      && control.options.length <= MAX_JEV_OPTIONS
      && field?.section !== "voluntary";
    // On a send, a required choice goes to Jev only with AUTO_APPLY_JEV_REQUIRED on, at its own bar.
    const bar = jevOnRequired && control.required && !input.guessRequired ? jevBarForRequired(control.label, stated) : null;
    if (askable && (!control.required || input.guessRequired || bar !== null)) {
      jevQuestions[control.ref] = { label: control.label, options: control.options };
      if (bar !== null) jevBars.set(control.ref, bar);
      continue;
    }
    need(control);
  }

  const asked = Object.keys(jevQuestions);
  if (asked.length > 0) {
    let answers: Awaited<ReturnType<typeof answerWithJev>>["answers"] = {};
    if (ai && !(await aiBudgetStatus(env, now)).exhausted) {
      try {
        const result = await answerWithJev(ai, facts(), jevQuestions);
        answers = result.answers;
        costUsd += result.costUsd;
        await recordAiSpend(env.DB, now, costUsd).catch(() => undefined);
      } catch (error) {
        console.error("Jev application answers failed", { error: error instanceof Error ? error.message : String(error) });
      }
    }
    for (const ref of asked) {
      const control = byRef.get(ref)!;
      const choice = acceptedJevAnswer(answers[ref], jevBars.get(ref));
      if (control.kind === "checkbox") {
        if (choice === "Yes") {
          steps.push({ ref, kind: "checkbox", value: "checked" });
          inferred.push({ ref, label: control.label, answer: "Yes", confidence: answers[ref].probability });
        } else {
          need(control);
        }
      } else if (choice) {
        steps.push({ ref, kind: control.kind, value: asValue(control, choice) });
        inferred.push({ ref, label: control.label, answer: choice, confidence: answers[ref].probability });
      } else {
        need(control);
      }
    }
  }

  const entries = workdayEntriesWanted(input.controls, profile.data);
  return { steps, needs, inferred, ...(entries.length > 0 ? { entries } : {}), cost_usd: costUsd };
}

/** Saves what the user typed into a form, so the same question fills itself
 * next time. Only questions the user actually answered are given. What the
 * phone watches leaves name and phone to the profile and boxes to the page;
 * answers given for a send that stopped (`all`) keep those too. */
export async function learnAnswers(
  db: D1Database,
  userId: string,
  controls: FormControl[],
  now = new Date(),
  { all = false }: { all?: boolean } = {},
): Promise<number> {
  const statements: D1PreparedStatement[] = [];
  for (const control of controls) {
    if (isSecretQuestion(control.label) || isEmpty(control.value) || control.kind === "file" || (control.kind === "checkbox" && !all)) continue;
    const field = fieldForControl(control);
    if (field.section === "about" && !all) continue;
    const value = control.kind === "checkbox" ? (/^(checked|yes|true)$/i.test(String(control.value)) ? "yes" : "no") : control.value!;
    const stored = storedAnswer(field, value);
    statements.push(db.prepare(
      `INSERT INTO application_answers (user_id, answer_key, label, value_json, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, answer_key) DO UPDATE SET
         label = excluded.label, value_json = excluded.value_json, updated_at = excluded.updated_at`
    ).bind(userId, storageKey(field, stored), control.label.slice(0, 500), JSON.stringify(stored), now.toISOString()));
  }
  if (statements.length > 0) await db.batch(statements);
  return statements.length;
}
