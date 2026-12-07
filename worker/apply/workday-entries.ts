import type { FormControl } from "../../shared/application-form";
import type { ResumeProfile } from "../../shared/resume-profile";

/** The phone labels Workday's repeated fields by their panel: "Work
 * experience 1: Job Title", "Education 1: Degree". */
const ENTRY = /^(work experience|education) (\d+): (.+)$/i;
const ONGOING = /present|current|now|ongoing/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DEGREE_RANK = ["doctorate", "professional", "master", "bachelor", "associate", "certificate", "high_school"];
const DEGREE_OPTION: Record<string, RegExp> = {
  doctorate: /doctor|ph\.?\s?d/i,
  professional: /\bj\.?d\b|\bm\.?d\b|professional/i,
  master: /master|\bm\.?s\b|\bm\.?a\b|\bmba\b/i,
  bachelor: /bachelor|\bb\.?s\b|\bb\.?a\b/i,
  associate: /associate/i,
  certificate: /certificate/i,
  high_school: /high school|\bged\b|secondary/i,
};

function month(date: string): string {
  const named = date.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
  if (named) return String(MONTHS.indexOf(named[1]!) + 1).padStart(2, "0");
  const numeric = date.match(/\b(0?[1-9]|1[0-2])\/(19|20)\d{2}\b/);
  return numeric ? numeric[1]!.padStart(2, "0") : "";
}

function year(date: string): string {
  return date.match(/\b(19|20)\d{2}\b/)?.[0] ?? "";
}

/** The resume's answer for a field in one of Workday's job or school panels:
 * "" when the resume doesn't say, null when the field is to be left as it
 * is (a current job's end date), and undefined for any other field. Older
 * saved answers never fill these: a saved "NYC" went into a job's Location
 * (owner, 2026-12-07). */
export function workdayEntryAnswer(control: FormControl, profile: ResumeProfile): string | null | undefined {
  const entry = ENTRY.exec(control.label.trim());
  if (!entry) return undefined;
  const index = Number(entry[2]) - 1;
  const field = entry[3]!.trim();

  if (/^work/i.test(entry[1]!)) {
    const job = profile.experience[index];
    if (!job) return "";
    const current = ONGOING.test(job.endDate);
    if (/^job title|^title|^position/i.test(field)) return job.title.trim();
    if (/^company|^employer/i.test(field)) return job.company.trim();
    if (/^location/i.test(field)) return job.location.trim();
    if (/description|responsibilit/i.test(field)) return job.bullets.map((bullet) => bullet.trim()).filter(Boolean).join("\n");
    if (/currently work/i.test(field)) return current ? "checked" : null;
    if (/^start date/i.test(field)) return /month/i.test(field) ? month(job.startDate) : year(job.startDate);
    if (/^end date/i.test(field)) return current ? null : /month/i.test(field) ? month(job.endDate) : year(job.endDate);
    return "";
  }

  const school = profile.education[index];
  if (!school) return "";
  const credential = [...school.credentials].sort((a, b) =>
    DEGREE_RANK.indexOf(a.degreeType ?? "") - DEGREE_RANK.indexOf(b.degreeType ?? ""))
    .find((candidate) => candidate.degreeType) ?? school.credentials[0];
  if (/^school|university|institution/i.test(field)) return school.institution.trim();
  if (/^degree/i.test(field)) {
    const pattern = DEGREE_OPTION[credential?.degreeType ?? ""];
    return (pattern && control.options.find((option) => pattern.test(option))) ?? "";
  }
  if (/field of study|major|discipline/i.test(field)) return credential?.fieldsOfStudy[0]?.trim() ?? "";
  if (/gpa|overall result|grade/i.test(field)) return school.gpa?.trim() ?? "";
  if (/first year|^from|start/i.test(field)) return year(school.startDate);
  if (/last year|^to\b|end|graduat/i.test(field)) return year(school.endDate);
  return "";
}

/** "linkedin.com/in/x" as Workday accepts it: https and www. */
export function linkedinUrl(value: string): string {
  const path = value.trim().match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com(\/.*)$/i)?.[1];
  return path ? `https://www.linkedin.com${path.replace(/\/$/, "")}` : value.trim();
}
