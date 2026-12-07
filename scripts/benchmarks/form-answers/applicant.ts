/**
 * The made-up applicant every model answers as, so nobody's real details
 * leave Pinkslip during the test, and every model gets the same facts.
 */
import { createEmptyResumeProfile, type ResumeProfile } from "../../../shared/resume-profile";
import type { ApplicationAnswerValue } from "../../../shared/application-form";
import type { WorkAuthorization } from "../../../shared/search-profile";

const empty = createEmptyResumeProfile();

export const PROFILE: ResumeProfile = {
  ...empty,
  contact: {
    name: "Jordan Lee",
    email: "jordan.lee.dev@example.com",
    phone: "6145550147",
    location: "Columbus, OH",
    linkedin: "linkedin.com/in/jordanlee-dev",
    github: "github.com/jordanlee-dev",
    website: "",
  },
  education: [{
    id: "osu",
    institution: "The Ohio State University",
    credentials: [{ id: "bs", degreeType: "bachelor", fieldsOfStudy: ["Computer Science and Engineering"] }],
    minors: ["Mathematics"],
    location: "Columbus, OH",
    startDate: "Aug 2022",
    endDate: "May 2026",
    gpa: "3.62",
  }],
  experience: [
    { id: "root", company: "Root Insurance", title: "Software Engineer", location: "Columbus, OH", startDate: "Jul 2026", endDate: "Present", bullets: ["Builds claims APIs in Go and TypeScript."] },
    { id: "coinbase", company: "Coinbase", title: "Software Engineer Intern", location: "Remote", startDate: "May 2025", endDate: "Aug 2025", bullets: ["Built a ledger reconciliation service in Go."] },
    { id: "ta", company: "The Ohio State University", title: "Undergraduate Teaching Assistant", location: "Columbus, OH", startDate: "Jan 2024", endDate: "May 2026", bullets: [] },
  ],
};

export const WORK_AUTHORIZATION: WorkAuthorization = "authorized";

/** What Jordan saved on the answers screen or gave on earlier forms, under
 * the keys the planner reads. */
export const SAVED: Record<string, ApplicationAnswerValue> = {
  work_authorization: "yes",
  sponsorship: "no",
  over_18: "yes",
  relocation: "yes",
  office_days: "5",
  start_date: "2027-01-04",
  notice_period: "2 weeks",
  graduation: "May 2026",
  salary: "$130,000",
  pronouns: "She/her",
  citizenship: "us_citizen",
  other_citizenship: "none",
  security_clearance: "none",
  government_official: "none",
  how_heard: "LinkedIn",
  address: "1840 N High St",
  city: "Columbus",
  postal_code: "43201",
  gender: "Female",
  hispanic: "no",
  race: "Asian",
  veteran: "I am not a protected veteran",
  disability: "No, I do not have a disability",
};

/** Everything Jordan would know about themself, for a model that answers the
 * whole page and for checking the right answers. */
export const APPLICANT_SHEET = `Applicant: Jordan Lee (she/her). Legal name Jordan Lee; no other preferred name.
Email jordan.lee.dev@example.com. Phone (614) 555-0147, United States (+1).
Home address: 1840 N High St, Columbus, OH 43201, United States. Born in the United States.
LinkedIn linkedin.com/in/jordanlee-dev. GitHub github.com/jordanlee-dev. No personal website.
Education: B.S. Computer Science and Engineering, minor in Mathematics, The Ohio State University, Aug 2022 to May 2026 (graduated), GPA 3.62.
Work: Software Engineer at Root Insurance, Columbus, OH, Jul 2026 to present (current employer). Software Engineer Intern at Coinbase, remote, May to Aug 2025. Undergraduate Teaching Assistant at Ohio State, Jan 2024 to May 2026. Has never worked for any other company.
US citizen only (no other citizenship or permanent residence). Authorized to work in the US; never needs visa sponsorship. Over 18.
No security clearance, but eligible to obtain one. Not a government official and no close relatives who are. No non-compete or other agreement that restricts her work. No relatives or friends at any of the companies applied to; no conflicts of interest. Never interviewed or applied at these companies before.
Willing to relocate, and to work onsite five days a week. Earliest start January 4, 2027 (two weeks' notice). Salary expectation $130,000.
Heard about the jobs on LinkedIn. Not referred by anyone.
Voluntary self-identification: Female, Asian, not Hispanic or Latino, not a protected veteran, no disability.
Never convicted of a crime. Has a driver's license. Does not want marketing texts or messages about other jobs.`;
