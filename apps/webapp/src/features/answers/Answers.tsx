import { useRef, useState } from "react";
import { ClipboardText, Trash, X } from "@phosphor-icons/react";
import type { ApplicationAnswerValue, SavedApplicationAnswer } from "@pinkslip/core/api";
import { formatResumeDate, monthInputValue } from "@pinkslip/core/resume-fields";
import {
  answersByTopic, CITIZENSHIP_OPTIONS, CLEARANCE_OPTIONS, effectiveAuthorization, GOVERNMENT_OPTIONS, isCommonQuestionKey, NO_OTHER_CITIZENSHIP, PRONOUN_OPTIONS,
  staleAuthorizationKeys,
} from "@pinkslip/domain/application-answers";
import { chosenWorkAuthorization, type WorkAuthorization } from "@pinkslip/domain/search-profile";
import {
  useAnswers, useDeleteAnswer, usePreferences, useResumeProfile, useSession, useSetAnswer, useUpdatePreferences,
} from "@pinkslip/data";
import {
  Button, DateField, EmptyNote, IconButton, SettingsGroup, SettingsPage, SettingsRow, TextField, toast, ToggleGroup, UNDO_TOAST_DURATION,
} from "../../ui";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Answers.module.css";

const HYBRID_DAYS = ["1", "2", "3", "4"] as const;
/** A topic longer than this shows this many, then Show all. */
const TOPIC_PREVIEW = 5;
const optionsOf = (options: Record<string, string>) => Object.entries(options).map(([value, label]) => ({ value, label }));
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function display(value: ApplicationAnswerValue): string {
  if (Array.isArray(value)) return value.join(", ");
  if (value === "yes") return "Yes";
  if (value === "no") return "No";
  if (value === "decline") return "Prefer not to say";
  return value;
}

function samePronoun(value: string, option: string): boolean {
  const words = (input: string) => input.toLowerCase().replace(/[^a-z]+/g, " ").trim();
  return value !== "" && (words(value) === words(option) || words(value).startsWith(`${words(option)} `));
}

/** The answer bank (`AnswersSection.svelte`): common questions answered up
 * front, then everything remembered from past applications. Each change
 * saves on its own; tapping a chosen chip again un-answers it. Sponsorship
 * is the work authorization in job preferences, not a second copy. Part of
 * auto-apply, so it shows only where that feature is on. */
export function Answers() {
  const session = useSession();
  if (!session.data?.me?.features?.auto_apply_enabled) {
    return <SettingsPage title="Application answers">
      <EmptyNote icon={ClipboardText} title="Coming soon" message="Answers you give once will fill in every application." />
    </SettingsPage>;
  }
  return <AnswerBank />;
}

