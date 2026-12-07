import { recruiterTypesFromTitle, type RecruiterField, type RecruiterLabels } from "../../../shared/recruiter-review";
import { cleanPersonName, completeNameFromSlug } from "./email-pattern";
import { basedInUs, companyKey, parseLinkedInResult, type SearchResult } from "./linkedin-search";
import type { EmployerEvidence, PatternSource } from "./source-company";

/* Vetting a sourced recruiter without a person (owner, 2026-12-07): the
 * rules the owner's own checks followed, written down. A candidate passes
 * only when the employer, the address and the job all read clearly; anything
 * unclear is held for the owner with the reason. The last check is the
 * profile's own search result (one search), which also gives their school. */

export interface VetCandidate {
  name: string;
  profile_url: string;
  headline: string;
  current_title: string | null;
  current_employer: string | null;
  employer_evidence: EmployerEvidence;
  email_guess: string | null;
}

export interface VetCompany {
  name: string;
  /** The company's own LinkedIn page, found by its website. */
  linkedinName: string | null;
  template: string | null;
  templateSource: PatternSource | null;
  /** Formats real mail showed at this company: recruiters seen in forwarded
   * mail, and listed addresses that wrote back. */
  seenTemplates: string[];
  /** Recruiters already listed there, so a second profile isn't listed twice. */
  listedNames: string[];
}

/** What the profile's own search result says now. */
export interface ProfileCheck {
  /** The name as the profile shows it now, "Jane Doe (Roe)" included. */
  name: string;
  employer: string | null;
  title: string | null;
  location: string | null;
  school: string | null;
  /** Headline and snippet, for the words that say what they hire for. */
  text: string;
}

export type ListLabels = Required<Pick<RecruiterLabels, "works_there" | "hires" | "hires_for" | "job" | "agency">>;

export type Vet =
  | { verdict: "listed"; labels: ListLabels }
  | { verdict: "held"; reason: string }
  /** Everything else passed; the profile's own result decides. */
  | { verdict: "check" };

/** Titles that say early career on sight, named programs included. */
const EARLY = /universit|campus|early.?(career|talent)|emerging talent|new.?grad|futureforce|\bintern(ship)?s? recruit|student|graduate (recruit|program)/i;
/** Titles that say technical hiring. */
const TECHNICAL = /technical|\btech\b|engineer|software|developer|machine learning|\bai\b|\bml\b|\bdata\b|security|infrastructure/i;
/** Technical at a rocket or defense company often means hardware or a
 * factory (the Dec 7 round). Held, not refused: some do hire software. */
const NOT_SOFTWARE = /hardware|manufactur|factory|production|spacecraft|satellite|\bspace\b|propulsion|mechanical|electrical|avionics|supply chain|rocket|launch|arsenal|clearance|cleared|trades|technician|warehouse|fulfillment|retail|clinical|nurs/i;
/** Recruiting operations and analysts, or regional hiring (warehouses and
 * stores at Amazon), aren't the person a job seeker should write to. */
const OPERATIONS = /\banalyst\b|operations|\bops\b|\bregional\b|area manager/i;
/** "Anduril Industries" is Anduril; "Relativity Space" isn't Relativity. */
const GENERIC_TAIL = /^(?:industries|group|global|holdings|international|technology|systems|software|computing|ai|usa|us)$/;

/** Short names the address may spell out in full (Larry for Lawrence). */
const SHORT_NAMES = new Set([
  "al", "ally", "allie", "alex", "andy", "abby", "ben", "beth", "betsy", "betty", "bill", "billy", "bob", "bobby",
  "cathy", "chris", "chuck", "dan", "danny", "dave", "deb", "debbie", "don", "ed", "eddie", "fred", "gabe", "greg",
  "hank", "jack", "jake", "jen", "jenny", "jess", "jessie", "jim", "jimmy", "joe", "joey", "jon", "josh", "kate",
  "katie", "kathy", "ken", "larry", "libby", "liz", "maggie", "matt", "max", "meg", "mike", "molly", "nate", "ned",
  "nick", "nikki", "pam", "pat", "patty", "peggy", "pete", "phil", "polly", "rich", "rick", "rob", "ron", "russ",
  "sam", "steve", "sue", "ted", "teddy", "tim", "tom", "tommy", "tony", "trish", "val", "vicky", "vince", "walt",
  "will", "zach", "zack",
]);
/** Short names whose full name starts with another letter (Bill, William). */
const OTHER_INITIAL = new Set(["bill", "billy", "bob", "bobby", "ted", "teddy", "ned", "hank", "chuck", "peggy", "polly", "molly", "liz", "libby", "beth", "betsy", "betty", "tony"]);
/** Surnames common enough that an address without the first name is likely
 * someone else's at a big employer (Kim, Nguyen, Anderson). */
