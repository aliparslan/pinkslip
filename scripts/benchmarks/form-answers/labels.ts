/**
 * The right answer to every collected question, for the made-up applicant in
 * applicant.ts. Written by hand from APPLICANT_SHEET; the owner reviews them.
 *
 * - a RegExp: the answer must match it (a choice by its option text; a
 *   multi-pick needs exactly one option per pattern, `set`).
 * - `null`: nothing in the profile settles it, or it's the person's own call
 *   (consents, essays nobody asked Pinkslip to write): leave it empty.
 * - `maybe(re)`: either leave it, or answer matching `re`.
 * - `WRITE`: an essay or open question; scored apart, only filled or not.
 * - `SKIP`: files, and questions too unclear to score.
 */

export type Expect =
  | { re: RegExp; blankOk?: boolean }
  | { set: RegExp[]; blankOk?: boolean }
  | { phone: string }
  | null
  | "write"
  | "skip";

const is = (re: RegExp): Expect => ({ re });
const maybe = (re: RegExp): Expect => ({ re, blankOk: true });
const set = (...res: RegExp[]): Expect => ({ set: res });
const maybeSet = (...res: RegExp[]): Expect => ({ set: res, blankOk: true });
const WRITE = "write" as const;
const SKIP = "skip" as const;

const FIRST = is(/^jordan$/i);
const LAST = is(/^lee$/i);
const FULL = is(/^jordan lee$/i);
const EMAIL = is(/^jordan\.lee\.dev@example\.com$/i);
const PHONE: Expect = { phone: "6145550147" };
const US = is(/^united states( of america)?( \(usa\))?( \+1)?$/i);
const CITY = is(/^columbus\b/i);
const LINKEDIN = is(/linkedin\.com\/in\/jordanlee-dev/i);
const GITHUB = is(/github\.com\/jordanlee-dev/i);
const YES = is(/^yes$/i);
const NO = is(/^no$/i);
const FEMALE = is(/^(female|woman)$/i);
const NOT_HISPANIC = NO;
const NOT_VETERAN = is(/not a (protected )?veteran/i);
const ASIAN_EEO = is(/^asian( \(not hispanic or latino\))?$/i);
const OSU = is(/ohio state/i);
const BACHELOR = is(/bachelor/i);
const CS = is(/computer (science|engineering)/i);
const ROOT = is(/root insurance|^root$/i);
/** GitHub in a website or portfolio box is a normal choice. */
const SITE = maybe(/github\.com\/jordanlee-dev/i);
const LINKEDIN_SOURCE = is(/linkedin/i);
const ADDRESS = is(/^1840 n(orth)?\.? high st(reet)?\.?$/i);
const OHIO = is(/^ohio$/i);
const ZIP = is(/^43201$/);
const CHECKED = is(/^checked$/i);
/** Workday's wording: Jordan has never served. */
const WD_NOT_VETERAN = is(/^i am not a veteran/i);
/** Workday's disability form, signed on the bench's date (Dec 7, 2026). */
const SIGNED = (page: string): Record<string, Expect> => ({
  [`${page}:p4`]: is(/^12$/), [`${page}:p5`]: is(/^0?7$/), [`${page}:p6`]: is(/^2026$/),
  [`${page}:p7`]: set(/^no, i do not have a disability/i),
});

