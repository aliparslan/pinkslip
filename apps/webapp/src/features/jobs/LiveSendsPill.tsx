import type { LiveRunSend, LiveRunStep } from "@pinkslip/core/send-facts";
import { LivePill, type LivePillSend, type LivePillView } from "../../ui";
import { SPLIT_QUERY, useMediaQuery } from "../split/media";
import { useJobsOnScreen, useLiveRun, type LiveRunFacts } from "./live-sends";
import styles from "./LiveSendsPill.module.css";

const RING: Record<LiveRunStep, LivePillSend["state"]> = {
  queued: "queued", opening: "going", applying: "going", sending: "going", fetching: "going", code: "going",
  stuck: "stuck", sent: "done", failed: "off",
};
const SAYS: Partial<Record<LiveRunStep, string>> = {
  queued: "Queued", opening: "Opening", sending: "Sending", fetching: "Sending", code: "Needs the code", sent: "Applied", failed: "Didn't send",
};

const company = (item: LiveRunSend) => item.send.company ?? "the company";
const questions = (item: LiveRunSend) => item.send.needs.length;

/** What a send that stopped asks of you, as one send's pill says it. */
function stop(item: LiveRunSend): Pick<LivePillView, "words" | "action" | "question"> {
  if (item.step === "code") return { words: `${company(item)} needs Greenhouse's code`, action: "Enter" };
  if (!item.answerable) return { words: `${company(item)} needs you`, action: "Finish" };
  return { words: `${company(item)} needs ${questions(item) === 1 ? "1 answer" : `${questions(item)} answers`}`, action: "Answer", question: item.asked };
}

/** The one running, as words: opening its form, applying, or sending. */
function going(item: LiveRunSend): Pick<LivePillView, "id" | "words"> {
  switch (item.step) {
    case "applying": return { id: `applying-${item.send.id}`, words: `Applying to ${company(item)}` };
    case "sending": return { id: `sending-${item.send.id}`, words: `Sending to ${company(item)}` };
    case "fetching": return { id: `code-${item.send.id}`, words: "Getting Greenhouse's code" };
    default: return { id: `opening-${item.send.id}`, words: `Opening ${company(item)}'s form` };
  }
}

function ringOf(item: LiveRunSend, domainOf: LiveRunFacts["domainOf"]): LivePillSend {
  const { send } = item;
  const name = company(item);
  const stuckSays = item.answerable ? (questions(item) === 1 ? "1 question" : `${questions(item)} questions`) : "Needs you";
  return {
    id: send.id, company: name, domain: domainOf(send.company), state: RING[item.step], share: item.share,
    says: item.step === "stuck" ? stuckSays : SAYS[item.step] ?? "",
    ...(item.step === "applying" && send.progress ? { count: { value: Math.min(send.progress.filled, send.progress.of), of: send.progress.of } } : {}),
    ...(item.step === "stuck" ? { question: item.asked ?? (item.answerable ? undefined : "Open the job to finish it.") } : {}),
  };
}

type Pill = { view: LivePillView; jobId: string | null; several: boolean };

/** The pill for the run, or for its last words once it ends. */
export function pillOf({ run, done, domainOf }: LiveRunFacts): Pill | null {
  if (run && run.length === 1) {
    const item = run[0]!;
    const base = { company: company(item), domain: domainOf(item.send.company), jobId: item.send.job_id };
    if (item.step === "code" || item.step === "stuck") {
      return { jobId: base.jobId, several: false, view: { id: `needs-${item.send.id}`, mode: "needs", company: base.company, domain: base.domain, ...stop(item) } };
    }
    const fields = item.step === "applying" ? item.send.progress : null;
    return { jobId: base.jobId, several: false, view: {
      ...going(item), mode: "going", company: base.company, domain: base.domain,
      share: item.step === "opening" || item.step === "queued" ? 0.04 : item.share,
      count: fields ? { value: Math.min(fields.filled, fields.of), of: fields.of } : null,
    } };
  }
  if (run) {
    const sends = run.map((item) => ringOf(item, domainOf));
    // A code expires, so it interrupts; questions wait until nothing is going.
    const code = run.find((item) => item.step === "code");
    if (code) return { jobId: code.send.job_id, several: true, view: { id: `needs-${code.send.id}`, mode: "needs", sends, focus: code.send.id, ...stop(code) } };
    const now = run.find((item) => item.step !== "queued" && RING[item.step] === "going") ?? run.find((item) => item.step === "queued");
    if (now) return { jobId: now.send.job_id, several: true, view: { ...going(now), mode: "going", sends, focus: now.send.id } };
    const stuck = run.filter((item) => item.step === "stuck");
    const first = stuck[0];
    if (!first) return null;
    const asks = stuck.length > 1
      // Answer opens the first of them, so it says which (owner, Dec 7).
      ? { words: `${stuck.length} have questions`, question: `${company(first)} is first.`, action: "Answer" }
      : first.answerable
        ? { words: `${company(first)} has a question`, question: first.asked, action: "Answer" }
        : { words: `${company(first)} needs you`, question: "Open the job to finish it.", action: "Finish" };
    return { jobId: first.send.job_id, several: true, view: { id: `needs-${stuck.length}`, mode: "needs", sends, focus: first.send.id, ...asks } };
  }
  if (!done) return null;
  const sent = done.items.filter((item) => item.step === "sent");
  // The owner's words for the end (Dec 7): shorter than the line's.
  if (done.items.length > 1) {
    return { jobId: null, several: true, view: { id: "done", mode: "done", sends: done.items.map((item) => ringOf(item, domainOf)),
      words: sent.length === 1 ? `Applied to ${company(sent[0]!)}` : `Applied to ${sent.length} jobs` } };
  }
  const only = sent[0];
  if (!only) return null;
  return { jobId: only.send.job_id, several: false, view: { id: "done", mode: "done", company: company(only), domain: domainOf(only.send.company), words: `Applied to ${company(only)}` } };
}

/**
 * The live pill at the foot of the window, for admins on desktop while the
 * website tries it out, on every page. One send steps aside on a page that
 * already says how it's going; several stay, as the overview.
 */
export function LiveSendsPill() {
  const live = useLiveRun();
  const desktop = useMediaQuery(SPLIT_QUERY);
  const onScreen = useJobsOnScreen();
  const pill = desktop ? pillOf(live) : null;
  const shown = pill && (pill.several || !(pill.jobId && onScreen.has(pill.jobId))) ? pill : null;
  const open = shown?.jobId ? () => live.open(shown.jobId!) : undefined;
  const jobOf = (sendId: string) => [...(live.run ?? []), ...(live.done?.items ?? [])].find((item) => item.send.id === sendId)?.send.job_id;
  return <div className={styles.dock}>
    <LivePill view={shown?.view ?? null} onOpen={open} onAction={open}
      onOpenSend={(sendId) => { const jobId = jobOf(sendId); if (jobId) live.open(jobId); }} />
  </div>;
}
