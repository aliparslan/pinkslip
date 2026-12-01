import {
  ArrowSquareOut, ArrowUpRight, BookmarkSimple, Briefcase, Buildings, CalendarBlank, CircleHalf, Desktop, Export, GearSix, Keyboard,
  MagnifyingGlass, Moon, Path, Robot, Sun, ThumbsDown, Trash, UserCircle, X,
} from "@phosphor-icons/react";
import type { PaletteGroup, PaletteItem } from "../../ui";
import type { Place } from "../keys/global-keys";
import { setThemePreference } from "../theme/theme";
import type { JobCommands, PickedCommands, TrackerCommands } from "./registry";

export interface CommandContext {
  go: (place: Place) => void;
  search: () => void;
  shortcuts: () => void;
  job?: JobCommands;
  picked?: PickedCommands;
  tracker?: TrackerCommands;
}

const theme = (id: "light" | "dark" | "system", label: string, icon: PaletteItem["icon"]): PaletteItem =>
  ({ id: `theme-${id}`, label, icon, run: () => setThemePreference(id) });

/**
 * The palette's commands: what the open job or the picked jobs can do first,
 * then where to go. Each runs the function the page's own button calls.
 */
export function commandGroups({ go, search, shortcuts, job, picked, tracker }: CommandContext): PaletteGroup[] {
  const groups: PaletteGroup[] = [];

  if (tracker) {
    groups.push({ id: "tracker", items: [
      { id: "tracker-move", label: `Move ${tracker.count} to…`, icon: Path, page: { title: `Move ${tracker.count} to`, items: tracker.moveTo.map((stage) =>
        ({ id: `tracker-move-${stage.label}`, label: stage.label, icon: Path, run: stage.run })) } },
      { id: "tracker-remove", label: `Remove ${tracker.count}`, icon: Trash, run: tracker.remove },
      { id: "tracker-clear", label: "Clear the picks", icon: X, keys: ["Esc"], run: tracker.clear },
    ] });
  } else if (picked) {
    const items: PaletteItem[] = [];
    if (picked.apply) items.push({ id: "picked-apply", label: picked.apply.label, icon: Robot, keys: ["↩"], run: picked.apply.run });
    if (picked.save) items.push({ id: "picked-save", label: picked.save.label, icon: BookmarkSimple, run: picked.save.run });
    if (picked.notInterested) items.push({ id: "picked-hide", label: "Not interested", icon: ThumbsDown, run: picked.notInterested });
    items.push({ id: "picked-clear", label: "Clear the selection", icon: X, keys: ["Esc"], run: picked.clear });
    groups.push({ id: "picked", items });
  } else if (job) {
    const items: PaletteItem[] = [];
    if (job.apply) items.push({ id: "job-apply", label: "Apply", icon: ArrowSquareOut, keys: ["↩"], run: job.apply });
    if (job.save) items.push({ id: "job-save", label: job.save.label, icon: BookmarkSimple, keys: ["S"], run: job.save.run });
    if (job.notInterested) items.push({ id: "job-hide", label: "Not interested", icon: ThumbsDown, keys: ["H"], run: job.notInterested });
    if (job.openPosting) items.push({ id: "job-open", label: "Open the posting", icon: ArrowUpRight, keys: ["O"], run: job.openPosting });
    items.push({ id: "job-share", label: "Share", icon: Export, run: job.share });
    groups.push({ id: "job", items });
  }

  groups.push({ id: "go", items: [
    { id: "go-today", label: "Go to Today", icon: CalendarBlank, keys: ["G", "D"], run: () => go("today") },
    { id: "go-jobs", label: "Go to Jobs", icon: Briefcase, keys: ["G", "J"], run: () => go("jobs") },
    { id: "go-tracker", label: "Go to Tracker", icon: BookmarkSimple, keys: ["G", "T"], run: () => go("tracker") },
    { id: "go-companies", label: "Go to Companies", icon: Buildings, keys: ["G", "C"], run: () => go("companies") },
    { id: "go-profile", label: "Go to Profile", icon: UserCircle, keys: ["G", "P"], run: () => go("profile") },
    { id: "go-settings", label: "Go to Settings", icon: GearSix, keys: ["⌘", ","], run: () => go("settings") },
    { id: "search", label: "Search jobs", icon: MagnifyingGlass, keys: ["/"], run: search },
  ] });
  groups.push({ id: "site", items: [
    { id: "shortcuts", label: "Keyboard shortcuts", icon: Keyboard, keys: ["?"], run: shortcuts },
    { id: "theme", label: "Theme…", icon: CircleHalf, page: { title: "Theme", items: [
      theme("light", "Light", Sun), theme("dark", "Dark", Moon), theme("system", "System", Desktop),
    ] } },
  ] });
  return groups;
}
