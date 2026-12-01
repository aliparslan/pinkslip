import { useState } from "react";
import {
  CAREER_STAGE_OPTIONS, EDUCATION_OPTIONS, LOCATION_OPTIONS, MAX_YEARS_EXPERIENCE,
  type EducationPreference, type LocationId, type WorkAuthorization, type WorkMode,
} from "@pinkslip/domain/search-profile";
import { MultiToggleGroup } from "../../kit";
import { MultiSelect, Select, SettingsRow, Switch, TextField } from "../../ui";
import {
  hasNoLocationPreference, NO_ROLE_PREFERENCE, parseList, roleChips, rolesFromChips, visibleRoles,
  type Profile, type ProfilePatch,
} from "./profile";

export interface PreferenceRowProps {
  profile: Profile;
  onChange: (patch: ProfilePatch) => void;
}

const workModes: { value: WorkMode; label: string }[] = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

const authorizations: { value: WorkAuthorization; label: string }[] = [
  { value: "authorized", label: "Authorized to work in the US" },
  { value: "sponsorship", label: "I need sponsorship" },
  { value: "not_sure", label: "I’m not sure" },
];

/** A switch with its label on the left, the settings-row way. */
function SwitchRow({ label, checked, onCheckedChange }: { label: string; checked: boolean; onCheckedChange: (value: boolean) => void }) {
  return <SettingsRow label={label}><Switch label={label} checked={checked} onCheckedChange={onCheckedChange} /></SettingsRow>;
}

/** A comma-separated list, committed when the field loses focus. */
function ListInput({ label, value, placeholder, onCommit }: { label: string; value: string[]; placeholder: string; onCommit: (value: string[]) => void }) {
  const [text, setText] = useState(value.join(", "));
  return <SettingsRow label={label} detail="Optional" layout="stack">
    <TextField aria-label={label} look="compact" value={text} placeholder={placeholder} onChange={setText}
      onBlur={() => onCommit(parseList(text))} />
  </SettingsRow>;
}

export function RoleField({ profile, onChange }: PreferenceRowProps) {
  return <SettingsRow label="Roles" layout="stack">
    <MultiToggleGroup label="Roles" min={1} value={roleChips(profile)}
      onValueChange={(next) => { const patch = rolesFromChips(profile, next); if (patch) onChange(patch); }}
      options={[{ value: NO_ROLE_PREFERENCE, label: "No preference" }, ...visibleRoles.map((option) => ({ value: option.id, label: option.label }))]} />
  </SettingsRow>;
}

/** Extra title keywords: most people never need them, so they say Optional. */
export function TitleFields({ profile, onChange }: PreferenceRowProps) {
  return <>
    <ListInput label="Also include titles" value={profile.custom_titles} placeholder="Solutions Engineer, Developer Advocate"
      onCommit={(custom_titles) => onChange({ custom_titles })} />
    <ListInput label="Always exclude" value={profile.excluded_titles} placeholder="Sales, Recruiter"
      onCommit={(excluded_titles) => onChange({ excluded_titles })} />
  </>;
}

export function StageField({ profile, onChange }: PreferenceRowProps) {
  return <SettingsRow label="Career stage" layout="stack">
    <MultiToggleGroup label="Career stage" min={1} value={profile.target_levels}
      onValueChange={(target_levels) => onChange({ target_levels })}
      options={CAREER_STAGE_OPTIONS.map((option) => ({ value: option.id, label: option.label }))} />
  </SettingsRow>;
}

function YearsInput({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  return <SettingsRow label="Years of relevant experience" layout="field">
    <TextField aria-label="Years of relevant experience" look="compact" type="number" inputMode="numeric" value={text}
      onChange={(next) => {
        setText(next);
        const years = Number.parseInt(next, 10);
        if (Number.isFinite(years)) onCommit(Math.max(0, Math.min(40, years)));
      }}
      onBlur={() => setText(String(value))} />
  </SettingsRow>;
}

export function ExperienceFields({ profile, onChange }: PreferenceRowProps) {
  const requiring = [
    { value: "mine", label: "Up to my experience" },
    ...Array.from({ length: MAX_YEARS_EXPERIENCE + 1 }, (_, years) => ({
      value: String(years), label: years === 0 ? "No experience" : `Up to ${years} ${years === 1 ? "year" : "years"}`,
    })),
  ];
  return <>
    <YearsInput value={profile.years_experience} onCommit={(years_experience) => onChange({ years_experience })} />
    <SettingsRow label="Show jobs requiring">
      <Select label="Show jobs requiring" options={requiring} value={profile.max_required_years === null ? "mine" : String(profile.max_required_years)}
        onChange={(next) => onChange({ max_required_years: next === "mine" ? null : Number(next) })} />
    </SettingsRow>
    <SwitchRow label="Include jobs that don’t state experience" checked={profile.include_unspecified_experience}
      onCheckedChange={(include_unspecified_experience) => onChange({ include_unspecified_experience })} />
    <SettingsRow label="Highest completed education">
      <Select label="Highest completed education" value={profile.highest_education}
        options={EDUCATION_OPTIONS.map((option) => ({ value: option.id, label: option.label }))}
        onChange={(next) => onChange({ highest_education: next as EducationPreference })} />
    </SettingsRow>
    <SwitchRow label="Currently pursuing a PhD" checked={profile.doctoral_student}
      onCheckedChange={(doctoral_student) => onChange({ doctoral_student })} />
  </>;
}

export function WorkFields({ profile, onChange }: PreferenceRowProps) {
  const summary = profile.work_modes.length === workModes.length ? "Any"
    : workModes.filter((mode) => profile.work_modes.includes(mode.value)).map((mode) => mode.label).join(", ");
  return <>
    <SettingsRow label="US work authorization">
      <Select label="US work authorization" options={authorizations} value={profile.work_authorization}
        onChange={(work_authorization) => onChange({ work_authorization })} />
    </SettingsRow>
    <SettingsRow label="Work mode">
      <MultiSelect label="Work modes" options={workModes} value={profile.work_modes} summary={summary}
        onToggle={(mode, on) => {
          const next = workModes.map((option) => option.value)
            .filter((id) => (id === mode ? on : profile.work_modes.includes(id)));
          if (next.length > 0) onChange({ work_modes: next });
        }} />
    </SettingsRow>
  </>;
}

export function MetroField({ profile, onChange }: PreferenceRowProps) {
  const anywhere = hasNoLocationPreference(profile);
  return <SettingsRow label="Metros" layout="stack">
    <MultiToggleGroup label="Metros" min={1}
      value={anywhere ? [NO_ROLE_PREFERENCE] : profile.location_ids}
      onValueChange={(next) => {
        if (!anywhere && next.includes(NO_ROLE_PREFERENCE)) return onChange({ location_ids: [], relocation_willing: false });
        const location_ids = next.filter((id) => id !== NO_ROLE_PREFERENCE) as LocationId[];
        if (location_ids.length > 0) onChange({ location_ids, relocation_willing: false });
      }}
      options={[{ value: NO_ROLE_PREFERENCE, label: "Anywhere in the US" }, ...LOCATION_OPTIONS.map((option) => ({ value: option.id, label: option.label }))]} />
  </SettingsRow>;
}

export function OtherLocations({ profile, onChange }: PreferenceRowProps) {
  return <ListInput label="Other cities" value={profile.custom_locations} placeholder="Portland, Raleigh, Minneapolis"
    onCommit={(custom_locations) => onChange({ custom_locations })} />;
}
