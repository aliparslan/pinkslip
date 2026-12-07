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
  /** How many format sites named the template, of how many that named any. */
  templateVotes: number;
  templateTotal: number;
  /** At most one recruiter found: the team does the hiring. */
  small: boolean;
  /** How many people work there, by search snippets; null when unknown. */
  headcount: number | null;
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
/** Titles that say the hiring isn't software: rockets and satellites,
 * factories, warehouses and stores (Amazon's regional recruiters). Read from
 * titles only, so a company called "Something Space" doesn't trip it. */
const NOT_SOFTWARE = /hardware|manufactur|factory|spacecraft|satellite|propulsion|mechanical|avionics|supply chain|rocket|arsenal|clearance|trades|technician|warehouse|fulfillment|retail|clinical|nurs|\bregional\b|area manager/i;
/** "Anduril Industries" is Anduril; "Relativity Space" isn't Relativity. */
const GENERIC_TAIL = /^(?:industries|group|global|holdings|international|technology|systems|software|computing|ai|usa|us)$/;
/** Format sites count when at least three agree and few disagree. */
const AGREED_VOTES = 3;
const AGREED_SHARE = 0.75;
/** Past this size a common full name often has a namesake who got the plain
 * address first (Sarah Garcia at JPMorgan). */
const LARGE_HEADCOUNT = 25_000;
/** Past this size an initial-and-surname address (Amazon) is usually taken. */
const HUGE_HEADCOUNT = 100_000;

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
  "gupta", "sharma", "kaur", "kumari", "reddy", "rao", "das", "ali", "khan", "fernandez", "chang", "chung",
  "vu", "huynh", "ha", "tu",
]);

/** First names common enough that, with a common surname, a very large
 * employer likely has two of them (Joseph Taylor, Sarah Garcia). */
const COMMON_FIRST_NAMES = new Set([
  "james", "john", "robert", "michael", "william", "david", "richard", "joseph", "thomas", "charles", "christopher",
  "daniel", "matthew", "anthony", "mark", "steven", "paul", "andrew", "joshua", "kevin", "brian", "timothy", "jason",
  "ryan", "jacob", "eric", "jonathan", "justin", "scott", "brandon", "benjamin", "samuel", "alexander", "patrick",
  "tyler", "aaron", "jose", "adam", "nathan", "kyle", "sean", "juan", "carlos", "luis", "chris", "mike", "matt",
  "alex", "dan", "jen", "mary", "patricia", "jennifer", "linda", "elizabeth", "susan", "jessica", "sarah", "karen",
  "lisa", "nancy", "sandra", "ashley", "kimberly", "emily", "michelle", "amanda", "melissa", "stephanie", "rebecca",
  "laura", "amy", "kathleen", "angela", "emma", "anna", "nicole", "samantha", "katherine", "christine", "rachel",
  "maria", "catherine", "heather", "olivia", "julie", "victoria", "lauren", "kelly", "christina", "andrea", "hannah",
  "megan", "ana", "julia", "grace", "danielle", "charlotte", "natalie", "diana", "brittany", "kayla", "alexis",
  "katie", "kate", "sophia", "madison", "wei", "jing", "min", "priya", "amit",
  // Short forms: the plain address went to the first of many.
  "sam", "nick", "tom", "ben", "joe", "will", "jake", "josh", "tony", "steve", "jim", "bob", "rob", "bill", "dave",
  "jeff", "greg", "nate", "zach", "max", "drew", "erin", "jess", "jenny", "beth", "liz", "meg", "kim", "sara",
  "ann", "anne", "jamie", "jordan", "taylor", "morgan", "casey", "amber", "tiffany", "crystal",
]);

/** Places outside the US a profile names, for locations the US reader can't
 * place either way. */
const ABROAD = /\b(?:india|canada|united kingdom|england|scotland|ireland|germany|france|netherlands|poland|spain|portugal|italy|switzerland|sweden|israel|singapore|australia|japan|china|hong kong|philippines|mexico|brazil|argentina|colombia|ontario|british columbia|quebec|london|toronto|vancouver|montreal|dublin|berlin|paris|amsterdam|tel aviv|sydney|melbourne|tokyo|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|gurugram|gurgaon|noida|chennai|manila)\b/i;

/** Clearly abroad. Google cuts "Los Angeles, California, United States" to
 * "Los Angeles ...", and LinkedIn writes "Greater Sacramento": a place that
 * reads as neither counts as here. */
