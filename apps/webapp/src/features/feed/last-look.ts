import { useEffect, useState } from "react";
import { recordLook, type Look } from "./look";

const KEY = "pinkslip-jobs-look";

function read(): Look | null {
  try {
    const look = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Look> | null;
    if (!look || typeof look.seen !== "number") return null;
    return { since: typeof look.since === "number" ? look.since : null, seen: look.seen };
  } catch {
    return null;
  }
}

function write(look: Look) {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // Private windows and blocked storage: no "new since" group, nothing else changes.
  }
}

/**
 * When the person last looked at Jobs before this visit (owner, 2026-11-13:
 * kept in this browser, as the app keeps its own on the phone). Null on the
 * server, during hydration and on a first visit. A tab left open rolls over
 * to a new visit when it's shown again after the gap.
 */
export function useLastLook(): number | null {
  const [since, setSince] = useState<number | null>(null);
  useEffect(() => {
    const look = () => {
      const next = recordLook(read(), Date.now());
      write(next);
      if (document.visibilityState === "visible") setSince(next.since);
    };
    look();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pagehide", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pagehide", look);
    };
  }, []);
  return since;
}
