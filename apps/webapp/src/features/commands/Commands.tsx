import { useNavigate, useMatches } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { CommandPalette } from "../../ui";
import { rememberedFeedSearch } from "../feed/criteria";
import { filtersOnly } from "../search/page-search";
import { installGlobalKeys, type GlobalKeyHandlers, type Place } from "../keys/global-keys";
import { commandGroups } from "./command-groups";
import { setPaletteOpen, togglePalette, usePaletteOpen } from "./palette-state";
import { useCommandSlot } from "./registry";

const roots = { jobs: "Jobs", library: "Tracker", you: "You" } as const;
const rails = { search: "Search", companies: "Companies", profile: "Profile", settings: "Settings", help: "Help and feedback" } as const;

/**
 * Mounted once at the root: the site-wide keys, and the ⌘K palette they
 * open. The palette is scoped to the picked jobs when some are picked, else
 * to the open job, else to where you are.
 */
export function Commands() {
  const navigate = useNavigate();
  const open = usePaletteOpen();
  const picked = useCommandSlot("picked");
  const tracker = useCommandSlot("tracker");
  const job = useCommandSlot("job");
  const page = useMatches({ select: (matches) => matches.at(-1)?.staticData?.page });

  const go = (place: Place) => {
    if (place === "jobs") return navigate({ to: "/jobs", search: rememberedFeedSearch() });
    // Today is another worker's route; an href needs no route tree entry of its own.
    if (place === "today") return navigate({ href: "/today" });
    const to = { tracker: "/tracker", companies: "/companies", profile: "/profile/resume", settings: "/settings/account" } as const;
    return navigate({ to: to[place] });
  };
  // Search is its own page, carrying Jobs' filters.
  const search = () => void navigate({ to: "/search", search: filtersOnly(rememberedFeedSearch()) });
  const shortcuts = () => void navigate({ to: "/settings/shortcuts" });

  const handlers = useRef<GlobalKeyHandlers>({ palette: togglePalette, go: () => undefined, shortcuts: () => undefined, search: () => undefined });
  handlers.current = { palette: togglePalette, go: (place) => void go(place), shortcuts, search };
  useEffect(() => installGlobalKeys(() => handlers.current), []);

  // The palette is built as it opens, from what the page offers then, and
  // keeps that list while it fades out (it flashed "Nothing matches").
  const built = useRef<ReturnType<typeof commandGroups>>([]);
  const groups = useMemo(() => {
    if (open) built.current = commandGroups({ go: (place) => void go(place), search, shortcuts, job, picked, tracker });
    return built.current;
    // The closures are remade every render; opening is the cue to take them.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- built when it opens; `go` `search` `shortcuts` `job` `picked` `tracker` are left out
  }, [open]);
  const crumb = tracker ? `${tracker.count} picked` : picked ? `${picked.count} jobs` : job ? job.company
    : page?.rail ? rails[page.rail] : page?.root ? roots[page.root] : page?.title ?? "Pinkslip";
  return <CommandPalette open={open} onOpenChange={setPaletteOpen} crumb={crumb} groups={groups} />;
}
