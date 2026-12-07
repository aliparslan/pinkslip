import { planFromToday, sinceLastLook, type TodayItem, type TodayPlan } from "@pinkslip/core/today-plan";
import { useToday } from "@pinkslip/data";
import type { TodayResponse } from "@pinkslip/core/api";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { REQUEST_HINTS_KEY, TODAY_LOOK_COOKIE, type RequestHints } from "../../platform/request-hints";
import { useSessionAccess } from "../jobs/useJobActions";

/** What the website can open from a row. Inbound email asks, people threads
 * and calendar events have no page here yet, so they stay out of the list
 * (and out of the count) until they do. */
export function opensHere(item: TodayItem): boolean {
  const target = item.target;
  return target.kind === "application" || target.kind === "job" || (target.kind === "waiting" && Boolean(target.jobId));
}

export function websitePlan(today: TodayResponse, lastLook: number | null = null): TodayPlan {
  const plan = planFromToday(today);
  return {
    needsYou: plan.needsYou.filter(opensHere),
    changed: sinceLastLook(plan.changed.filter(opensHere), lastLook),
    comingUp: plan.comingUp.filter(opensHere),
  };
}

export function useNeedsYouCount(): { count: number; known: boolean; failed: boolean } {
  const access = useSessionAccess();
  const today = useToday(access.personal);
  const count = useMemo(() => (today.data ? websitePlan(today.data).needsYou.length : 0), [today.data]);
  return { count, known: today.data !== undefined, failed: today.isError };
}

const LAST_LOOK = "pinkslip.todayLastLook";

function readLastLook(): number | null {
  try {
    const value = Number(window.localStorage.getItem(LAST_LOOK));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

const subscribeNever = () => () => {};

export function useLastLook(): number | null {
  // The page the server drew used the look its cookie carried; the browser's
  // first render does too, so the two agree. Later visits read it here.
  const hinted = useQueryClient().getQueryData<RequestHints>(REQUEST_HINTS_KEY)?.todayLook ?? null;
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [lastLook, setLastLook] = useState<number | null>(() => (hydrated ? readLastLook() : hinted));
  // Read once per visit: a development double-mount would otherwise read
  // what its own first cleanup wrote.
  const visit = useRef<{ look: number | null } | null>(null);
  useEffect(() => {
    visit.current ??= { look: readLastLook() };
    setLastLook(visit.current.look);
    const write = () => {
      const now = String(Date.now());
      try { window.localStorage.setItem(LAST_LOOK, now); } catch {}
      document.cookie = `${TODAY_LOOK_COOKIE}=${now}; Path=/; Max-Age=31536000; SameSite=Lax`;
    };
    window.addEventListener("pagehide", write);
    return () => { window.removeEventListener("pagehide", write); write(); };
  }, []);
  return lastLook;
}
