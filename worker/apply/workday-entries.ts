import type { FormControl } from "../../shared/application-form";
import type { ResumeProfile } from "../../shared/resume-profile";

/** The phone labels Workday's repeated fields by their panel: "Work
 * experience 1: Job Title", "Education 1: Degree", "Websites 1: URL". */
const ENTRY = /^(work experience|education|websites) (\d+): (.+)$/i;
type Section = "Work Experience" | "Education" | "Websites";
const sectionOf = (name: string): Section => /^work/i.test(name) ? "Work Experience" : /^edu/i.test(name) ? "Education" : "Websites";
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
  const section = sectionOf(entry[1]!);

  if (section === "Websites") return websites(profile)[index] ?? "";
  if (section === "Work Experience") {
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

  const degree = degrees(profile)[index];
  if (!degree) return "";
  const { school, credential } = degree;
  if (/^school|university|institution/i.test(field)) return school.institution.trim();
  if (/^degree/i.test(field)) return degreeOption(control.options, credential) ?? "";
  if (/field of study|major|discipline/i.test(field)) return credential?.fieldsOfStudy[0]?.trim() ?? "";
  if (/gpa|overall result|grade/i.test(field)) return school.gpa?.trim() ?? "";
  if (/first year|^from|start/i.test(field)) return year(school.startDate);
  if (/last year|^to\b|end|graduat/i.test(field)) return year(school.endDate);
  return "";
}

/** A narrower degree than the resume's level says: two at once, a technology
 * or applied variant, coursework, an archived option (Blue Origin's list
 * starts with "Dual MBA/MS Degree", 2026-12-07). */
const NARROW_DEGREE = /dual|\/|\bjoint\b|technolog|applied|coursework|archive|business admin|\bmba\b|engineering\b/i;
const SCIENCE_FIELD = /scien|engineer|math|statist|physic|chemi|biolog|comput|data|informat|technolog|econom/i;

/** The option for a degree of the resume's level: the plain one for that
 * level ("Bachelor's Degree (BA/BS)"), then "of Science" or "of Arts" by the
 * field of study, then any of the level that isn't narrower. */
function degreeOption(options: string[], credential: Degree["credential"]): string | undefined {
  const level = credential?.degreeType ?? "";
  const pattern = DEGREE_OPTION[level];
  if (!pattern) return undefined;
  const ofLevel = options.filter((option) => pattern.test(option));
  const plain = ofLevel.filter((option) => !NARROW_DEGREE.test(option.replace(/\((ba|bs|ma|ms)\/(ba|bs|ma|ms)\)/i, "")));
  const general = plain.find((option) => /^(bachelor|master)'?s?\b(?! of)/i.test(option.trim()));
  if (general) return general;
  const science = (credential?.fieldsOfStudy ?? []).some((name) => SCIENCE_FIELD.test(name)) || (credential?.fieldsOfStudy ?? []).length === 0;
  const kind = plain.find((option) => (science ? /of science|\b(b|m)\.?s\b/i : /of arts|\b(b|m)\.?a\b/i).test(option));
  return kind ?? plain[0] ?? ofLevel[0];
}

/** Workday asks one degree per Education entry, so a school with a master's
 * and a bachelor's is two, the higher first. */
type Degree = { school: ResumeProfile["education"][number]; credential: ResumeProfile["education"][number]["credentials"][number] | undefined };

function degrees(profile: ResumeProfile): Degree[] {
  return profile.education.flatMap((school): Degree[] => {
    const ranked = [...school.credentials].sort((a, b) =>
      DEGREE_RANK.indexOf(a.degreeType ?? "") - DEGREE_RANK.indexOf(b.degreeType ?? ""));
    return ranked.length > 0 ? ranked.map((credential) => ({ school, credential })) : [{ school, credential: undefined }];
  });
}

/** The resume's links for Workday's Websites, the person's own site first. */
function websites(profile: ResumeProfile): string[] {
  const { website, github, linkedin } = profile.contact;
  return [website, github, linkedin ? linkedinUrl(linkedin) : ""]
    .map((link) => link.trim())
    .filter(Boolean)
    .map((link) => (/^https?:\/\//i.test(link) ? link : `https://${link}`));
}

const SKILLS = /^(type to add |add |your )?skills$/i;
/** Each skill is a search on the phone, and one Workday doesn't list waits it out. */
const MAX_SKILLS = 12;

/** The resume's skills for Workday's Skills search, in the resume's order,
 * and undefined for any other field. */
export function workdaySkills(control: FormControl, profile: ResumeProfile): string[] | undefined {
  if (control.kind !== "combobox" || !control.searchable || !SKILLS.test(control.label.trim())) return undefined;
  const skills = profile.skills.flatMap((group) => group.items.split(/[,;|•\n]/)).map((skill) => skill.trim()).filter(Boolean);
  return skills.filter((skill, index) => skills.findIndex((other) => other.toLowerCase() === skill.toLowerCase()) === index).slice(0, MAX_SKILLS);
}

/** Most entries Pinkslip adds to one section. */
const MAX_ENTRIES = 6;

/** Workday sections showing fewer entries than the resume has: the phone
 * presses each section's Add until it shows the count. A section can start
 * with none (CrowdStrike's Education and Websites, 2026-12-07), so only
 * Workday's experience page asks: one with an entry or its Resume/CV box. */
export function workdayEntriesWanted(controls: FormControl[], profile: ResumeProfile): Array<{ section: Section; count: number }> {
  if (!controls.some((control) => ENTRY.test(control.label.trim()) || (control.kind === "file" && /resume|\bcv\b/i.test(control.label)))) return [];
  const shown: Record<Section, number> = { "Work Experience": 0, Education: 0, Websites: 0 };
  for (const control of controls) {
    const entry = ENTRY.exec(control.label.trim());
    if (!entry) continue;
    const section = sectionOf(entry[1]!);
    shown[section] = Math.max(shown[section], Number(entry[2]));
  }
  const wanted: Record<Section, number> = {
    "Work Experience": Math.min(MAX_ENTRIES, profile.experience.filter((job) => job.company.trim() || job.title.trim()).length),
    Education: Math.min(MAX_ENTRIES, degrees(profile).filter(({ school }) => school.institution.trim()).length),
    Websites: Math.min(MAX_ENTRIES, websites(profile).length),
  };
  return (["Work Experience", "Education", "Websites"] as const)
    .filter((section) => wanted[section] > shown[section])
    .map((section) => ({ section, count: wanted[section] }));
}

/** "linkedin.com/in/x" as Workday accepts it: https and www. */
export function linkedinUrl(value: string): string {
  const path = value.trim().match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com(\/.*)$/i)?.[1];
  return path ? `https://www.linkedin.com${path.replace(/\/$/, "")}` : value.trim();
}
