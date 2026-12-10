import { chosenRoles, locationLabels, type FeedLocation, type FeedSearch } from "@pinkslip/core/feed-criteria";
import { CAREER_STAGE_OPTIONS, LOCATION_OPTIONS, ROLE_OPTIONS, roleLabel, type CareerStage, type RoleId } from "@pinkslip/domain/search-profile";
import { FilterChip, FilterChips, MenuChoice } from "../../ui";

const PAY_FLOORS = [100, 150, 200] as const;
const stageLabel = (id: string) => CAREER_STAGE_OPTIONS.find((option) => option.id === id)?.label.replace(/ \(.*\)$/, "") ?? id;
const roleTitle = (id: RoleId) => ROLE_OPTIONS.find((option) => option.id === id)?.label ?? id;

export interface QuickFiltersProps {
  search: FeedSearch;
  onSearchChange: (search: FeedSearch) => void;
  stages: readonly CareerStage[];
  roles: readonly RoleId[];
  defaults: readonly FeedLocation[];
  sends?: boolean;
  /** Following is open for this person: the last chip narrows to the
   * companies they follow (the app's Following chip, 2026-12-09). */
  following?: boolean;
}

type Change = Partial<Record<"stage" | "roles" | "loc" | "min" | "sends" | "following", FeedSearch[keyof FeedSearch] | undefined>>;

/**
 * The app's chips under Jobs' search (apps/native/src/features/redesign/
 * JobsFeed.tsx, `QuickFilters`): Level, Role, Location and Pay, each its own
 * menu. They narrow the saved search and never change it, so Level and Role
 * only offer what's in it. Level and Pay pick one; Role and Location pick
 * several, and their menus stay open. On the website a fifth chip, "Pinkslip
 * can send", shows only the jobs Pinkslip can send itself (owner,
 * 2026-11-13), and Following the companies you follow. Clear resets them
 * all.
 */
export function QuickFilters({ search, onSearchChange, stages, roles, defaults, sends, following }: QuickFiltersProps) {
  const update = (changes: Change) => {
    const next = { ...search, ...changes } as Record<string, unknown>;
    for (const [key, value] of Object.entries(changes)) if (value === undefined) Reflect.deleteProperty(next, key);
    onSearchChange(next as FeedSearch);
  };
  const level = search.stage && !search.stage.includes(",") ? search.stage : undefined;
  const chosen = search.loc && search.loc !== "all" ? search.loc.split(",") as FeedLocation[] : [];
  const places: FeedLocation[] = ["remote", ...(defaults.some((id) => id !== "remote") ? defaults.filter((id) => id !== "remote") : LOCATION_OPTIONS.map((option) => option.id))];
  const choosePlaces = (next: readonly FeedLocation[]) => update({ loc: next.length > 0 ? next.join(",") : undefined });
  const pickedRoles = chosenRoles(search);
  const chooseRoles = (next: readonly RoleId[]) => update({ roles: next.length > 0 ? next.join(",") : undefined });
  const toggle = <T,>(list: readonly T[], item: T) => (list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item]);
  const several = (names: string[], fallback: string) => (names.length === 0 ? fallback : `${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ""}`);
  const picked = Boolean(level) || pickedRoles.length > 0 || chosen.length > 0 || search.min !== undefined || Boolean(search.sends) || Boolean(search.following);

  return <FilterChips onClear={picked ? () => update({ stage: undefined, roles: undefined, loc: undefined, min: undefined, sends: undefined, following: undefined }) : undefined}>
    {stages.length > 1 && <FilterChip label={level ? stageLabel(level) : "Level"} selected={Boolean(level)}>
      <MenuChoice on={!level} onSelect={() => update({ stage: undefined })}>Any</MenuChoice>
      {stages.map((stage) => <MenuChoice key={stage} on={level === stage} onSelect={() => update({ stage })}>{stageLabel(stage)}</MenuChoice>)}
    </FilterChip>}
    {roles.length > 1 && <FilterChip label={several(pickedRoles.map(roleLabel), "Role")} selected={pickedRoles.length > 0}>
      <MenuChoice on={pickedRoles.length === 0} keepOpen onSelect={() => chooseRoles([])}>Any</MenuChoice>
      {roles.map((role) => <MenuChoice key={role} on={pickedRoles.includes(role)} keepOpen onSelect={() => chooseRoles(toggle(pickedRoles, role))}>{roleTitle(role)}</MenuChoice>)}
    </FilterChip>}
    <FilterChip label={several(chosen.map((id) => locationLabels[id]), "Location")} selected={chosen.length > 0}>
      <MenuChoice on={chosen.length === 0} keepOpen onSelect={() => choosePlaces([])}>Any</MenuChoice>
      {places.map((id) => <MenuChoice key={id} on={chosen.includes(id)} keepOpen onSelect={() => choosePlaces(toggle(chosen, id))}>{locationLabels[id]}</MenuChoice>)}
    </FilterChip>
    <FilterChip label={search.min === undefined ? "Pay" : `$${search.min}k+`} selected={search.min !== undefined}>
      <MenuChoice on={search.min === undefined} onSelect={() => update({ min: undefined })}>Any</MenuChoice>
      {PAY_FLOORS.map((min) => <MenuChoice key={min} on={search.min === min} onSelect={() => update({ min })}>${min}k+</MenuChoice>)}
    </FilterChip>
    {sends && <FilterChip label="Pinkslip can send" selected={Boolean(search.sends)}>
      <MenuChoice on={!search.sends} onSelect={() => update({ sends: undefined })}>Every job</MenuChoice>
      <MenuChoice on={Boolean(search.sends)} onSelect={() => update({ sends: 1 })}>Only ones Pinkslip can send</MenuChoice>
    </FilterChip>}
    {following && <FilterChip label="Following" selected={Boolean(search.following)}>
      <MenuChoice on={!search.following} onSelect={() => update({ following: undefined })}>Every company</MenuChoice>
      <MenuChoice on={Boolean(search.following)} onSelect={() => update({ following: 1 })}>Only companies I follow</MenuChoice>
    </FilterChip>}
  </FilterChips>;
}
