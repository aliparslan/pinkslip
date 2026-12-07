/** Route presentation belongs to the web shell, never to the component kit. */
export interface PageMetadata {
  title: string;
  /** `focus` drops the navigation (onboarding). */
  shell: "consumer" | "admin" | "focus";
  depth: number;
  root: "jobs" | "library" | "you" | null;
  /** `public` renders for everyone, including behind the access code (the
   * catalog is the API's public projection). `personal` needs a session and
   * shows the access gate when locked. `admin` also needs an admin. */
  access: "public" | "personal" | "admin";
  /** Shares the list-beside-job layout (features/split), full width on wide screens. */
  split?: boolean;
  /** The rail item this page marks as current on wide screens, for places
   * with no root of their own (the phone tab bar has only Jobs, Tracker and You). */
  rail?: "search" | "companies" | "profile" | "settings" | "help";
  /** Today and what opens beside it: marks Today's rail item, which has no root
   * of its own (the phone's tab bar has only Jobs, Tracker and You). */
  place?: "today";
  /** Brings its own Back in its toolbar, so the shell's phone bar stays out
   * (the Tracker's application page). */
  ownBack?: boolean;
  /** Pins its own action bar along the bottom on a phone, so the tab bar
   * steps aside, as the iPhone app's does on a job (TabBar's HIDES_BAR). */
  ownBar?: boolean;
}

export const pages = {
  // The landing page; people with a session are sent on to Jobs.
  "/": { title: "Pinkslip", shell: "focus", depth: 0, root: null, access: "public" },
  // Today and an application's page (owner, 2026-11-30): the rail's first place, after Search.
  "/today": { title: "Today", shell: "consumer", depth: 0, root: null, access: "personal", split: true, place: "today" },
  "/applications/$applicationId": { title: "Application", shell: "consumer", depth: 1, root: null, access: "personal", split: true, place: "today" },
  "/jobs": { title: "Jobs", shell: "consumer", depth: 0, root: "jobs", access: "public", split: true },
  "/search": { title: "Search", shell: "consumer", depth: 0, root: "jobs", access: "public", split: true, rail: "search" },
  "/jobs/$jobId": { title: "Job", shell: "consumer", depth: 1, root: "jobs", access: "public", split: true, ownBar: true },
  // A company's page (owner, 2026-12-07: the app's, for a desk), public so
  // search engines can read it.
  "/companies/$slug": { title: "Company", shell: "consumer", depth: 1, root: "jobs", access: "public", split: true },
  "/tailor/$jobId": { title: "Tailor resume", shell: "consumer", depth: 2, root: "jobs", access: "personal" },
  // Tracker as a table (owner, 2026-11-30): the whole window, no list beside a
  // job. `split` here only gives it the full-bleed main column.
  "/tracker": { title: "Tracker", shell: "consumer", depth: 0, root: "library", access: "personal", split: true },
  "/tracker/$applicationId": { title: "Application", shell: "consumer", depth: 1, root: "library", access: "personal", split: true, ownBack: true },
  "/library/saved": { title: "Saved", shell: "consumer", depth: 0, root: "library", access: "personal", split: true },
  "/library/applied": { title: "Applied", shell: "consumer", depth: 0, root: "library", access: "personal", split: true },
  "/you": { title: "You", shell: "consumer", depth: 0, root: "you", access: "personal" },
  "/you/feedback": { title: "Help and feedback", shell: "consumer", depth: 1, root: "you", access: "personal", split: true, rail: "help" },
  // The computer's split of You (owner, 2026-11-30): Companies and Profile
  // in the rail, Settings at its foot. Every one also works on a phone, whose
  // Back goes to You.
  "/companies": { title: "Companies", shell: "consumer", depth: 1, root: "you", access: "personal", split: true, rail: "companies" },
  "/profile/resume": { title: "Resume", shell: "consumer", depth: 1, root: "you", access: "personal", split: true, rail: "profile" },
  "/profile/answers": { title: "Application answers", shell: "consumer", depth: 1, root: "you", access: "personal", split: true, rail: "profile" },
  "/profile/tailoring": { title: "Tailoring", shell: "consumer", depth: 1, root: "you", access: "personal", split: true, rail: "profile" },
  "/settings/account": { title: "Account", shell: "consumer", depth: 1, root: "you", access: "personal", split: true, rail: "settings" },
  "/settings/preferences": { title: "Job preferences", shell: "consumer", depth: 1, root: "you", access: "personal", split: true, rail: "settings" },
  "/settings/alerts": { title: "Alerts", shell: "consumer", depth: 1, root: "you", access: "personal", split: true, rail: "settings" },
  "/settings/appearance": { title: "Appearance", shell: "consumer", depth: 1, root: "you", access: "public", split: true, rail: "settings" },
  "/settings/shortcuts": { title: "Keyboard shortcuts", shell: "consumer", depth: 1, root: "you", access: "public", split: true, rail: "settings" },
  "/admin": { split: true, title: "Manage", shell: "admin", depth: 1, root: "you", access: "admin" },
  "/admin/inbox": { split: true, title: "Inbox", shell: "admin", depth: 1, root: "you", access: "admin" },
  "/admin/sources": { split: true, title: "Sources", shell: "admin", depth: 1, root: "you", access: "admin" },
  "/admin/runs": { split: true, title: "Runs", shell: "admin", depth: 1, root: "you", access: "admin" },
  "/admin/jev": { split: true, title: "Jev", shell: "admin", depth: 1, root: "you", access: "admin" },
  "/welcome": { title: "Set up", shell: "focus", depth: 0, root: null, access: "personal" },
  "/about": { title: "About Pinkslip", shell: "consumer", depth: 0, root: null, access: "public" },
  "/privacy": { title: "Privacy policy", shell: "consumer", depth: 0, root: null, access: "public" },
  "/terms": { title: "Terms of use", shell: "consumer", depth: 0, root: null, access: "public" },
  "/support": { title: "Support", shell: "consumer", depth: 0, root: null, access: "public" },
  "/support/thanks": { title: "Thank you", shell: "consumer", depth: 0, root: null, access: "public" },
} as const satisfies Record<string, PageMetadata>;

export const libraryPages = ["/library/saved", "/library/applied"] as const;
export const adminPages = ["/admin", "/admin/inbox", "/admin/sources", "/admin/runs", "/admin/jev"] as const;
export type SectionPath = typeof libraryPages[number] | typeof adminPages[number];

export function pageHead(page: PageMetadata) {
  const title = page.shell === "admin" ? `Admin · ${page.title}`
    : page.root === "library" && page.title !== "Tracker" ? `Tracker · ${page.title}` : page.title;
  return { meta: [{ title: `${title} · Pinkslip` }] };
}

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption { page?: PageMetadata }
}