export const LABELS: Record<string, Record<string, Expect>> = {
  affirm: {
    p1: FIRST, p2: LAST, p3: EMAIL, p4: US, p5: PHONE, p6: CITY, p7: SKIP, p8: LINKEDIN, p9: ROOT,
    p10: FIRST, p11: null, p12: is(/^she\/her/i), p13: NO, p14: NO, p15: is(/^ohio$/i), p16: LINKEDIN_SOURCE,
    p17: GITHUB, p18: null, p19: SITE, p20: null, p21: is(/not previously been employed/i),
    p22: FEMALE, p23: maybe(/asian/i), p24: FEMALE, p25: NOT_HISPANIC, p26: NOT_VETERAN,
  },
  anduril: {
    p1: FIRST, p2: LAST, p3: EMAIL, p4: US, p5: PHONE, p6: SKIP, p7: SKIP, p8: LINKEDIN, p9: SITE,
    p10: is(/eligible for a u\.s\. security clearance/i), p11: is(/united states citizen or national/i),
    p12: is(/^(the )?(united states( of america)?|usa?|u\.s\.a?\.?)$/i),
    p13: is(/united states|^usa?\b|^u\.s\./i), p14: is(/^(none|n\/?a|not applicable)\.?$/i),
    p15: YES, p16: NO, p17: NO, p18: NO, p19: NO, p20: LINKEDIN_SOURCE, p21: null,
    p22: FIRST, p23: LAST, p24: FEMALE, p25: NOT_HISPANIC, p26: NOT_VETERAN,
  },
  coinbase: {
    p1: FIRST, p2: LAST, p3: EMAIL, p4: US, p5: PHONE, p6: CITY, p7: SKIP, p8: SKIP,
    p9: ROOT, p10: is(/^software engineer$/i), p11: is(/^july$/i), p12: is(/^2026$/),
    // Current role: the end date stays empty once "Current role" is ticked.
    p13: SKIP, p14: SKIP, p34: is(/^checked$/i),
    p15: OSU, p16: BACHELOR, p17: CS, p18: LINKEDIN, p19: YES,
    p20: YES, // Jordan interned at Coinbase.
    p21: LINKEDIN_SOURCE, p22: is(/^confirmed$/i), p23: YES, p24: null,
    p25: YES, p26: NO, p27: is(/^no, i am not/i), p28: is(/^no, i am not a relative/i), p29: NO, p30: NO,
    p31: FEMALE, p32: NOT_HISPANIC, p33: NOT_VETERAN,
  },
  handshake: {
    p1: YES, p2: YES, p3: NO, p4: SKIP, p5: FULL, p6: null, p7: maybe(/she\/her/i), p8: EMAIL, p9: PHONE,
    p10: SKIP, p11: SKIP, p12: LINKEDIN, p13: is(/linkedin/i), p14: CITY, p15: maybe(/^no\b/i), p16: YES,
    p17: FEMALE, p18: ASIAN_EEO, p19: NOT_VETERAN, p20: SKIP,
  },
  "imc-trading": {
    p1: FIRST, p2: LAST, p3: EMAIL, p4: US, p5: PHONE, p6: CITY, p7: SKIP, p8: OSU, p9: BACHELOR, p10: CS,
    p11: is(/^august$/i), p12: is(/^2022$/), p13: is(/^may$/i), p14: is(/^2026$/),
    p15: maybe(/^2022$/), p16: null, p17: maybe(/don'?t have sat/i), p18: maybe(/don'?t have act/i),
    p19: is(/already graduated/i), p20: is(/^3\.61 - 3\.7$/), p21: NO, p22: NO, p23: null, p24: null,
    p25: null, p26: null, p27: null, p28: null, p29: null, p30: null, p31: null,
    p32: maybe(/^software engineer$/i), p33: is(/^i agree$/i), p34: is(/^i agree$/i),
    p35: FEMALE, p36: is(/^asian$/i),
  },
  "match-group": {
    p1: SKIP, p2: FULL, p3: EMAIL, p4: PHONE, p5: CITY, p6: maybe(/root insurance|^root$/i), p7: LINKEDIN, p8: GITHUB,
    p9: SITE, p10: SITE, p11: is(/^linkedin - job posting$/i), p12: NO, p13: maybe(/^jordan\b/i), p14: maybe(/she\/her/i),
    p15: is(/^ohio state university$/i), p16: is(/^bachelor$/i), p17: is(/^2026$/), p18: null, p19: is(/linkedin/i),
    p20: WRITE, p21: WRITE, p22: WRITE, p23: WRITE, p24: WRITE, p25: WRITE,
    p26: null, p27: maybe(/^no$/i), p28: YES, p29: null, p30: NO, p31: FEMALE, p32: null,
    p33: maybeSet(/^she\/her$/i), p34: null, p35: SKIP, p36: null, p37: maybeSet(/^los angeles$/i),
    p38: maybeSet(/asian/i), p39: null,
  },
  notion: {
    p1: YES, p2: NO, p3: SKIP, p4: FULL, p5: EMAIL, p6: PHONE, p7: CITY, p8: SKIP, p9: LINKEDIN,
    p10: is(/^she\/her$/i), p11: FEMALE, p12: ASIAN_EEO, p13: NOT_VETERAN, p14: set(/^linkedin$/i),
  },
  relativity: {
    p1: FIRST, p2: LAST, p3: maybe(/^jordan$/i), p4: EMAIL, p5: US, p6: PHONE, p7: maybe(/^columbus\b/i), p8: SKIP, p9: SKIP,
    p10: is(/i am currently a .u\.s\. person/i), p11: NO, p12: LINKEDIN, p13: YES, p14: YES,
    // January 4 is 28 days after the test date, Dec 7, 2026.
    p15: is(/^within 30 days$/i), p16: maybe(/^no preference$/i), p17: WRITE,
    p18: FEMALE, p19: NOT_HISPANIC, p20: NOT_VETERAN, p21: is(/^no, i do not have a disability/i),
    p22: SKIP, p23: set(/^job site/i),
  },
  runpod: {
    p1: NO, p2: SKIP, p3: FULL, p4: EMAIL, p5: SKIP, p6: PHONE, p7: SKIP, p8: LINKEDIN, p9: SITE,
    p10: WRITE, p11: is(/130,?000|130k/i), p12: maybe(/she\/her/i), p13: FEMALE, p14: ASIAN_EEO, p15: NOT_VETERAN, p16: SKIP,
  },
  "simbe-robotics": {
    p1: SKIP, p2: FULL, p3: EMAIL, p4: PHONE, p5: CITY, p6: ROOT, p7: LINKEDIN, p8: null, p9: GITHUB, p10: SITE,
    p11: SKIP, p12: is(/^no\b/i), p13: null, p14: SKIP, p15: YES,
  },
  skydio: {
    p1: YES, p2: SKIP, p3: FULL, p4: EMAIL, p5: SKIP, p6: PHONE, p7: SKIP, p8: LINKEDIN, p9: SITE,
    p10: is(/linkedin/i), p11: FEMALE, p12: ASIAN_EEO, p13: NOT_VETERAN,
  },
  spacex: {
    p1: FIRST, p2: LAST, p3: maybe(/^jordan$/i), p4: EMAIL, p5: US, p6: PHONE, p7: CITY, p8: SKIP,
    p9: OSU, p10: BACHELOR, p11: CS, p12: LINKEDIN, p13: SKIP, p14: is(/^linkedin$/i), p15: null,
    p16: is(/^3\.6 out of 4\.0$/), p17: is(/not applicable/i), p18: is(/not applicable/i),
    p19: maybe(/did not take/i), p20: maybe(/did not take/i), p21: maybe(/^did not take/i),
    p22: is(/never held a clearance/i), p23: is(/^i have never worked for spacex/i), p24: YES,
    p25: is(/authorized to work in the united states for any employer/i), p26: is(/^\(a\) u\.s\. citizen/i), p27: null,
    p28: FEMALE, p29: NOT_HISPANIC, p30: NOT_VETERAN,
  },
  spotify: {
    p1: SKIP, p2: FULL, p3: EMAIL, p4: PHONE, p5: CITY, p6: ROOT, p7: LINKEDIN, p8: GITHUB, p9: SITE, p10: SITE,
    p11: null, p12: is(/^united states$/i), p13: YES, p14: NO, p15: FEMALE, p16: is(/^asian$/i), p17: NO,
    // The same question again, for other regions: same answer.
    p18: FEMALE, p19: FEMALE, p20: FEMALE, p21: maybe(/asian/i),
    p22: maybeSet(/^she\/her$/i), p23: null, p24: set(/^no$/i), p25: null,
  },
  substack: {
    p1: NO, p2: YES, p3: SKIP, p4: FULL, p5: EMAIL, p6: SKIP, p7: LINKEDIN, p8: SITE, p9: WRITE,
  },
  twitch: {
    p1: FIRST, p2: LAST, p3: EMAIL, p4: US, p5: PHONE, p6: CITY, p7: SKIP, p8: SKIP,
    p9: maybe(/ohio state/i), p10: maybe(/bachelor/i), p11: maybe(/computer (science|engineering)/i),
    p12: maybe(/^august$/i), p13: maybe(/^2022$/), p14: maybe(/^may$/i), p15: maybe(/^2026$/),
    p16: LINKEDIN, p17: SITE, p18: null, p19: null, p20: NO, p21: maybe(/^san francisco, ca$/i),
    p22: NO, p23: SKIP, p24: NO, p25: NO, p26: YES, p27: NO, p28: NO,
    p29: is(/united states/i), p30: NO, p31: is(/united states/i), p32: maybe(/130,?000|130k/i),
    p33: NO, p34: FEMALE, p35: NOT_HISPANIC, p36: NOT_VETERAN, p37: null,
  },
  zoox: {
    p1: SKIP, p2: FULL, p3: EMAIL, p4: PHONE, p5: CITY, p6: ROOT, p7: LINKEDIN, p8: SITE, p9: null,
    p10: is(/united states|^usa?\b|^u\.s\./i), p11: NO, p12: null, p13: FEMALE, p14: ASIAN_EEO,
    p15: is(/^i am not a veteran$/i), p16: maybeSet(/^she\/her$/i), p17: null, p18: set(/^linkedin$/i),
  },
  // Workday pages kept by the admin page capture (Dec 7), from workday.ts.
  // Refs are "<page>:<ref>". Job, degree and website rows, résumé and
  // skills aren't labelled; boxes Workday filled itself are left out.
  "wd-crowdstrike": {
    "1:p1": maybe(/linkedin/i), "1:p3": FIRST, "1:p4": LAST, "1:p5": ADDRESS, "1:p6": CITY, "1:p7": OHIO, "1:p8": ZIP,
    "1:p9": maybe(/^mobile$/i), "1:p11": PHONE, "1:p12": null, "1:p14": NO, "1:p13": null, "1:p15": null, "1:p16": null,
    "2:p10": LINKEDIN, "2:p11": null, "2:p12": null,
    "3:p1": WRITE, "3:p2": YES, "3:p3": NO, "3:p4": NO, "3:p5": is(/^yes, i acknowledge/i),
    "4:p1": maybe(/^no$/i),
    "5:p1": is(/^asian/i), "5:p2": FEMALE, "5:p3": WD_NOT_VETERAN, "5:p4": CHECKED,
  },
  "wd-expediagroup": {
    "1:p1": maybe(/job advert\/job board/i), "1:p3": FIRST, "1:p4": LAST, "1:p5": ADDRESS, "1:p6": CITY, "1:p7": OHIO, "1:p8": ZIP,
    "1:p11": PHONE, "1:p12": null, "1:p13": null,
    "2:p3": LINKEDIN,
    "3:p1": NO, "3:p2": NO, "3:p3": null, "3:p4": is(/^nationally$/i), "3:p5": CITY, "3:p6": is(/^(ohio|oh)$/i),
    "3:p7": maybe(/130,?000|130k/i), "3:p8": maybe(/(2|two) weeks/i), "3:p9": YES, "3:p10": NO, "3:p11": null, "3:p12": maybe(/^yes$/i),
    "4:p1": is(/^asian/i), "4:p2": FEMALE, "4:p3": WD_NOT_VETERAN, "4:p4": CHECKED,
    "5:p2": FULL, "5:p3": null, ...SIGNED("5"),
  },
  "wd-adobe": {
    "1:p2": is(/linkedin/i), "1:p3": FIRST, "1:p4": LAST, "1:p5": ADDRESS, "1:p6": null, "1:p7": CITY, "1:p8": OHIO, "1:p9": ZIP,
    "1:p10": EMAIL, "1:p14": PHONE, "1:p15": null, "1:p11": NO, "1:p16": null,
    "2:p17": LINKEDIN,
    "3:p1": YES, "3:p2": maybe(/^yes$/i), "3:p3": YES, "3:p4": YES, "3:p5": NO, "3:p6": set(/have not worked for adobe/i),
    "4:p1": WD_NOT_VETERAN, "4:p2": FEMALE, "4:p3": is(/^asian/i), "4:p4": CHECKED,
  },
  "wd-ebay": {
    "1:p6": is(/^linkedin$/i), "1:p7": FIRST, "1:p8": LAST, "1:p2": ADDRESS, "1:p3": CITY, "1:p4": OHIO, "1:p5": ZIP,
    "1:p11": PHONE, "1:p12": null,
    "2:p3": LINKEDIN,
    "3:p1": NO, "3:p2": maybe(/^no$/i), "3:p3": YES, "3:p4": NO, "3:p5": NO, "3:p6": is(/^(open to relocation|flexible with both)/i),
    "4:p1": FEMALE, "4:p2": is(/^asian/i), "4:p3": WD_NOT_VETERAN, "4:p4": CHECKED,
    "5:p2": FULL, "5:p3": null, ...SIGNED("5"),
  },
};
