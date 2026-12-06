import type { PublicJobSummary } from "@pinkslip/domain/public-jobs";
import { ImageResponse } from "workers-og";
import { PAGE_CARD_VERSION } from "../features/navigation/seo";
import { CACHE_SECONDS, cardCacheKey, cardFonts, companyLogo, FIELD, h, HEIGHT, MARK_SRC, WIDTH, type Node } from "./job-card";

/**
 * Each public page's own link preview (owner, 2026-12-05: "individualized
 * to each page"), in the job card's look: black, Untitled Sans, the mark.
 * Pages about jobs show today's real companies as tiles; the rest are a
 * title card with the mark. 1200×630, drawn when first asked for and kept at
 * the edge for a day, so the companies change daily.
 */
export const PAGE_CARDS = {
  home: { title: ["Everything for your next job."], line: "Real jobs from companies’ own career pages", tiles: 6 },
  jobs: { title: ["Early-career jobs,", "new every day"], line: "From companies’ own career pages", tiles: 6 },
  companies: { title: ["Companies hiring", "early-career engineers"], line: "Straight from their own career pages", tiles: 8 },
  search: { title: ["Search early-career jobs"], line: "Every job, from companies’ own career pages", tiles: 6 },
  about: { title: ["About Pinkslip"], line: "Early-career jobs, and the tools to apply and follow up", tiles: 0 },
  support: { title: ["Support"], line: "Questions, problems and feedback", tiles: 0 },
  privacy: { title: ["Privacy"], line: "What Pinkslip keeps, and what it never sells", tiles: 0 },
  terms: { title: ["Terms"], line: "The terms for using Pinkslip", tiles: 0 },
} as const;

export type PageCardName = keyof typeof PAGE_CARDS;

export const isPageCard = (name: string): name is PageCardName => Object.hasOwn(PAGE_CARDS, name);

const TILE = 104;

function tile(logo: { src: string; fills: boolean } | null, letter: string): Node {
  const inner = logo
    ? h("img", { src: logo.src, width: logo.fills ? TILE : 84, height: logo.fills ? TILE : 84 })
    : h("div", { style: { fontFamily: "Letter", fontSize: 44, color: "#7A7A82" } }, letter);
  return h("div", { style: { display: "flex", alignItems: "center", justifyContent: "center", width: TILE, height: TILE, borderRadius: 26, background: "#FFFFFF", overflow: "hidden" } }, inner);
}

function card(name: PageCardName, tiles: Node[]): Node {
  const { title, line } = PAGE_CARDS[name];
  const top = tiles.length > 0
    ? h("div", { style: { display: "flex", gap: 18 } }, ...tiles)
    : h("img", { src: MARK_SRC, width: 120, height: 120, style: { marginTop: -6, marginLeft: -10 } });
  return h("div", { style: { display: "flex", flexDirection: "column", justifyContent: "space-between", width: WIDTH, height: HEIGHT, padding: "72px 80px 76px", background: FIELD } },
    top,
    h("div", { style: { display: "flex", flexDirection: "column" } },
      // Each title's lines are set by hand, so none breaks mid-phrase.
      ...title.map((part) => h("div", { style: { fontFamily: "Title, TitleFallback", fontSize: 72, lineHeight: 1.06, letterSpacing: -1.1, color: "#FFFFFF" } }, part)),
      h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 20 } },
        h("div", { style: { fontFamily: "Text, TextFallback", fontSize: 40, color: "#B6B6BD" } }, line),
        tiles.length > 0 ? h("img", { src: MARK_SRC, width: 68, height: 68 }) : null)));
}

/** Today's companies, one per company, newest first, as the landing page's
 * window lists them. */
async function todaysTiles(api: Fetcher, count: number): Promise<Node[]> {
  if (count === 0) return [];
  const response = await api.fetch("https://pinkslip.work/api/v2/public/jobs");
  if (!response.ok) return [];
  const { jobs } = await response.json() as { jobs: PublicJobSummary[] };
  const seen = new Set<string>();
  const companies = jobs.filter((job) => {
    if (seen.has(job.company_name)) return false;
    seen.add(job.company_name);
    return true;
  }).slice(0, count);
  const logos = await Promise.all(companies.map((job) => companyLogo(api, job.company_domain).catch(() => null)));
  return companies.map((job, index) => tile(logos[index] ?? null, job.company_name.trim().charAt(0).toUpperCase() || "·"));
}

/** GET /og/pages/:name.png: the page's card, from the edge cache when it's
 * there. */
export async function pageCard(request: Request, api: Fetcher, ctx: ExecutionContext, name: PageCardName): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = cardCacheKey(request, PAGE_CARD_VERSION);
  const cached = await cache.match(key);
  if (cached) return cached;
  const tiles = await todaysTiles(api, PAGE_CARDS[name].tiles);
  const image = new ImageResponse(card(name, tiles) as unknown as React.ReactNode, { width: WIDTH, height: HEIGHT, fonts: cardFonts() });
  const response = new Response(await image.arrayBuffer(), {
    headers: { "Content-Type": "image/png", "Cache-Control": `public, max-age=${CACHE_SECONDS}` },
  });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}
