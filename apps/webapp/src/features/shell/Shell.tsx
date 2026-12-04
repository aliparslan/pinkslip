import { Link, useCanGoBack, useMatches, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { AppleLogo, BookmarkSimple, Briefcase, Buildings, CalendarBlank, CaretLeft, ChatCircleDots, GearSix, MagnifyingGlass, UserCircle, Wrench, type Icon as PhosphorIcon } from "@phosphor-icons/react";
import { useSession } from "@pinkslip/data";
import { IconButtonAnchor } from "../../kit";
import { Tooltip } from "../../ui";
import { installKeyboardMode } from "../keys/keyboard-mode";
import { adminPages, pages, type SectionPath } from "../navigation/pages";
import { backTarget, jobRoot } from "../navigation/back-target";
import { OfflineBanner } from "../states/OfflineBanner";
import { rememberedFeedSearch } from "../feed/criteria";
import { filtersOnly } from "../search/page-search";
import { useNeedsYouCount } from "../today/plan";
import { BrandMark } from "./BrandMark";
import styles from "./Shell.module.css";

interface Destination {
  label: string;
  to: "/today" | "/jobs" | "/tracker" | "/you" | "/companies" | "/profile/resume";
  /** Current when the page's root is this (Today, Jobs, Tracker, You). */
  root?: "jobs" | "library" | "you";
  /** Or when the page marks this rail item (pages.ts `rail`). */
  rail?: "companies" | "profile";
  /** Or when Today or what opens beside it is the page. */
  place?: "today";
  icon: PhosphorIcon;
  /** The tab bar and the rail differ (owner, 2026-11-30): You is a phone
   * tab; Companies and Profile are places on the computer's rail. */
  only?: "phone" | "wide";
  /** A rule follows, setting the places below apart from these. */
  rule?: boolean;
}

const destinations: Destination[] = [
  // Today is the rail's first place after Search (owner, 2026-11-30); the phone's tab bar gets it with the phone-size pass.
  { label: "Today", to: "/today", place: "today", icon: CalendarBlank, only: "wide" },
  { label: "Jobs", to: "/jobs", root: "jobs", icon: Briefcase },
  { label: "Tracker", to: "/tracker", root: "library", icon: BookmarkSimple, rule: true },
  { label: "You", to: "/you", root: "you", icon: UserCircle, only: "phone" },
  { label: "Companies", to: "/companies", rail: "companies", icon: Buildings, only: "wide" },
  { label: "Profile", to: "/profile/resume", rail: "profile", icon: UserCircle, only: "wide" },
];

function SectionLinks({ paths, pathname }: { paths: readonly SectionPath[]; pathname: string }) {
  return <ul className={styles.sections}>
    {paths.map((to) => <li key={to}><Link to={to} activeOptions={{ exact: true }}
      className={styles.sectionLink} aria-current={pathname.replace(/\/$/, "") === to ? "page" : undefined}
    >{pages[to].title}</Link></li>)}
  </ul>;
}

const APP_STORE_URL = "https://apps.apple.com/us/app/pinkslip-job-search-apply/id6775630865";

function FootLink({ to, label, icon: Glyph, current, shortcut }: {
  to: "/admin" | "/you/feedback" | "/settings/account"; label: string; icon: PhosphorIcon; current: boolean; shortcut?: string;
}) {
  return <li>
    <Tooltip content={label} shortcut={shortcut} side="right">
      <Link to={to} className={styles.destination} data-active={current || undefined} aria-current={current ? "page" : undefined}>
        <Glyph size={20} weight={current ? "fill" : "regular"} aria-hidden />
        <span className={styles.label}>{label}</span>
      </Link>
    </Tooltip>
  </li>;
}

/**
 * App frame. Wide screens get a narrow icon rail: the mark, then each
 * destination as an icon with its name in a tooltip (the name is also the
 * link's text, visually hidden there). Phones keep the bottom tab bar with
 * labels. You's sections live on the You screen; admin pages get a section
 * bar above the content at every width. Pages below a root get the current design's
 * screen bar: an icon-only Back and the centered title. Library's Saved and
 * Applied tabs and You's grouped list belong to those screens, not the shell.
 */
export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const location = useRouterState({ select: (state) => state.location });
  const page = useMatches({ select: (matches) => matches.at(-1)?.staticData.page });
  // A job opened from Tracker marks Tracker; one opened from the search marks Search.
  const origin = page?.root === "jobs" && page.depth > 0 ? jobRoot(location.search) : "/jobs";
  const root = origin.startsWith("/library") ? "library" : page?.root;
  const onToday = page?.place === "today" || origin === "/today";
  const needsYou = useNeedsYouCount().count;
  const searching = page?.rail === "search" || origin === "/search";
  const admin = page?.shell === "admin";
  const isAdmin = Boolean(useSession().data?.me?.is_admin);
  // Stepping the list by key hides hover and row actions (keyboard-mode.ts).
  useEffect(installKeyboardMode, []);
  const goBack = () => {
    if (canGoBack) router.history.back();
    else if (page) void router.navigate({ href: backTarget(page, location.pathname, location.search), replace: true });
  };

  // Onboarding brings its own frame and landmarks.
  if (page?.shell === "focus") return <><OfflineBanner />{children}</>;

  return <div className={styles.frame}>
    <a href="#main" className={styles.skip}>Skip to content</a>
    <nav aria-label="Main navigation" className={styles.navigation}>
      <Tooltip content="Pinkslip" side="right">
        <Link to="/" className={styles.brand} aria-label="Pinkslip home">
          {/* The app icon's drawing without its tile, 22 and centred in the
              toolbars' 48 as Matter's mark is. */}
          <BrandMark size={22} />
        </Link>
      </Tooltip>
      <ul className={styles.destinations}>
        {/* Search first, as Matter's rail has it (owner, 2026-11-29): its own
            page, with the filters Jobs has now. Wide screens only. */}
        <li className={styles.searchItem}>
          <Tooltip content="Search" shortcut="/" side="right">
            <Link to="/search" search={filtersOnly(rememberedFeedSearch())} className={styles.destination}
              data-active={searching || undefined} aria-current={searching ? "page" : undefined}>
              <MagnifyingGlass size={20} aria-hidden />
              <span className={styles.label}>Search</span>
            </Link>
          </Tooltip>
        </li>
        {destinations.map((destination) => {
          const active = destination.place ? onToday
            : destination.root
            ? root === destination.root && !((searching || onToday) && destination.root === "jobs")
            : page?.rail === destination.rail;
          const Glyph = destination.icon;
          // Today carries what needs you: a count on its icon, and in its name.
          const badge = destination.to === "/today" && needsYou > 0 ? needsYou : 0;
          const place = destination.only === "phone" ? styles.phoneItem : destination.only === "wide" ? styles.wideItem : "";
          return <li key={destination.to} className={destination.rule ? `${place} ${styles.ruled}` : place || undefined}>
            <Tooltip content={destination.label} side="right">
              <Link
                // /tracker is the Tracker task's route; the cast goes when it lands.
                to={destination.to}
                // Jobs returns to the filters it was left with.
                search={destination.to === "/jobs" ? rememberedFeedSearch() : undefined}
                className={styles.destination}
                data-active={active || undefined}
                aria-current={active ? "page" : undefined}
              >
                <Glyph size={20} weight={active ? "fill" : "regular"} aria-hidden />
                {badge > 0 && <span className={styles.badge} aria-hidden>{badge > 9 ? "9+" : badge}</span>}
                <span className={styles.label}>{badge > 0 ? `${destination.label}, ${badge} need you` : destination.label}</span>
              </Link>
            </Tooltip>
          </li>;
        })}
      </ul>
      {/* The rail's foot: Manage for admins, then Help and Settings. The tab
          bar has none of these; You lists them. */}
      <ul className={styles.foot}>
        {isAdmin ? <FootLink to="/admin" label="Manage" icon={Wrench} current={admin} /> : null}
        {/* The App Store page, as Matter's rail offers its iPhone app. */}
        <li>
          <Tooltip content="Get the iPhone app" side="right">
            <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className={styles.destination}>
              <AppleLogo size={20} aria-hidden />
              <span className={styles.label}>Get the iPhone app</span>
            </a>
          </Tooltip>
        </li>
        <FootLink to="/you/feedback" label="Help and feedback" icon={ChatCircleDots} current={page?.rail === "help"} />
        <FootLink to="/settings/account" label="Settings" icon={GearSix} shortcut="⌘," current={page?.rail === "settings"} />
      </ul>
    </nav>
    <main id="main" tabIndex={-1} className={styles.main} data-split={page?.split || undefined}>
      {/* The screen bar is inside the transition group so it moves with its
          page; outside it, the group animated from below the old page's top
          and looked like the content being pushed down. */}
      <div className={styles.content}>
      {page && page.depth > 0 && !page.ownBack && <header className={styles.screenNav}>
        <IconButtonAnchor icon={CaretLeft} label="Back" iconSize={22} tone="strong"
          href={backTarget(page, location.pathname, location.search)}
          onClick={(event) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            goBack();
          }} />
        <div className={styles.screenTitle} aria-hidden>{page.title}</div>
      </header>}
      {admin && <nav aria-label="Admin navigation" className={styles.sectionNav}>
        <SectionLinks paths={adminPages} pathname={location.pathname} />
      </nav>}
      <OfflineBanner />
      {children}
      </div>
    </main>
  </div>;
}
