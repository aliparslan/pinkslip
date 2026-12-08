import { useId } from "react";
import {
  CAREER_STAGE_OPTIONS, LOCATION_OPTIONS,
  type LocationId, type WorkAuthorization, type WorkMode,
} from "@pinkslip/domain/search-profile";
import { Field, Menu, MenuChoice, MenuField, MultiToggleGroup, SelectInput, Stack, Text } from "../../ui";
import {
  hasNoLocationPreference, NO_ROLE_PREFERENCE, roleChips, rolesFromChips, visibleRoles,
  type Profile, type ProfilePatch,
} from "./profile";

export interface ProfileFieldProps {
  profile: Profile;
  onChange: (patch: ProfilePatch) => void;
}

const workModes: { id: WorkMode; label: string }[] = [
  { id: "remote", label: "Remote" },
  { id: "hybrid", label: "Hybrid" },
  { id: "onsite", label: "On-site" },
];

const authorizations: { id: WorkAuthorization; label: string }[] = [
  { id: "authorized", label: "Authorized to work in the US" },
  { id: "sponsorship", label: "I need sponsorship" },
  { id: "not_sure", label: "I’m not sure" },
];

/** A labelled group of chips; the label names the group for assistive tech. */
function ChipField({ label, children }: { label: string; children: React.ReactNode }) {
  return <Stack gap="2">
    <Text as="p" role="deskMenu" weight="medium" tone="ink-2">{label}</Text>
    {children}
  </Stack>;
}

export function RoleField({ profile, onChange }: ProfileFieldProps) {
  return <ChipField label="Roles">
    <MultiToggleGroup label="Roles" min={1} value={roleChips(profile)}
      onValueChange={(next) => { const patch = rolesFromChips(profile, next); if (patch) onChange(patch); }}
      options={[{ value: NO_ROLE_PREFERENCE, label: "No preference" }, ...visibleRoles.map((option) => ({ value: option.id, label: option.label }))]} />
  </ChipField>;
}

export function StageField({ profile, onChange }: ProfileFieldProps) {
  return <ChipField label="Career stage">
    <MultiToggleGroup label="Career stage" min={1} value={profile.target_levels}
      onValueChange={(target_levels) => onChange({ target_levels })}
      options={CAREER_STAGE_OPTIONS.map((option) => ({ value: option.id, label: option.label }))} />
  </ChipField>;
}

export function WorkFields({ profile, onChange }: ProfileFieldProps) {
  const workModeLabel = useId();
  const summary = profile.work_modes.length === workModes.length ? "Any"
    : workModes.filter((mode) => profile.work_modes.includes(mode.id)).map((mode) => mode.label).join(", ");
  return <Stack gap="4">
    <Field label="US work authorization">
      <SelectInput value={profile.work_authorization} onChange={(event) => onChange({ work_authorization: event.target.value as WorkAuthorization })}>
        {authorizations.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </SelectInput>
    </Field>
    <Stack gap="2">
      <Text as="p" role="deskMenu" id={workModeLabel} weight="medium" tone="ink-2">Work mode</Text>
      <Menu label="Work modes" fitTrigger trigger={<MenuField placeholder="Choose work modes" value={summary} labelledBy={workModeLabel} />}>
        {workModes.map((mode) => {
          const on = profile.work_modes.includes(mode.id);
          return <MenuChoice key={mode.id} on={on} keepOpen onSelect={() => {
            const next = workModes.map((option) => option.id)
              .filter((id) => (id === mode.id ? !on : profile.work_modes.includes(id)));
            if (next.length > 0) onChange({ work_modes: next });
          }}>{mode.label}</MenuChoice>;
        })}
      </Menu>
    </Stack>
  </Stack>;
}

export function MetroField({ profile, onChange }: ProfileFieldProps) {
  const anywhere = hasNoLocationPreference(profile);
  return <ChipField label="Metros">
    <MultiToggleGroup label="Metros" min={1}
      value={anywhere ? [NO_ROLE_PREFERENCE] : profile.location_ids}
      onValueChange={(next) => {
        if (!anywhere && next.includes(NO_ROLE_PREFERENCE)) return onChange({ location_ids: [], relocation_willing: false });
        const location_ids = next.filter((id) => id !== NO_ROLE_PREFERENCE) as LocationId[];
        if (location_ids.length > 0) onChange({ location_ids, relocation_willing: false });
      }}
      options={[{ value: NO_ROLE_PREFERENCE, label: "Anywhere in the US" }, ...LOCATION_OPTIONS.map((option) => ({ value: option.id, label: option.label }))]} />
  </ChipField>;
}

