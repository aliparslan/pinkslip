import type { QueryClient } from "@tanstack/react-query";
import type { ApiClient } from "@pinkslip/core/api";
import { logoHost, type LogoShapes } from "../ui/CompanyLogo";

/** The logo shapes the server looked up for the page it drew: host → whether
 * the logo is a full square (ui/CompanyLogo.tsx). Handed to the browser with
 * the page, so both draw each logo at its shape from the first frame. */
export const LOGO_SHAPES_KEY = ["logo-shapes"] as const;

/** Past this the page is drawn without the rest, and those logos settle in
 * the browser as before. */
const WAIT_MS = 350;

/** On the server: look up the shapes of these companies' logos and keep them
 * with the page. A slow or failed answer leaves them out. */
export async function drawLogoShapes(queryClient: QueryClient, api: ApiClient, domains: readonly (string | null | undefined)[]): Promise<void> {
  if (typeof window !== "undefined") return;
  const known = queryClient.getQueryData<LogoShapes>(LOGO_SHAPES_KEY) ?? {};
  const hosts = [...new Set(domains.map((domain) => logoHost(domain)?.toLowerCase()))]
    .filter((host): host is string => Boolean(host) && !(host! in known))
    .slice(0, 60);
  if (hosts.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), WAIT_MS); });
  const answer = await Promise.race([
    api.fetchApi(`/logo/shapes?domains=${encodeURIComponent(hosts.join(","))}`)
      .then((response) => (response.ok ? response.json() as Promise<{ shapes?: Record<string, unknown> }> : null))
      .catch(() => null),
    late,
  ]);
  clearTimeout(timer);
  const shapes = Object.fromEntries(Object.entries(answer?.shapes ?? {}).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"));
  if (Object.keys(shapes).length === 0) return;
  queryClient.setQueryData<LogoShapes>(LOGO_SHAPES_KEY, (previous) => ({ ...previous, ...shapes }));
}