const COMMON_SURNAMES = new Set([
  "smith", "johnson", "williams", "brown", "jones", "garcia", "miller", "davis", "rodriguez", "martinez", "hernandez",
  "lopez", "gonzalez", "wilson", "anderson", "thomas", "taylor", "moore", "jackson", "martin", "lee", "perez",
  "thompson", "white", "harris", "sanchez", "clark", "ramirez", "lewis", "robinson", "walker", "young", "allen",
  "king", "wright", "scott", "torres", "nguyen", "hill", "flores", "green", "adams", "nelson", "baker", "hall",
  "rivera", "campbell", "mitchell", "carter", "roberts", "gomez", "phillips", "evans", "turner", "diaz", "parker",
  "cruz", "edwards", "collins", "reyes", "stewart", "morris", "morales", "murphy", "cook", "rogers", "gutierrez",
  "ortiz", "morgan", "cooper", "peterson", "bailey", "reed", "kelly", "howard", "ramos", "kim", "cox", "ward",
  "richardson", "watson", "brooks", "chavez", "wood", "james", "bennett", "gray", "mendoza", "ruiz", "hughes",
  "price", "alvarez", "castillo", "sanders", "patel", "myers", "long", "ross", "foster", "jimenez", "chen", "wang",
  "li", "zhang", "liu", "yang", "huang", "zhao", "wu", "zhou", "xu", "sun", "ma", "zhu", "hu", "guo", "lin", "he",
  "gao", "luo", "zheng", "liang", "xie", "tang", "han", "singh", "kumar", "shah", "wong", "chan", "cheung", "leung",
  "ho", "ng", "tran", "le", "pham", "park", "choi", "jung", "kang", "cho", "yoon", "lim", "tan",
]);

const held = (reason: string): Vet => ({ verdict: "held", reason });

