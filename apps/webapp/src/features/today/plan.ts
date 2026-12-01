import { planFromToday, sinceLastLook, type TodayItem, type TodayPlan } from "@pinkslip/core/today-plan";
import { useToday } from "@pinkslip/data";
import type { TodayResponse } from "@pinkslip/core/api";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSessionAccess } from "../jobs/useJobActions";

/** What the website can open from a row. Inbound email asks, people threads
 * and calendar events have no page here yet, so they stay out of the list
 * (and out of the count) until they do. */
export function opensHere(item: TodayItem): boolean {
  const target = item.target;
  return target.kind === "application" || target.kind === "job" || (target.kind === "waiting" && Boolean(target.jobId));
}

/** The server's Today as the website lists it. */
export function websitePlan(today: TodayResponse, lastLook: number | null = null): TodayPlan {
  const plan = planFromToday(today);
  return {
    needsYou: plan.needsYou.filter(opensHere),
    changed: sinceLastLook(plan.changed.filter(opensHere), lastLook),
    comingUp: plan.comingUp.filter(opensHere),
  };
}

/** How many things need you, as the rail's badge and the landing choice
 * count them. Zero until Today has answered, and for visitors. */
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

/** The last look before this visit, for What changed: read as Today opens and
 * written as it closes, so a visit's list holds still while you're on it. */
export function useLastLook(): number | null {
  const [lastLook, setLastLook] = useState<number | null>(null);
  // Read once per visit: a development double-mount would otherwise read
  // what its own first cleanup wrote.
  const visit = useRef<{ look: number | null } | null>(null);
  useEffect(() => {
    visit.current ??= { look: readLastLook() };
    setLastLook(visit.current.look);
    const write = () => {
      try { window.localStorage.setItem(LAST_LOOK, String(Date.now())); } catch { /* private windows keep nothing */ }
    };
    window.addEventListener("pagehide", write);
    return () => { window.removeEventListener("pagehide", write); write(); };
  }, []);
  return lastLook;
}
