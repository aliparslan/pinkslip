import { useNavigate } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ApplySend } from "@pinkslip/core/api";
import { liveBar, liveBarDone, liveRun, liveRunStep, type LiveBarFacts, type LiveRunSend } from "@pinkslip/core/send-facts";
import { useAppliedJobs, useApplySends, useCompanies, useSession } from "@pinkslip/data";
import { useGettingCode } from "../apply/code-wait";

/** How long the run's last words stay once it ends. */
const DONE_MS = 4_000;

export interface LiveDone {
  words: string;
  detail?: string;
  send?: ApplySend;
}

/** The sends, the jobs marked applied, the code forwarding is bringing, a
 * clock that ticks while something shows, and the companies' websites. */
function useSendsData(showing: boolean) {
  const navigate = useNavigate();
  const enabled = Boolean(useSession().data?.me?.features?.auto_apply_send_enabled);
  const sends = useApplySends(enabled);
  const appliedJobs = useAppliedJobs(enabled).data;
  const applied = useMemo(() => new Set((appliedJobs ?? []).map((job) => job.id)), [appliedJobs]);
  const gettingCode = useGettingCode(sends.data, enabled);
  const [now, setNow] = useState(() => Date.now());
  const companies = useCompanies(enabled).data;
  const websites = useMemo(() => new Map((companies ?? []).map((company) => [company.name.trim().toLowerCase(), company.website])), [companies]);
  const domainOf = (company: string | null | undefined) => (company ? websites.get(company.trim().toLowerCase()) ?? null : null);
  useEffect(() => {
    if (!showing) return;
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(tick);
  }, [showing]);
  useEffect(() => setNow(Date.now()), [sends.dataUpdatedAt]);
  const open = (jobId: string) => void navigate({ to: "/jobs/$jobId", params: { jobId }, search: {}, resetScroll: false });
  return { enabled, sends, applied, gettingCode, now, domainOf, open };
}

/** Once a run ends: `liveBarDone`'s words over the newest send of each of
 * its jobs, for a few seconds. `jobs` is the run while it shows. */
function useDone(jobs: readonly string[] | null, sends: readonly ApplySend[] | undefined, updatedAt: number, gettingCode: ReadonlySet<string>) {
  const run = useRef<Set<string>>(new Set());
  const [done, setDone] = useState<(LiveDone & { items: LiveRunSend[] }) | null>(null);
  useLayoutEffect(() => {
    if (jobs) {
      for (const job of jobs) run.current.add(job);
      setDone(null);
      return;
    }
    if (run.current.size === 0) return;
    const ended = run.current;
    run.current = new Set();
    const newest = new Map<string, ApplySend>();
    for (const send of sends ?? []) if (!send.dry_run && ended.has(send.job_id) && !newest.has(send.job_id)) newest.set(send.job_id, send);
    const items = [...newest.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).map((send) => liveRunStep(send, gettingCode));
    const sent = items.filter((item) => item.step === "sent").map((item) => item.send);
    const words = liveBarDone(sent);
    setDone(words && { ...words, send: sent.length === 1 ? sent[0] : undefined, items });
  }, [jobs === null, updatedAt]);
  useEffect(() => {
    if (!done) return;
    const leave = setTimeout(() => setDone(null), DONE_MS);
    return () => clearTimeout(leave);
  }, [done]);
  return done;
}

export interface LiveSends {
  facts: LiveBarFacts | null;
  done: LiveDone | null;
  domainOf: (company: string | null | undefined) => string | null;
  open: (jobId: string) => void;
}

/** What the live line says: the run from `liveBar`, and once it ends,
 * `liveBarDone`'s words for a few seconds. */
export function useLiveSends(): LiveSends {
  const [showing, setShowing] = useState(false);
  const data = useSendsData(showing);
  const facts = data.enabled ? liveBar(data.sends.data, data.now, data.applied, data.gettingCode) : null;
  useEffect(() => setShowing(Boolean(facts)), [Boolean(facts)]);
  const jobs = facts ? [...[facts.queue.now, ...facts.queue.next, ...facts.queue.sent].flatMap((send) => (send ? [send.job_id] : [])), ...(facts.jobId ? [facts.jobId] : [])] : null;
  const done = useDone(jobs, data.sends.data, data.sends.dataUpdatedAt, data.gettingCode);
  return { facts, done, domainOf: data.domainOf, open: data.open };
}

export interface LiveRunFacts {
  /** The run while something goes or waits on you, oldest first. */
  run: LiveRunSend[] | null;
  /** Its last words, a few seconds after it ends, with how each send ended. */
  done: (LiveDone & { items: LiveRunSend[] }) | null;
  domainOf: (company: string | null | undefined) => string | null;
  open: (jobId: string) => void;
}

/** What the desktop pill says: each send of the run (`liveRun`), then
 * `liveBarDone`'s words. */
export function useLiveRun(): LiveRunFacts {
  const [showing, setShowing] = useState(false);
  const data = useSendsData(showing);
  const run = data.enabled ? liveRun(data.sends.data, data.now, data.applied, data.gettingCode) : null;
  useEffect(() => setShowing(Boolean(run)), [Boolean(run)]);
  const done = useDone(run ? run.map((item) => item.send.job_id) : null, data.sends.data, data.sends.dataUpdatedAt, data.gettingCode);
  return { run, done, domainOf: data.domainOf, open: data.open };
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
