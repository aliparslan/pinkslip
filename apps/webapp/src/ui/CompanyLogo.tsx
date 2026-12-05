import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "./CompanyLogo.module.css";

/** The app's sizes: a job row's 40, a page's 48, a card's 32, a stack's 28. */
export type CompanyLogoSize = "row" | "page" | "card" | "stack";

function hostname(domain: string | null | undefined): string | null {
  if (!domain) return null;
  try {
    return new URL(domain).hostname;
  } catch {
    return domain.replace(/^https?:\/\//, "").split("/")[0] || null;
  }
}

/** What the API said about each logo: true for a full square. */
const known = new Map<string, boolean>();
const asking = new Map<string, Promise<void>>();
/** Answers are kept a week, then asked again: a company can change its logo. */
const KEEP = 7 * 24 * 60 * 60 * 1000;

function remembered(host: string): { fills: boolean; fresh: boolean } | null {
  const inMemory = known.get(host);
  if (inMemory !== undefined) return { fills: inMemory, fresh: true };
  try {
    const saved = JSON.parse(localStorage.getItem(`logo-shape:${host}`) ?? "null") as { fills?: unknown; at?: unknown } | null;
    if (typeof saved?.fills !== "boolean" || typeof saved.at !== "number") return null;
    known.set(host, saved.fills);
    return { fills: saved.fills, fresh: Date.now() - saved.at < KEEP };
  } catch {
    return null;
  }
}

function ask(host: string): Promise<void> {
  const pending = asking.get(host);
  if (pending) return pending;
  // Only a real answer is kept: a miss asks again next time.
  const request = fetch(`/api/v2/logo/shape?domain=${encodeURIComponent(host)}`)
    .then((response) => (response.ok ? response.json() as Promise<{ fills?: unknown }> : null))
    .then((body) => {
      if (typeof body?.fills !== "boolean") return;
      known.set(host, body.fills);
      try { localStorage.setItem(`logo-shape:${host}`, JSON.stringify({ fills: body.fills, at: Date.now() })); } catch { /* memory is enough */ }
    })
    .catch(() => undefined)
    .finally(() => asking.delete(host));
  asking.set(host, request);
  return request;
}

const subscribeNever = () => () => {};

/** Whether the logo is a full square that fills its tile, as the iPhone app
 * asks (apps/native/src/ui/CompanyLogo.tsx): the API's `/logo/shape` looks,
 * the browser keeps the answer. Inset until it knows. */
function useFills(host: string | null): boolean {
  // While the page hydrates, inset, as the server drew it (it can't know
  // the shape), so the two agree; after that, what this browser already
  // knows applies from the first render, so later lists don't flash.
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [fills, setFills] = useState(() => (hydrated && host ? known.get(host) ?? false : false));
  useEffect(() => {
    if (!host) return setFills(false);
    const answer = remembered(host);
    if (answer) setFills(answer.fills);
    if (answer?.fresh) return;
    let live = true;
    void ask(host).then(() => {
      const fresh = known.get(host);
      if (live && fresh !== undefined) setFills(fresh);
    });
    return () => { live = false; };
  }, [host]);
  return fills;
}

/** `CompanyLogo` from the app's kit (owner, 2026-11-08, as the iPhone app
 * draws it): a full-square logo fills its tile with nothing white beneath,
 * so its clipped edge shows no white rim; a mark, a circle or a wordmark
 * sits inset on the white tile; without one, the company's first letter.
 * The corner is a quarter of the size. Decorative: the company's name is
 * always written beside it. A parent can set `--_logo` for another size. */
export function CompanyLogo({ name, domain, size = "row" }: { name: string; domain?: string | null; size?: CompanyLogoSize }) {
  const host = hostname(domain);
  const [failedHost, setFailedHost] = useState<string | null>(null);
  const fills = useFills(host);
  const src = host && failedHost !== host ? `/api/v2/logo?domain=${encodeURIComponent(host)}` : null;
  return <span className={styles.tile} data-size={size} data-fills={src && fills ? "" : undefined} aria-hidden>
    {src
      ? <img key={src} className={styles.image} src={src} alt="" loading="lazy" decoding="async" onError={() => setFailedHost(host)} />
      : <span className={styles.letter}>{name.trim().charAt(0).toUpperCase()}</span>}
  </span>;
}
