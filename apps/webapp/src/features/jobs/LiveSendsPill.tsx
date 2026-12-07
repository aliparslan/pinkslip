import { LivePill, type LivePillView } from "../../ui";
import { SPLIT_QUERY, useMediaQuery } from "../split/media";
import { useJobsOnScreen, useLiveSends, type LiveSends } from "./live-sends";
import styles from "./LiveSendsPill.module.css";

/** One send's pill, from the live bar's facts or the run's last words. */
function pillOf({ facts, done, domainOf }: LiveSends): { view: LivePillView; jobId: string | null } | null {
  if (facts) {
    const { state, jobId } = facts;
    if (state.kind === "needs") {
      return { jobId, view: { id: `needs-${jobId}`, mode: "needs", company: state.company || undefined, domain: domainOf(state.company),
        words: state.words, action: state.action, question: state.asked } };
    }
    const send = facts.queue.now;
    const key = send?.id ?? jobId;
    const base = { mode: "going" as const, company: state.company, domain: domainOf(state.company) };
    if (state.count === "Getting the code") return { jobId, view: { ...base, id: `code-${key}`, words: "Getting Greenhouse's code", share: 1 } };
    if (state.count === "Sending") return { jobId, view: { ...base, id: `sending-${key}`, words: `Sending to ${state.company}`, share: 1 } };
    const fields = send?.progress;
    if (fields) {
      return { jobId, view: { ...base, id: `applying-${key}`, words: `Applying to ${state.company}`,
        count: { value: Math.min(fields.filled, fields.of), of: fields.of }, share: state.share } };
    }
    return { jobId, view: { ...base, id: `opening-${key}`, words: `Opening ${state.company}'s form`, share: state.share } };
  }
  if (done) {
    const company = done.send?.company ?? undefined;
    return { jobId: done.send?.job_id ?? null, view: { id: "done", mode: "done", company, domain: domainOf(company), words: done.words, detail: done.detail } };
  }
  return null;
}

/**
 * The live pill at the foot of the window, for admins on desktop while the
 * website tries it out: one send at a time, on every page. It steps aside
 * on a page that already says how that send is going. Several sends stay
 * on the line at the foot of Jobs until their design is drawn.
 */
export function LiveSendsPill() {
  const live = useLiveSends();
  const desktop = useMediaQuery(SPLIT_QUERY);
  const onScreen = useJobsOnScreen();
  const pill = desktop && live.single ? pillOf(live) : null;
  const shown = pill && !(pill.jobId && onScreen.has(pill.jobId)) ? pill : null;
  const open = shown?.jobId ? () => live.open(shown.jobId!) : undefined;
  return <div className={styles.dock}>
    <LivePill view={shown?.view ?? null} onOpen={open} />
  </div>;
}
