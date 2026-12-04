import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useSession } from "@pinkslip/data";
import { tailoringShown } from "../tailoring/shown";
import styles from "./SectionsLayout.module.css";

type Which = "settings" | "profile" | "admin";

interface Section {
  to: "/settings/account" | "/settings/preferences" | "/settings/alerts" | "/settings/appearance" | "/settings/shortcuts"
    | "/profile/resume" | "/profile/answers" | "/profile/tailoring"
    | "/admin" | "/admin/inbox" | "/admin/sources" | "/admin/runs" | "/admin/jev";
  label: string;
}

const settings: Section[] = [
  { to: "/settings/account", label: "Account" },
  { to: "/settings/preferences", label: "Job preferences" },
  { to: "/settings/alerts", label: "Alerts" },
  { to: "/settings/appearance", label: "Appearance" },
  { to: "/settings/shortcuts", label: "Shortcuts" },
];

// Manage (admins): the same frame as Settings, rather than the phone's tab row.
const admin: Section[] = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/inbox", label: "Inbox" },
  { to: "/admin/sources", label: "Sources" },
  { to: "/admin/runs", label: "Runs" },
  { to: "/admin/jev", label: "Jev" },
];

const titles: Record<Which, string> = { settings: "Settings", profile: "Profile", admin: "Manage" };

/**
 * Matter's settings layout (owner, 2026-11-30): the list pane is the
 * section's own menu under its title, the page opens beside it in a 640
 * column. Settings, Profile and Manage share it. Narrower than the split (1100) the
 * menu becomes a row above the page, from 900 where the rail has no You to
 * go back through; on a phone it is absent and You lists the same pages.
 *
 * The pages inside are the older ones; their own title is restyled here to
 * the desktop page title until each is rebuilt.
 */
export function SectionsLayout({ which }: { which: Which }) {
  const session = useSession();
  const pathname = useRouterState({ select: (state) => state.location.pathname }).replace(/\/$/, "");
  // Application answers is for people who have auto-apply, as on You.
  const profile: Section[] = [
    { to: "/profile/resume", label: "Resume" },
    ...(session.data?.me?.features?.auto_apply_enabled ? [{ to: "/profile/answers", label: "Application answers" } as const] : []),
    ...(tailoringShown ? [{ to: "/profile/tailoring", label: "Tailoring" } as const] : []),
  ];
  const sections = which === "settings" ? settings : which === "admin" ? admin : profile;

  return <div className={styles.root} data-which={which}>
    <nav className={styles.menu} aria-label={titles[which]}>
      <div className={styles.toolbar}><span className={styles.title}>{titles[which]}</span></div>
      <ul className={styles.list}>
        {sections.map((section) => <li key={section.to}>
          <Link to={section.to} className={styles.row} activeOptions={{ exact: true }} aria-current={pathname === section.to ? "page" : undefined}>{section.label}</Link>
        </li>)}
      </ul>
    </nav>
    <div className={styles.page}><Outlet /></div>
  </div>;
}
