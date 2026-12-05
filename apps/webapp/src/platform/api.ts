import { createApiClient, type ApiClient } from "@pinkslip/core/api";
import { createIsomorphicFn } from "@tanstack/react-start";

/** The two cookies that say who's asking (worker/auth.ts): the session and
 * the shared access code. Nothing else from the browser goes along. */
const SESSION_COOKIES = ["psid", "psaccess"] as const;

const transport = createIsomorphicFn()
  .server(async (input: RequestInfo | URL, init?: RequestInit) => {
    const { env } = await import("cloudflare:workers");
    const request = new Request(input, init);
    // A signed-in page draws signed in from its first frame (owner,
    // 2026-12-05): reads carry the visitor's session cookies, and only those.
    // Reads only: the API sets cookies only on writes (a visitor's first
    // change makes them a guest), so a read here can't leave the browser
    // holding a stale session. The page is then private (server.ts).
    if (request.method === "GET" || request.method === "HEAD") {
      const { getCookie } = await import("@tanstack/react-start/server");
      const cookies = SESSION_COOKIES.flatMap((name) => {
        const value = getCookie(name);
        return value ? [`${name}=${value}`] : [];
      });
      if (cookies.length > 0) request.headers.set("Cookie", cookies.join("; "));
    }
    return env.API.fetch(request);
  })
  .client((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));

/** Per-request API client. SSR reaches the API through the service binding and
 * uses an absolute base; the browser keeps same-origin relative URLs. */
export function createWebApiClient(): ApiClient {
  return createApiClient({
    baseUrl: typeof window === "undefined" ? "https://pinkslip.work/api/v2" : "/api/v2",
    fetch: transport as typeof fetch,
  });
}