function AnswerBank() {
  const answers = useAnswers();
  const preferences = usePreferences();
  const resume = useResumeProfile();
  const setAnswer = useSetAnswer();
  const deleteAnswer = useDeleteAnswer();
  const updatePreferences = useUpdatePreferences();
  const [hybridOpen, setHybridOpen] = useState(false);
  const [pronounOther, setPronounOther] = useState(false);
  const [countriesOpen, setCountriesOpen] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);

  if (answers.isPending) return <PageLoading label="Loading answers" />;
  if (answers.isError) {
    return <SettingsPage title="Application answers">
      <InlineFailure title="Answers didn't load" onRetry={() => void answers.refetch()} retrying={answers.isFetching} />
    </SettingsPage>;
  }

  const bank = answers.data;
  const text = (key: string) => {
    const value = bank.find((answer) => answer.key === key)?.value;
    return typeof value === "string" ? value : "";
  };
  const failed = () => toast.error("Couldn't save that answer. Try again.");
  const save = (key: string, value: ApplicationAnswerValue, label?: string, index?: number) =>
    setAnswer.mutate({ key, value, label, index }, { onError: failed });
  const clear = (key: string) => deleteAnswer.mutate(key, { onError: failed });
  const commitText = (key: string, raw: string) => {
    const value = raw.trim();
    if (value === text(key)) return;
    if (value) save(key, value);
    else clear(key);
  };

  const profile = preferences.data?.search_profile;
  // The default ("authorized") isn't an answer until the person gives one.
  const chosen = profile ? chosenWorkAuthorization(profile) : null;
  const answered = chosen !== null || bank.some((answer) => answer.key === "sponsorship");
  const sponsorship = profile && answered ? effectiveAuthorization(profile.work_authorization, bank) : undefined;
  const chooseSponsorship = (choice: WorkAuthorization) => {
    if (profile && profile.work_authorization !== choice) {
      updatePreferences.mutate({ search_profile: { ...profile, work_authorization: choice } }, { onError: failed });
    } else if (chosen === null) {
      // Picking the default changes no preference, so the answer is kept.
      save("sponsorship", choice === "sponsorship" ? "yes" : "no");
    }
    // A saved answer outranks job preferences, so one that disagrees goes.
    for (const key of staleAuthorizationKeys(choice, bank)) clear(key);
  };

  const officeDays = text("office_days");
  const hybrid = hybridOpen || (HYBRID_DAYS as readonly string[]).includes(officeDays);
  const office = hybrid ? "hybrid" : officeDays === "0" ? "remote" : officeDays === "5" ? "onsite" : undefined;
  const startDate = text("start_date");
  const graduation = monthInputValue(text("graduation") || resume.data?.data.education[0]?.endDate.trim() || "");
  const pronouns = text("pronouns");
  const pronounPreset = PRONOUN_OPTIONS.find((option) => samePronoun(pronouns, option));
  const showPronounInput = pronounOther || (pronouns !== "" && !pronounPreset);
  const remembered = bank.filter((answer) => !isCommonQuestionKey(answer.key) && answer.key !== "sponsorship");

  const remove = (answer: SavedApplicationAnswer) => {
    const index = bank.findIndex((candidate) => candidate.key === answer.key);
    if (editing === answer.key) setEditing(null);
    clear(answer.key);
    toast.show({
      message: "Answer deleted", duration: UNDO_TOAST_DURATION,
      action: { label: "Undo", run: () => save(answer.key, answer.value, answer.label, index) },
    });
  };

  return <SettingsPage title="Application answers">
    <SettingsGroup title="Common questions">
      <Question label="Visa sponsorship">
        <ToggleGroup label="Visa sponsorship" value={sponsorship} onValueChange={chooseSponsorship}
          options={[{ value: "authorized", label: "Not needed" }, { value: "sponsorship", label: "Needed" }, { value: "not_sure", label: "Not sure" }]} />
      </Question>
      <ChoiceQuestion label="Citizenship" value={text("citizenship")} options={CITIZENSHIP_OPTIONS}
        onChoose={(value) => save("citizenship", value)} onClear={() => clear("citizenship")} />
      <Question label="Other citizenships">
        <ToggleGroup label="Other citizenships"
          value={text("other_citizenship") === NO_OTHER_CITIZENSHIP ? "none" : countriesOpen || text("other_citizenship") ? "other" : undefined}
          onValueChange={(choice) => {
            if (choice === "other") { setCountriesOpen(true); return; }
            setCountriesOpen(false);
            save("other_citizenship", NO_OTHER_CITIZENSHIP);
          }}
          onClear={() => { setCountriesOpen(false); clear("other_citizenship"); }}
          options={[{ value: "none", label: "None" }, { value: "other", label: "Other countries" }]} />
        {(countriesOpen || (text("other_citizenship") && text("other_citizenship") !== NO_OTHER_CITIZENSHIP)) &&
          <CommitText label="Countries" value={text("other_citizenship") === NO_OTHER_CITIZENSHIP ? "" : text("other_citizenship")} maxLength={120}
            placeholder="Canada" onCommit={(raw) => commitText("other_citizenship", raw)} />}
      </Question>
      <ChoiceQuestion label="Security clearance" value={text("security_clearance")} options={CLEARANCE_OPTIONS}
        onChoose={(value) => save("security_clearance", value)} onClear={() => clear("security_clearance")} />
      <ChoiceQuestion label="Government official" value={text("government_official")} options={GOVERNMENT_OPTIONS}
        onChoose={(value) => save("government_official", value)} onClear={() => clear("government_official")} />
      <Question label="Days in an office">
        <ToggleGroup label="Days in an office" value={office}
          onValueChange={(choice) => {
            if (choice === "hybrid") { setHybridOpen(true); return; }
            setHybridOpen(false);
            save("office_days", choice === "remote" ? "0" : "5");
          }}
          onClear={() => { setHybridOpen(false); clear("office_days"); }}
          options={[{ value: "remote", label: "Remote only" }, { value: "hybrid", label: "Hybrid" }, { value: "onsite", label: "Fully onsite" }]} />
        {hybrid && <ToggleGroup label="Most days a week in an office"
          value={(HYBRID_DAYS as readonly string[]).includes(officeDays) ? officeDays as typeof HYBRID_DAYS[number] : undefined}
          onValueChange={(days) => { setHybridOpen(false); save("office_days", days); }}
          onClear={() => clear("office_days")}
          options={HYBRID_DAYS.map((days) => ({ value: days, label: days === "1" ? "Up to 1 day" : `Up to ${days} days` }))} />}
      </Question>
      <Question label="Open to relocation">
        <ToggleGroup label="Open to relocation" value={text("relocation") === "yes" || text("relocation") === "no" ? text("relocation") as "yes" | "no" : undefined}
          onValueChange={(value) => save("relocation", value)} onClear={() => clear("relocation")}
          options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
      </Question>
      <SettingsRow label="Earliest start" layout="field">
        {startDate && !ISO_DATE.test(startDate)
          ? <CommitText key={startDate} label="Earliest start" value={startDate} maxLength={60} onCommit={(raw) => commitText("start_date", raw)} />
          : <DateField aria-label="Earliest start" value={startDate} placeholder="Add a date" onChange={(value) => commitText("start_date", value)} />}
      </SettingsRow>
      <SettingsRow label="Graduation" layout="field">
        <DateField month aria-label="Graduation" value={graduation} placeholder="Add a month"
          onChange={(value) => commitText("graduation", value ? formatResumeDate(value) : "")} />
      </SettingsRow>
      <SettingsRow label="Salary expectation" layout="field">
        <CommitText key={text("salary")} label="Salary expectation" value={text("salary")} maxLength={120} placeholder="$120,000"
          onCommit={(raw) => commitText("salary", raw)} />
      </SettingsRow>
      <Question label="Pronouns">
        <ToggleGroup label="Pronouns" value={showPronounInput ? "other" : pronounPreset}
          onValueChange={(choice) => {
            if (choice === "other") {
              setPronounOther(true);
              if (pronounPreset) clear("pronouns");
              return;
            }
            setPronounOther(false);
            save("pronouns", choice);
          }}
          onClear={() => { setPronounOther(false); clear("pronouns"); }}
          options={[...PRONOUN_OPTIONS.map((option) => ({ value: option, label: option })), { value: "other" as const, label: "Other" }]} />
        {showPronounInput && <CommitText label="Your pronouns" value={pronounPreset ? "" : pronouns} maxLength={40}
          onCommit={(raw) => commitText("pronouns", raw)} />}
      </Question>
    </SettingsGroup>

    {remembered.length === 0 && <SettingsGroup title="Remembered">
      <SettingsRow label="Answers from your applications show up here." />
    </SettingsGroup>}
    {answersByTopic(remembered).map(({ topic, answers: asked }) => {
      const all = expanded.has(topic) || asked.length <= TOPIC_PREVIEW + 1;
      return <SettingsGroup key={topic} title={topic} list
        action={all ? undefined : <Button size="small" onClick={() => setExpanded((now) => new Set(now).add(topic))}>{`Show all ${asked.length}`}</Button>}>
      {(all ? asked : asked.slice(0, TOPIC_PREVIEW)).map((answer) => <SettingsRow key={answer.key} as="li" label={answer.label || "Untitled question"}
        detail={editing === answer.key ? undefined : truncate(display(answer.value))}
        below={editing === answer.key
          ? <AnswerEditor answer={answer} onSave={(value) => save(answer.key, value)} onDone={() => setEditing(null)} />
          : undefined}>
        <Button size="small" aria-label={`${editing === answer.key ? "Close" : "Edit"} answer to ${answer.label || "this question"}`}
          onClick={() => setEditing(editing === answer.key ? null : answer.key)}>{editing === answer.key ? "Done" : "Edit"}</Button>
        <IconButton look="quiet" icon={Trash} label={`Delete answer to ${answer.label || "this question"}`} onClick={() => remove(answer)} />
      </SettingsRow>)}
      </SettingsGroup>;
    })}
  </SettingsPage>;
}

