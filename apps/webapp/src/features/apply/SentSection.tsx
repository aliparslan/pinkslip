import { useState } from "react";
import { ArrowSquareOut, FileText } from "@phosphor-icons/react";
import type { ApplySend } from "@pinkslip/core/api";
import { answerSource, splitResume } from "@pinkslip/core/send-facts";
import { useApi, useApplySend } from "@pinkslip/data";
import { Button, Text } from "../../ui";
import styles from "./SentSection.module.css";

/** The answers shown before "All n answers" opens the rest. */
const FIRST_ANSWERS = 4;

type Shot = "form" | "confirmation";

interface ProofStep {
  label: string;
  when: string | null;
  /** The picture it opens. */
  shot?: Shot;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const dayAndTime = (iso: string) => `${new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time(iso)}`;

/** Proof as a quiet log, newest first: what confirmed it, then the send
 * itself, which opens the filled form as it went (the app's `proofSteps`). */
function proofSteps(send: ApplySend): ProofStep[] {
  const sentAt = send.finished_at ?? send.created_at;
  const sent: ProofStep = { label: "Sent by Pinkslip", when: dayAndTime(sentAt), shot: send.form_shot ? "form" : undefined };
  if (send.status === "submitted") {
    return [{ label: "Thank-you page", when: time(sentAt), shot: send.proof_shot ? "confirmation" : undefined }, sent];
  }
  return [{ label: `Waiting for ${send.company ?? "the company"}`, when: null }, sent];
}

/**
 * What Pinkslip sent, or after Check first what it would send, in the job
 * pane below the ticket (the app's `SentView`, apps/native/src/features/
 * redesign/sends/SentPage.tsx; Paper S5 and S6). Sent: the proof, the
 * resume, then each answer with its question small above it and a line
 * under the ones the person didn't give. Ready: the same without proof, and
 * Send to {company} below.
 */
export function SentSection({ send: listed, company, onSend, sending }: {
  /** The send as the list has it. */
  send: ApplySend;
  company: string;
  /** Check first's Send to {company}. */
  onSend?: () => void;
  sending?: boolean;
}) {
  const api = useApi();
  const [all, setAll] = useState(false);
  // The list may carry less than the send's own page does.
  const own = useApplySend(listed.id).data;
  const send = own ?? listed;
  const ready = send.status === "ready";
  const { resume, answers } = splitResume(send.sent);
  const shown = all ? answers : answers.slice(0, FIRST_ANSWERS);
  const shotUrl = (shot: Shot) => api.resolveUrl(`/apply/sends/${encodeURIComponent(send.id)}/shots/${shot}`);

  return <section className={styles.root} id="what-it-sent" aria-labelledby="what-it-sent-title">
    <Text as="h2" role="section" id="what-it-sent-title">{ready ? "Ready to send" : "What Pinkslip sent"}</Text>

    {!ready && <div className={styles.block}>
      <Text role="footnote" weight="medium" tone="ink-2">Proof</Text>
      <ol className={styles.proof}>
        {proofSteps(send).map((step, index) => <li key={step.label} className={styles.step} data-now={index === 0 || undefined}>
          <span className={styles.dot} aria-hidden />
          {step.shot
            ? <a className={styles.link} href={shotUrl(step.shot)} target="_blank" rel="noopener noreferrer">
              <span className={styles.label}>{step.label}</span>
              {step.when && <span className={styles.when}>{step.when}</span>}
              <ArrowSquareOut size={14} aria-hidden />
            </a>
            : <span className={styles.link}>
              <span className={styles.label}>{step.label}</span>
              {step.when && <span className={styles.when}>{step.when}</span>}
            </span>}
        </li>)}
      </ol>
    </div>}

    {resume && <div className={styles.block}>
      <Text role="footnote" weight="medium" tone="ink-2">Resume</Text>
      <p className={styles.file}><FileText size={20} aria-hidden /><span>{resume.value}</span></p>
    </div>}

    {answers.length > 0 && <div className={styles.block}>
      <Text role="footnote" weight="medium" tone="ink-2">Answers</Text>
      <ul className={styles.answers}>
        {shown.map((answer, index) => {
          const source = answerSource(answer, send.ats);
          return <li key={`${answer.label}-${index}`} className={styles.answer}>
            <Text role="footnote" tone="ink-3">{answer.label}</Text>
            <Text role="subhead">{answer.value}</Text>
            {source && <Text role="footnote" tone="ink-3">{source}</Text>}
          </li>;
        })}
      </ul>
      {!all && answers.length > FIRST_ANSWERS && <div className={styles.more}>
        <Button variant="text" onClick={() => setAll(true)}>{`All ${answers.length} answers`}</Button>
      </div>}
    </div>}

    {ready && onSend && <div className={styles.actions}>
      <Button variant="primary" disabled={sending} onClick={onSend}>{`Send to ${company}`}</Button>
    </div>}
  </section>;
}
