import { useNavigate } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ApplySend } from "@pinkslip/core/api";
import { liveBar, liveBarDone } from "@pinkslip/core/send-facts";
import { useAppliedJobs, useApplySends, useCompanies, useSession } from "@pinkslip/data";
import { LiveLine } from "../../ui";
import { useGettingCode } from "../apply/code-wait";
import styles from "./LiveSendsLine.module.css";

/** Done stays this long, then the line leaves on its own. */
const DONE_MS = 4_000;

interface Done {
  words: string;
  detail?: string;
  /** The one job that went, when it was one. */
  send?: ApplySend;
}

/**
 * The live bar for real sends, on the Jobs list's foot (the app's
 * `useLiveSends`, apps/native/src/features/redesign/sends/LiveSends.tsx,
 * without its motion): what's going and how far, the one job that needs you,
 * then how many went, for four seconds. Nothing when nothing is going.
 */
export function LiveSendsLine() {
  const navigate = useNavigate();
  const enabled = Boolean(useSession().data?.me?.features?.auto_apply_send_enabled);
  const sends = useApplySends(enabled);
  // Jobs applied to by hand: their stops leave the line.
  const appliedJobs = useAppliedJobs(enabled).data;
  const applied = useMemo(() => new Set((appliedJobs ?? []).map((job) => job.id)), [appliedJobs]);
  const gettingCode = useGettingCode(sends.data, enabled);
  const [now, setNow] = useState(() => Date.now());
  const facts = enabled ? liveBar(sends.data, now, applied, gettingCode) : null;

  // A send's company has no website of its own; the companies list has it, by name.
  const companies = useCompanies(enabled).data;
  const websites = useMemo(() => new Map((companies ?? []).map((company) => [company.name.trim().toLowerCase(), company.website])), [companies]);
  const domainOf = (company: string | null | undefined) => (company ? websites.get(company.trim().toLowerCase()) ?? null : null);

  // A stop that waits on you leaves after a while.
  useEffect(() => {
    if (!facts) return;
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(tick);
  }, [Boolean(facts)]);
  useEffect(() => setNow(Date.now()), [sends.dataUpdatedAt]);

  // When the run ends, the line says how many went, then goes.
  const run = useRef<Set<string>>(new Set());
  const [done, setDone] = useState<Done | null>(null);
  // Before paint, so the line doesn't blink out between its last send and done.
  useLayoutEffect(() => {
    if (facts) {
      for (const send of [facts.queue.now, ...facts.queue.next, ...facts.queue.sent]) if (send) run.current.add(send.job_id);
      setDone(null);
      return;
    }
    if (run.current.size === 0) return;
    const jobs = run.current;
    run.current = new Set();
    const newest = new Map<string, ApplySend>();
    for (const send of sends.data ?? []) if (!send.dry_run && jobs.has(send.job_id) && !newest.has(send.job_id)) newest.set(send.job_id, send);
    const sent = [...newest.values()].filter((send) => send.status === "submitted" || send.status === "unconfirmed");
    const words = liveBarDone(sent);
    setDone(words && { ...words, send: sent.length === 1 ? sent[0] : undefined });
  }, [facts === null, sends.dataUpdatedAt]);
  useEffect(() => {
    if (!done) return;
    const leave = setTimeout(() => setDone(null), DONE_MS);
    return () => clearTimeout(leave);
  }, [done]);

  const open = (jobId: string) => void navigate({ to: "/jobs/$jobId", params: { jobId }, search: {}, resetScroll: false });
  if (facts) {
    const { state, jobId } = facts;
    const company = state.company || undefined;
    const waiting = state.kind === "needs" && !state.group;
    return <div className={styles.root}>
      {state.kind === "sending"
        ? <LiveLine company={company} domain={domainOf(company)} share={state.share}
          words={`Applying to ${state.company}${state.count ? ` · ${state.count}` : ""}`}
          onPress={jobId ? () => open(jobId) : undefined} />
        : <LiveLine company={waiting ? company : undefined} domain={domainOf(company)} words={state.words} action={state.action}
          detail={state.detail} onPress={jobId ? () => open(jobId) : undefined} />}
    </div>;
  }
  if (done) {
    const jobId = done.send?.job_id;
    return <div className={styles.root}>
      <LiveLine company={done.send?.company ?? undefined} domain={domainOf(done.send?.company)} words={done.words} detail={done.detail}
        onPress={jobId ? () => open(jobId) : undefined} />
    </div>;
  }
  return null;
}
