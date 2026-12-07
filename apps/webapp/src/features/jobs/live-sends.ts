import { useNavigate } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ApplySend } from "@pinkslip/core/api";
import { liveBar, liveBarDone, type LiveBarFacts } from "@pinkslip/core/send-facts";
import { useAppliedJobs, useApplySends, useCompanies, useSession } from "@pinkslip/data";
import { useGettingCode } from "../apply/code-wait";

/** How long the run's last words stay once it ends. */
const DONE_MS = 4_000;

export interface LiveDone {
  words: string;
  detail?: string;
  send?: ApplySend;
  /** The run that ended held one send. */
  single: boolean;
}

export interface LiveSends {
  facts: LiveBarFacts | null;
  done: LiveDone | null;
  /** The run, going or just ended, holds one send. */
  single: boolean;
  domainOf: (company: string | null | undefined) => string | null;
  open: (jobId: string) => void;
}

/** What the live line and the live pill say: the run from `liveBar`, and
 * once it ends, `liveBarDone`'s words for a few seconds. */
export function useLiveSends(): LiveSends {
  const navigate = useNavigate();
  const enabled = Boolean(useSession().data?.me?.features?.auto_apply_send_enabled);
  const sends = useApplySends(enabled);
  const appliedJobs = useAppliedJobs(enabled).data;
  const applied = useMemo(() => new Set((appliedJobs ?? []).map((job) => job.id)), [appliedJobs]);
  const gettingCode = useGettingCode(sends.data, enabled);
  const [now, setNow] = useState(() => Date.now());
  const facts = enabled ? liveBar(sends.data, now, applied, gettingCode) : null;

  const companies = useCompanies(enabled).data;
  const websites = useMemo(() => new Map((companies ?? []).map((company) => [company.name.trim().toLowerCase(), company.website])), [companies]);
  const domainOf = (company: string | null | undefined) => (company ? websites.get(company.trim().toLowerCase()) ?? null : null);

  useEffect(() => {
    if (!facts) return;
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(tick);
  }, [Boolean(facts)]);
  useEffect(() => setNow(Date.now()), [sends.dataUpdatedAt]);

  const run = useRef<Set<string>>(new Set());
  const [done, setDone] = useState<LiveDone | null>(null);
  useLayoutEffect(() => {
    if (facts) {
      for (const send of [facts.queue.now, ...facts.queue.next, ...facts.queue.sent]) if (send) run.current.add(send.job_id);
      if (facts.jobId) run.current.add(facts.jobId);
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
    setDone(words && { ...words, send: sent.length === 1 ? sent[0] : undefined, single: jobs.size === 1 });
  }, [facts === null, sends.dataUpdatedAt]);
  useEffect(() => {
    if (!done) return;
    const leave = setTimeout(() => setDone(null), DONE_MS);
    return () => clearTimeout(leave);
  }, [done]);

  const open = (jobId: string) => void navigate({ to: "/jobs/$jobId", params: { jobId }, search: {}, resetScroll: false });
  return { facts, done, single: facts ? facts.size === 1 : Boolean(done?.single), domainOf, open };
}

/* The jobs whose page is on screen and already says how its send is going
   (the job's toolbar button, an application's page), so the pill can step
   aside for them. */
const onScreen = new Map<string, number>();
const listeners = new Set<() => void>();
let snapshot: ReadonlySet<string> = new Set();
const changed = () => {
  snapshot = new Set(onScreen.keys());
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const none: ReadonlySet<string> = new Set();

/** Says this job's page is on screen while the calling component is. */
export function useJobOnScreen(jobId: string | null | undefined) {
  useEffect(() => {
    if (!jobId) return;
    onScreen.set(jobId, (onScreen.get(jobId) ?? 0) + 1);
    changed();
    return () => {
      const left = (onScreen.get(jobId) ?? 1) - 1;
      if (left > 0) onScreen.set(jobId, left);
      else onScreen.delete(jobId);
      changed();
    };
  }, [jobId]);
}

export function useJobsOnScreen(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => snapshot, () => none);
}