export function livesAbroad(location: string): boolean {
  const place = location.replace(/\s*(?:\.\.\.|…)\s*$/, "").trim();
  if (!place || basedInUs({ location: place })) return false;
  return ABROAD.test(place) || place.includes(",");
}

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
 * The rules (owner, 2026-12-07: "err on too much data, then prune"). A guess
 * that's only wrong bounces, and the first bounce takes it off for everyone,
 * so those list. A guess likely to reach a different person never bounces,
 * so those stay held: a common first-name or common-surname address at a
 * large company. At a small company (at most one recruiter found) the team is who
 * to write to, so founders and engineering leads list there. The profile's
 * own result has the last word on the employer.
 */
export function vetCandidate(candidate: VetCandidate, company: VetCompany, check: ProfileCheck | null = null): Vet {
  // The address.
  if (!candidate.email_guess || !company.template) return held("no address guessed");
  const template = company.template;
  if (company.seenTemplates.length > 0 && !company.seenTemplates.includes(template)) {
    return held(`real mail shows ${company.seenTemplates[0]}, the guess uses ${template}`);
  }
  const agreed = company.templateSource === "owner" || company.templateSource === "github" || company.seenTemplates.includes(template)
    || (company.templateSource === "pages" && company.templateVotes >= AGREED_VOTES && company.templateVotes / Math.max(company.templateTotal, 1) >= AGREED_SHARE);
  // At a small company a wrong format bounces: there's hardly anyone else to reach.
  if (!agreed && !(company.small && company.templateSource === "pages")) {
    return held(company.templateSource === "pages" ? "format sites disagree on the format" : "format unknown");
  }
  const slug = slugOf(candidate.profile_url);
  const cleaned = cleanPersonName(candidate.name);
  const name = cleaned ? completeNameFromSlug(cleaned, slug) : null;
  const last = name?.lasts[0] ?? "";
  const first = name?.firsts[0] ?? "";
  const common = COMMON_SURNAMES.has(last);
  const headcount = company.headcount ?? 0;
  // A rare first name at a company under the large size is most likely theirs.
  const firstTaken = COMMON_FIRST_NAMES.has(first) || headcount >= LARGE_HEADCOUNT
    || company.listedNames.some((listed) => listed.toLowerCase().split(/\s+/)[0] === first);
  if (template === "{first}" && !company.small && firstTaken) return held("first-name addresses at a large company often belong to someone else");
  if (!template.includes("{first}") && !company.small && common) return held("common last name at a large company: the address may be someone else's");
  if (!template.includes("{first}") && headcount >= HUGE_HEADCOUNT) return held("initial addresses at a company this size often belong to someone else");
  if (common && COMMON_FIRST_NAMES.has(name?.firsts[0] ?? "") && headcount >= LARGE_HEADCOUNT) return held("common name at a very large company: the address may be someone else's");
  const display = (name?.display ?? candidate.name).toLowerCase();
  if (company.listedNames.some((listed) => listed.toLowerCase() === display)) return held("already listed under another profile");

  // Their job, from the lines that name it.
  const titles = [check?.title, candidate.current_title, candidate.headline].filter((line): line is string => Boolean(line?.trim()));
  const titleText = titles.join(" | ");
  const types = recruiterTypesFromTitle(titles[0] ?? "");
  if (types.agency) return held("may recruit through an agency");
  if (types.job === "not_recruiting") return held("not in recruiting or leading the team");
  const team = types.job === "founder" || types.job === "engineering_lead";
  if (team && !company.small) return held("leads the team at a company with recruiters");
  if (!team && NOT_SOFTWARE.test(titleText)) return held("may hire for hardware, factories or stores");
  const techFields: RecruiterField[] = ["engineering", "research", "product_design", "everything"];
  const hiresFor = types.hires_for.filter((field) => techFields.includes(field));
  if (!team && hiresFor.length === 0) return held("hires for business roles");
  const early = EARLY.test(titleText);

  // The employer, from the profile's own result.
  if (!check) return { verdict: "check" };
  if (!check.employer) return held("profile doesn't name a current employer");
  if (!isEmployer(check.employer, company)) return held(`works at ${check.employer}`);
  if (check.location && livesAbroad(check.location)) return held(`based outside the US (${check.location})`);

  const labels: ListLabels = team
    ? { works_there: "yes", hires: ["interns", "new_grads", "experienced"], hires_for: types.job === "engineering_lead" ? ["engineering"] : ["everything"], job: types.job, agency: false }
    : early
      ? { works_there: "yes", hires: ["interns", "new_grads"], hires_for: hiresFor.includes("everything") ? ["everything"] : hiresFor, job: types.job, agency: false }
      : { works_there: "yes", hires: types.hires, hires_for: hiresFor, job: types.job, agency: false };
  return { verdict: "listed", labels };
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
