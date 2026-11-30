import { useState } from "react";
import type { SendNeed } from "@pinkslip/core/api";
import { needControl } from "@pinkslip/core/send-facts";
import { Button, PickList, Text, TextField } from "../../ui";
import type { SendAsk } from "./useSendFlow";
import styles from "./SendQuestions.module.css";

type Answers = Record<string, string | string[]>;

const isAnswered = (value: string | string[] | undefined) => (Array.isArray(value) ? value.length > 0 : Boolean(value?.trim()));

/** One question's control: a field, or rows to pick from (apps/native/src/
 * features/redesign/sends/SendSheets.tsx, `NeedInput`). */
function Need({ need, value, onChange }: { need: SendNeed; value: string | string[] | undefined; onChange: (value: string | string[]) => void }) {
  const control = needControl(need);
  if (control.kind === "text") {
    return <TextField aria-label={need.label} multiline={control.multiline} maxLength={2000}
      value={typeof value === "string" ? value : ""} onChange={onChange} />;
  }
  const picked = Array.isArray(value) ? value : value ? [value] : [];
  return <PickList aria-label={need.label} options={control.options} multiple={control.multiple} search={control.search} value={picked}
    onChange={(next) => onChange(control.multiple ? next : next[0] ?? "")} />;
}

/**
 * What a stopped send asks, in the job pane above the posting (the app's
 * questions sheet, Paper "5.2 · Answering"): one control for each question,
 * then Send. Answers are kept for every later form, so a question is asked
 * once. Greenhouse's emailed code is one field in the same place.
 */
export function SendQuestions({ ask, company, dryRun, pending, codePending, codeFailed, onAnswer, onCode, onDontSend }: {
  ask: SendAsk;
  company: string;
  dryRun: boolean;
  pending: boolean;
  codePending: boolean;
  codeFailed: boolean;
  onAnswer: (sendId: string, answers: Answers) => void;
  onCode: (sendId: string, code: string) => void;
  /** Lets the application go instead. */
  onDontSend?: () => void;
}) {
  const [answers, setAnswers] = useState<Answers>({});
  const [code, setCode] = useState("");
  if (ask.kind === "code") {
    return <section className={styles.root} id="send-questions" aria-labelledby="send-asks-title">
      <div className={styles.heading}>
        <Text as="h2" weight="medium" id="send-asks-title">Enter the code Greenhouse emailed you</Text>
        <Text role="subhead" tone="ink-2">{`It went to ${ask.email ?? "your email"}. ${company}'s form is held open for it.`}</Text>
      </div>
      <TextField aria-label="Greenhouse's code" value={code} onChange={setCode} maxLength={16} invalid={codeFailed && !codePending}
        onSubmit={code.trim() ? () => onCode(ask.send.id, code.trim()) : undefined} />
      {codeFailed && !codePending && <Text role="footnote" tone="bad">That code didn't go in. Check it and try again.</Text>}
      <div className={styles.actions}>
        <Button variant="primary" disabled={!code.trim() || codePending} onClick={() => onCode(ask.send.id, code.trim())}>{codePending ? "Sending" : `Send to ${company}`}</Button>
        {onDontSend && <Button variant="plain" onClick={onDontSend}>Don't send</Button>}
      </div>
    </section>;
  }
  const ready = ask.needs.every((need) => isAnswered(answers[need.ref!]));
  return <section className={styles.root} id="send-questions" aria-labelledby="send-asks-title">
    <div className={styles.heading}>
      <Text as="h2" weight="medium" id="send-asks-title">{`${ask.needs.length} question${ask.needs.length === 1 ? "" : "s"} for ${company}'s form`}</Text>
    </div>
    {ask.needs.map((need, index) => <div key={need.ref} className={styles.need}>
      <Text weight="medium">{ask.needs.length > 1 ? `${index + 1} of ${ask.needs.length} · ${need.label}` : need.label}</Text>
      <Need need={need} value={answers[need.ref!]} onChange={(value) => setAnswers((current) => ({ ...current, [need.ref!]: value }))} />
    </div>)}
    <div className={styles.actions}>
      <Button variant="primary" disabled={!ready || pending} onClick={() => onAnswer(ask.send.id, answers)}>
        {pending ? "Sending" : dryRun ? "Check again" : `Send to ${company}`}
      </Button>
      {onDontSend && !dryRun && <Button variant="plain" onClick={onDontSend}>Don't send</Button>}
    </div>
  </section>;
}
