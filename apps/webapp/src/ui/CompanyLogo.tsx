import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import styles from "./CompanyLogo.module.css";

/** Host → whether its logo is a full square. */
export type LogoShapes = Readonly<Record<string, boolean>>;

/** The shapes the server looked up for the page it drew
 * (platform/logo-shapes.ts), so the server and the browser's first render
 * draw each logo at its shape. */
export const LogoShapesContext = createContext<LogoShapes>({});

export function logoHost(domain: string | null | undefined): string | null {
  if (!domain) return null;
  try {
    return new URL(domain).hostname;
  } catch {
    return domain.replace(/^https?:\/\//, "").split("/")[0] || null;
  }
}

/** The app's sizes: a job row's 40, a page's 48, a card's 32, a stack's 28. */
export type CompanyLogoSize = "row" | "page" | "card" | "stack";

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
  // The shapes the server looked up for the page it drew apply from the
  // first frame on both sides. Otherwise, while the page hydrates, inset, as
  // the server drew it, so the two agree; after that, what this browser
  // already knows applies from the first render, so later lists don't flash.
  const drawn = useContext(LogoShapesContext)[host ?? ""];
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [fills, setFills] = useState(() => (host ? drawn ?? (hydrated ? known.get(host) : undefined) ?? false : false));
  useEffect(() => {
    if (!host) return setFills(false);
    if (drawn !== undefined) {
      known.set(host, drawn);
      return setFills(drawn);
    }
    const answer = remembered(host);
    if (answer) setFills(answer.fills);
    if (answer?.fresh) return;
    let live = true;
    void ask(host).then(() => {
      const fresh = known.get(host);
      if (live && fresh !== undefined) setFills(fresh);
    });
    return () => { live = false; };
  }, [host, drawn]);
  return fills;
}

/** `CompanyLogo` from the app's kit (owner, 2026-11-08, as the iPhone app
 * draws it): a full-square logo fills its tile with nothing white beneath,
 * so its clipped edge shows no white rim; a mark, a circle or a wordmark
 * sits inset on the white tile; without one, the company's first letter.
 * The corner is a quarter of the size. Decorative: the company's name is
 * always written beside it. A parent can set `--_logo` for another size. */
export function CompanyLogo({ name, domain, size = "row" }: { name: string; domain?: string | null; size?: CompanyLogoSize }) {
  const host = logoHost(domain)?.toLowerCase() ?? null;
  const [failedHost, setFailedHost] = useState<string | null>(null);
  const fills = useFills(host);
  const src = host && failedHost !== host ? `/api/v2/logo?domain=${encodeURIComponent(host)}` : null;
  return <span className={styles.tile} data-size={size} data-fills={src && fills ? "" : undefined} aria-hidden>
    {src
      ? <img key={src} className={styles.image} src={src} alt="" loading="lazy" decoding="async" onError={() => setFailedHost(host)} />
      : <span className={styles.letter}>{name.trim().charAt(0).toUpperCase()}</span>}
  </span>;
}