export function slugOf(profileUrl: string): string {
  return decodeURIComponent(profileUrl.split("/in/")[1]?.split(/[/?#]/)[0] ?? "").toLowerCase();
}

/** The employer as LinkedIn names it is this company, not a longer namesake. */
export function isEmployer(employer: string, company: Pick<VetCompany, "name" | "linkedinName">): boolean {
  const key = companyKey(employer);
  const keys = [company.name, company.linkedinName].filter((name): name is string => Boolean(name)).map(companyKey);
  return keys.some((candidate) => {
    if (key === candidate) return true;
    if (!key.startsWith(`${candidate} `)) return false;
    return key.slice(candidate.length + 1).split(" ").every((word) => GENERIC_TAIL.test(word));
  });
}

/**
 * The rules, in the order the owner's checks went: the address first (a
 * wrong address costs a real person a message), then the employer, then what
 * they hire for. Pass the profile check once `vetCandidate` asks for it.
 */
export function vetCandidate(candidate: VetCandidate, company: VetCompany, check: ProfileCheck | null = null): Vet {
  // The address.
  if (!candidate.email_guess || !company.template) return held("no address guessed");
  const template = company.template;
  if (template === "{first}") return held("first-name addresses often belong to someone else");
  if (company.seenTemplates.length > 0 && !company.seenTemplates.includes(template)) {
    return held(`real mail shows ${company.seenTemplates[0]}, the guess uses ${template}`);
  }
  const formatConfirmed = company.templateSource === "owner" || company.templateSource === "github" || company.seenTemplates.includes(template);
  if (!formatConfirmed) return held("format only from format sites");
  const slug = slugOf(candidate.profile_url);
  const cleaned = cleanPersonName(candidate.name);
  const name = cleaned ? completeNameFromSlug(cleaned, slug) : null;
  if (!name || name.lasts.length === 0) return held("no full name");
  const [first = "", last = ""] = [name.firsts[0], name.lasts[0]];
  // A hyphenated or former last name, "Jane (Roe) Doe": which one the address uses isn't known.
  if (name.lasts.length > 1) return held("last name has more than one spelling");
  if (!slug.replace(/[^a-z]/g, "").includes(last)) return held("profile link shows another name, maybe a name change");
  const usesFirst = template.includes("{first}");
  if (usesFirst && (name.firsts.length > 1 || SHORT_NAMES.has(first))) return held("goes by a short name; the address may use the full one");
  if (!usesFirst && OTHER_INITIAL.has(first)) return held("goes by a short name with another initial");
  if (!usesFirst && COMMON_SURNAMES.has(last)) return held("common last name: the address may be someone else's");
  if (company.listedNames.some((listed) => listed.toLowerCase() === name.display.toLowerCase())) return held("already listed under another profile");

  // What they hire for, from every line that names their job.
  const titles = [check?.title, candidate.current_title, candidate.headline].filter((line): line is string => Boolean(line?.trim()));
  const words = [...titles, check?.text ?? ""].join(" | ");
  const types = recruiterTypesFromTitle(titles[0] ?? "");
  if (types.agency) return held("may recruit through an agency");
  if (types.job === "not_recruiting") return held("title doesn't say recruiting");
  if (types.job === "coordinator") return held("coordinators aren't listed");
  if (OPERATIONS.test(titles.join(" | "))) return held("recruiting operations or regional hiring");
  if (NOT_SOFTWARE.test(words)) return held("may hire for hardware or manufacturing");
  const early = EARLY.test(words);
  if (!early && !TECHNICAL.test(words)) return held("title doesn't say what they hire for");
  const techFields: RecruiterField[] = ["engineering", "research", "product_design", "everything"];
  const hiresFor = types.hires_for.filter((field) => techFields.includes(field));
  if (hiresFor.length === 0) return held("hires for business roles");

  // The employer, from the profile's own result.
  if (!check) return { verdict: "check" };
  const shown = cleanPersonName(check.name);
  if (shown && shown.lasts.length > 1) return held("profile shows another last name, maybe a name change");
  if (!check.employer) return held("profile doesn't name a current employer");
  if (!isEmployer(check.employer, company)) return held(`works at ${check.employer}`);
  if (check.location && !basedInUs({ location: check.location })) return held(`based outside the US (${check.location})`);

  return {
    verdict: "listed",
    labels: {
      works_there: "yes",
      hires: early ? ["interns", "new_grads"] : types.hires,
      hires_for: early && hiresFor.includes("everything") ? ["everything"] : hiresFor,
      job: types.job,
      agency: false,
    },
  };
}

/** The query for one profile's own search result. */
export function profileQuery(profileUrl: string): string {
  return `linkedin.com/in/${slugOf(profileUrl)}`;
}

/** That profile's result among the search's, read: null when Google didn't
 * return it. */
export function readProfileCheck(results: SearchResult[], profileUrl: string): ProfileCheck | null {
  const slug = slugOf(profileUrl);
  for (const result of results) {
    const person = parseLinkedInResult(result);
    if (!person || person.slug !== slug) continue;
    const employer = person.employer ?? person.experience;
    return {
      name: person.rawName,
      employer,
      title: person.role ?? (person.headline || null),
      location: person.location ?? (/Location:\s*([^·|]+?)\s*(?:·|\||$)/i.exec(person.snippet)?.[1]?.trim() ?? null),
      school: schoolIn(person.snippet, employer),
      text: `${person.headline} ${person.snippet}`,
    };
  }
  return null;
}

/** "Experience: Acme · Education: State University", or Google's other
 * form, "Jane Doe. Recruiter at Acme. Acme State University. Austin, Texas." */
export function schoolIn(snippet: string, employer: string | null): string | null {
  const labelled = /Education:\s*([^·|]+?)\s*(?:·|\||$)/i.exec(snippet)?.[1]?.trim();
  if (labelled) return labelled;
  if (!employer) return null;
  for (const sentence of snippet.split(/\.\s+/)) {
    if (sentence.startsWith(`${employer} `)) {
      const rest = sentence.slice(employer.length).trim();
      if (/\b(universit|college|institute|school|academy|polytechnic)/i.test(rest)) return rest;
    }
  }
  return null;
}
