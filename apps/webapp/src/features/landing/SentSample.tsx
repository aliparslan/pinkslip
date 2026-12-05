import { FileText } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Text, Ticket } from "../../ui";
import { useReveal } from "./useReveal";
import layout from "./Landing.module.css";
import styles from "./SentSample.module.css";

/*
 * Placeholder until the owner supplies a real send: "Northwind", the job,
 * the times, the file name and the answers are made up. Their shape is the
 * job pane's "What Pinkslip sent" (features/apply/SentSection.tsx): proof
 * newest first, the resume, then answers with a line under the ones the
 * person didn't give.
 */
const TICKET_ROWS = [
  [{ label: "Role", value: "Software Engineer" }, { label: "Level", value: "New grad" }],
  [{ label: "Location", value: "Chicago" }, { label: "Pay", value: "$120k–$145k" }],
];

const PROOF = [
  { label: "Thank-you page", when: "2:14 PM", now: true },
  { label: "Sent by Pinkslip", when: "Nov 24, 2:14 PM", now: false },
];

const ANSWERS = [
  { label: "Are you legally authorized to work in the United States?", value: "Yes" },
  { label: "Will you now or in the future need sponsorship?", value: "No" },
  { label: "How did you hear about this job?", value: "Company careers page", source: "Filled by Greenhouse from your resume" },
];

/** The sent record, drawn as the product draws it, under the job's ticket.
 * Scrolled to, it plays the app's signature moment: the ticket's stub tears
 * off (the app's Peel, ui/Ticket), then the record prints out beneath it. */
export function SentSample() {
  const [ref, shown] = useReveal<HTMLDivElement>(0.4);
  const [torn, setTorn] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setTorn(true), 500);
    return () => window.clearTimeout(timer);
  }, [shown]);
  return <div ref={ref} className={styles.root} data-shown={shown || undefined}>
    {/* Says it's an example, so a made-up record never passes for a real one. */}
    <div className={layout.toolbar}>
      <Text role="subhead" weight="medium">Northwind · Software Engineer</Text>
      <span className={styles.example}>Example</span>
    </div>
    <div className={styles.body}>
      <Ticket rows={TICKET_ROWS} stub="Posted 2d ago · Greenhouse" torn={torn} />
      <section className={styles.section} aria-labelledby="sample-sent">
        <Text as="h3" role="section" id="sample-sent">What Pinkslip sent</Text>

        <div className={styles.block}>
          <Text role="footnote" weight="medium" tone="ink-2">Proof</Text>
          <ol className={styles.proof}>
            {PROOF.map((step) => <li key={step.label} className={styles.step} data-now={step.now || undefined}>
              <span className={styles.dot} aria-hidden />
              <span className={styles.label}>{step.label}</span>
              <span className={styles.when}>{step.when}</span>
            </li>)}
          </ol>
        </div>

        <div className={styles.block}>
          <Text role="footnote" weight="medium" tone="ink-2">Resume</Text>
          <p className={styles.file}><FileText size={20} aria-hidden /><span>Alex_Morgan_Resume.pdf</span></p>
        </div>

        <div className={styles.block}>
          <Text role="footnote" weight="medium" tone="ink-2">Answers</Text>
          <ul className={styles.answers}>
            {ANSWERS.map((answer) => <li key={answer.label} className={styles.answer}>
              <Text role="footnote" tone="ink-2">{answer.label}</Text>
              <Text role="subhead">{answer.value}</Text>
              {answer.source && <Text role="footnote" tone="ink-2">{answer.source}</Text>}
            </li>)}
          </ul>
        </div>
      </section>
    </div>
  </div>;
}
