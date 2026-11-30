import { useNavigate, useMatches } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { CommandPalette } from "../../ui";
import { rememberedFeedSearch } from "../feed/criteria";
import { setSearching } from "../feed/search-mode";
import { installGlobalKeys, type GlobalKeyHandlers, type Place } from "../keys/global-keys";
import { commandGroups } from "./command-groups";
import { setPaletteOpen, togglePalette, usePaletteOpen } from "./palette-state";
import { useCommandSlot } from "./registry";

const roots = { jobs: "Jobs", library: "Tracker", you: "You" } as const;
const rails = { companies: "Companies", profile: "Profile", settings: "Settings", help: "Help and feedback" } as const;

/**
 * Mounted once at the root: the site-wide keys, and the ⌘K palette they
 * open. The palette is scoped to the picked jobs when some are picked, else
 * to the open job, else to where you are.
 */
export function Commands() {
  const navigate = useNavigate();
  const open = usePaletteOpen();
  const picked = useCommandSlot("picked");
  const job = useCommandSlot("job");
  const page = useMatches({ select: (matches) => matches.at(-1)?.staticData?.page });

  const go = (place: Place) => {
    if (place === "jobs") return navigate({ to: "/", search: rememberedFeedSearch() });
    const to = { tracker: "/library/saved", companies: "/companies", profile: "/profile/resume", settings: "/settings/account" } as const;
    return navigate({ to: to[place] });
  };
  const onFeed = useMatches({ select: (matches) => matches.at(-1)?.routeId === "/_split/" });
  const search = () => {
    if (onFeed) setSearching(true);
    else void go("jobs").then(() => setSearching(true));
  };
  const shortcuts = () => void navigate({ to: "/settings/shortcuts" });

  const handlers = useRef<GlobalKeyHandlers>({ palette: togglePalette, go: () => undefined, shortcuts: () => undefined });
  handlers.current = { palette: togglePalette, go: (place) => void go(place), shortcuts };
  useEffect(() => installGlobalKeys(() => handlers.current), []);

  // The palette is built as it opens, from what the page offers then.
  const groups = useMemo(
    () => (open ? commandGroups({ go: (place) => void go(place), search, shortcuts, job, picked }) : []),
    // The closures are remade every render; opening is the cue to take them.
    [open],
  );
  const crumb = picked ? `${picked.count} jobs` : job ? job.company
    : page?.rail ? rails[page.rail] : page?.root ? roots[page.root] : page?.title ?? "Pinkslip";
  return <CommandPalette open={open} onOpenChange={setPaletteOpen} crumb={crumb} groups={groups} />;
}
