import { useState } from "react";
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

/** `CompanyLogo` from the app's kit: the logo on a white tile with a faint
 * outline, its corner a quarter of its size, or the company's first letter.
 * Images come through the API's cached logo proxy, as everywhere on the site.
 * Decorative: the company's name is always written beside it. A parent can
 * set `--_logo` to draw it at another size. */
export function CompanyLogo({ name, domain, size = "row" }: { name: string; domain?: string | null; size?: CompanyLogoSize }) {
  const host = hostname(domain);
  const [failedHost, setFailedHost] = useState<string | null>(null);
  const src = host && failedHost !== host ? `/api/v2/logo?domain=${encodeURIComponent(host)}` : null;
  return <span className={styles.tile} data-size={size} aria-hidden>
    {src
      ? <img className={styles.image} src={src} alt="" loading="lazy" decoding="async" onError={() => setFailedHost(host)} />
      : <span className={styles.letter}>{name.trim().charAt(0).toUpperCase()}</span>}
  </span>;
}