const truncate = (value: string) => (value.length > 140 ? `${value.slice(0, 140)}…` : value);

function Question({ label, children }: { label: string; children: React.ReactNode }) {
  return <SettingsRow label={label} layout="stack"><div className={styles.stack}>{children}</div></SettingsRow>;
}

/** A fact with fixed choices; tapping the chosen chip again un-answers it. */
function ChoiceQuestion({ label, value, options, onChoose, onClear }: {
  label: string; value: string; options: Record<string, string>; onChoose: (value: string) => void; onClear: () => void;
}) {
  return <Question label={label}>
    <ToggleGroup label={label} value={value in options ? value : undefined} onValueChange={onChoose} onClear={onClear} options={optionsOf(options)} />
  </Question>;
}

function CommitText({ label, value, placeholder, maxLength, onCommit }: {
  label: string; value: string; placeholder?: string; maxLength: number; onCommit: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  return <TextField aria-label={label} look="compact" value={text} placeholder={placeholder} maxLength={maxLength}
    onChange={setText} onBlur={() => onCommit(text)} />;
}

function AnswerEditor({ answer, onSave, onDone }: { answer: SavedApplicationAnswer; onSave: (value: ApplicationAnswerValue) => void; onDone: () => void }) {
  const { value } = answer;
  if (value === "yes" || value === "no") {
    return <ToggleGroup label={answer.label || "Answer"} value={value} onValueChange={(next) => { onSave(next); onDone(); }}
      options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />;
  }
  if (Array.isArray(value)) {
    return <div className={styles.chips}>
      {value.map((item) => <Button key={item} size="small" icon={X} aria-label={`Remove ${item}`}
        onClick={() => onSave(value.filter((candidate) => candidate !== item))}>{item}</Button>)}
    </div>;
  }
  return <TextEditor answer={answer} value={value} onSave={onSave} onDone={onDone} />;
}

function TextEditor({ answer, value, onSave, onDone }: { answer: SavedApplicationAnswer; value: string; onSave: (value: ApplicationAnswerValue) => void; onDone: () => void }) {
  const long = value.length > 80 || value.includes("\n");
  const [text, setText] = useState(value === "decline" ? "" : value);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const commit = () => { const next = text.trim(); if (next && next !== value) onSave(next); };
  return <TextField ref={field} aria-label={answer.label || "Answer"} look="compact" multiline={long} autoFocus maxLength={10000}
    value={text} placeholder={value === "decline" ? "Prefer not to say" : undefined} onChange={setText} onBlur={commit}
    onSubmit={long ? undefined : () => { field.current?.blur(); onDone(); }} />;
}
