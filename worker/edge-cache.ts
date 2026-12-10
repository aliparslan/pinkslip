/**
 * Keeps a GET answer that is the same for every visitor at Cloudflare's edge
 * for `ttl` seconds, keyed by its address. A crawler's burst then costs D1
 * one scan per address, not one per request: anonymous feed reads and the
 * sitemap's full scan overloaded D1 on December 10, 2026.
 */
export async function edgeCached(
  key: string,
  ttl: number,
  produce: () => Promise<Response>,
  waitUntil: (work: Promise<unknown>) => void,
): Promise<Response> {
  const cache = typeof caches === "undefined" ? null : caches.default;
  const request = new Request(key);
  const kept = await cache?.match(request);
  if (kept) return kept;
  const fresh = await produce();
  if (fresh.status !== 200 || fresh.headers.has("set-cookie")) return fresh;
  const response = new Response(fresh.body, fresh);
  response.headers.set("cache-control", `public, max-age=${ttl}`);
  if (cache) waitUntil(cache.put(request, response.clone()));
  return response;
}

/** Hono's `executionCtx` throws outside a Worker (tests); then the put is awaited. */
export function waitUntilOf(c: { executionCtx: { waitUntil(work: Promise<unknown>): void } }): (work: Promise<unknown>) => void {
  return (work) => {
    try {
      c.executionCtx.waitUntil(work);
    } catch {
      void work;
    }
  };
}
