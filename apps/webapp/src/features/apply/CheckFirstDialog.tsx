import { useEffect, useRef, type RefObject } from "react";
import { FileText, UserCircle } from "@phosphor-icons/react";
import type { ApplySend } from "@pinkslip/core/api";
import { splitResume } from "@pinkslip/core/send-facts";
import { useApplySend } from "@pinkslip/data";
import { BotMark, Button, Dialog, Disclosure } from "../../ui";
import styles from "./CheckFirstDialog.module.css";

/**
 * Check first's result beside the list (owner, 2026-12-06): a dialog that
 * grows out of the toolbar's apply button when the check finishes, and
 * again from Review and send. What Pinkslip drafted comes first and open,
 * since those are the answers a person can judge; what came from the
 * profile or the form itself is folded, last. The resume and the two
 * buttons share the foot; ⌘↵ sends.
 *
 * Read-only for now: a sent answer carries no reference to its field, so an
 * edit couldn't reach the run that sends. The pencil waits on that.
 */
export function CheckFirstDialog({ send: listed, company, title, open, onOpenChange, onSend, sending, from }: {
  send: ApplySend;
  company: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSend: () => void;
  sending: boolean;
  from: RefObject<HTMLElement | null>;
}) {
  // The list may carry less than the send's own page does.
  const send = useApplySend(listed.id).data ?? listed;
  const { resume, answers } = splitResume(send.sent);
  const drafted = answers.filter((answer) => answer.by === "jev");
  const mine = answers.filter((answer) => answer.by !== "jev");
  const go = useRef(onSend);
  go.current = onSend;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !sending) { event.preventDefault(); go.current(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, sending]);

  return <Dialog open={open} onOpenChange={onOpenChange} size="lg" from={from} title="Ready to send" subtitle={`${company} · ${title}`}>
    {drafted.length > 0 && <section className={styles.group} aria-labelledby="drafted-title">
      <h3 className={styles.groupHead} id="drafted-title">
        <BotMark size={16} weight="bold" />
        <span className={styles.groupName}>Drafted by Pinkslip</span>
        <span className={styles.groupCount}>{drafted.length}</span>
      </h3>
      <ul className={styles.answers}>
        {drafted.map((answer, index) => <li key={`${answer.label}-${index}`} className={styles.answer}>
          <span className={styles.question}>{answer.label}</span>
          <span className={styles.given}>{answer.value}</span>
        </li>)}
      </ul>
    </section>}
    {/* The kit's disclosure draws its own hairline above it. */}
    {mine.length > 0 && <section className={styles.fold} aria-label="From your profile">
      <Disclosure defaultOpen={drafted.length === 0} summary={<span className={styles.groupHead}>
        <UserCircle size={16} weight="bold" aria-hidden />
        <span className={styles.groupName}>From your profile</span>
        <span className={styles.groupCount}>{mine.length}</span>
      </span>}>
        <dl className={styles.mine}>
          {mine.map((answer, index) => <div key={`${answer.label}-${index}`} className={styles.mineRow}>
            <dt className={styles.mineField}>{answer.label}</dt>
            <dd className={styles.mineValue}>{answer.value}</dd>
          </div>)}
        </dl>
      </Disclosure>
    </section>}
    <footer className={styles.foot}>
      {resume && <span className={styles.file}><FileText size={16} aria-hidden /><span className={styles.fileName}>{resume.value}</span></span>}
      <Button size="small" variant="plain" onClick={() => onOpenChange(false)}>Not now</Button>
      <Button size="small" variant="primary" disabled={sending} onClick={onSend} aria-keyshortcuts="Meta+Enter">{`Send to ${company}`}</Button>
    </footer>
  </Dialog>;
}
