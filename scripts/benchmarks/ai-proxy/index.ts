/**
 * Forwards `{ model, input }` to Workers AI, for benchmark scripts on this Mac:
 * Jev answers only through a Worker's AI binding. Run it as a preview, never
 * a deploy:
 *
 *   cd scripts/benchmarks/ai-proxy && bunx wrangler dev --remote --port 8799
 */
interface Env { AI: { run(model: string, input: unknown, options?: unknown): Promise<unknown> } }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "POST") return new Response("POST { model, input }", { status: 405 });
    const { model, input } = await request.json() as { model: string; input: unknown };
    const started = Date.now();
    try {
      const result = await env.AI.run(model, input);
      return Response.json({ result, ms: Date.now() - started });
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
    }
  },
};
