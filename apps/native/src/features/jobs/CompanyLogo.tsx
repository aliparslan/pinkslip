import { API_URL } from "../../platform/session";

function hostname(domain: string | null | undefined): string | null {
  const host = domain?.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  return host || null;
}

/** The API's logo proxy for a company's site, or null without one. */
export function logoUri(domain: string | null | undefined): string | null {
  const host = hostname(domain);
  return host ? `${API_URL}/logo?domain=${encodeURIComponent(host)}` : null;
}
