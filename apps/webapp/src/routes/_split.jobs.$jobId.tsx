import { drawLogoShapes } from "../platform/logo-shapes";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { jobQueryOptions, publicJobQueryOptions, queryKeys, type Session } from "@pinkslip/data";
import { JobDetail } from "../features/job-detail/JobDetail";
import type { JobOrigin } from "../features/jobs/JobRow";
import { pages } from "../features/navigation/pages";
import { publicHead } from "../features/navigation/seo";
import { jobPostingJsonLd } from "../features/job-detail/structured-data";
import { CANONICAL_ORIGIN } from "../server/routing";
import { cardFacts, JOB_CARD_VERSION } from "../features/job-detail/card-facts";

function summary(html: string | null | undefined): string | undefined {
  const text = html?.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
  return text ? (text.length > 155 ? `${text.slice(0, 154).trimEnd()}…` : text) : undefined;
}

export const Route = createFileRoute("/_split/jobs/$jobId")({
  ssr: true,
  staticData: { page: pages["/jobs/$jobId"] },
  validateSearch: (search: Record<string, unknown>): { from?: JobOrigin; company?: string; outreach?: string } => ({
    ...(search.from === "today" || search.from === "search" || search.from === "library-saved" || search.from === "library-applied" ? { from: search.from } : {}),
    ...(search.from === "company" && typeof search.company === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(search.company)
      ? { from: "company" as const, company: search.company } : {}),
    ...(typeof search.outreach === "string" && search.outreach ? { outreach: search.outreach } : {}),
  }),
  loader: async ({ context, params }) => {
    const options = publicJobQueryOptions(context.api, params.jobId);
    // In the browser the page opens at once from the list's copy of the job
    // and fills in; only the server waits, so crawlers get the listing (or a
    // 404). A job the public catalog doesn't list may still be in a signed-in
    // person's feed: the not-found view checks their copy before giving up.
    if (typeof window !== "undefined") {
      void context.queryClient.prefetchQuery(options);
      return null;
    }
    // Signed in, the person's own copy too (its source, what fits their
    // search), so the ticket is whole from the first frame (owner,
    // 2026-12-05). The session is already in the cache (routes/__root.tsx).
    const session = context.queryClient.getQueryData<Session>(queryKeys.session());
    const personal = session?.state === "guest" || session?.state === "authenticated";
    const [job, own] = await Promise.all([
      context.queryClient.ensureQueryData(options),
      personal ? context.queryClient.fetchQuery(jobQueryOptions(context.api, params.jobId)).catch(() => null) : null,
    ]);
    if (!job && !own) throw notFound();
    await drawLogoShapes(context.queryClient, context.api, [own?.company_domain ?? job?.company_domain]);
    return job;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Job · Pinkslip" }] };
    const name = `${loaderData.title} at ${loaderData.company_name}`;
    const facts = cardFacts(loaderData);
    return publicHead({
      title: `${name} · Pinkslip`,
      shareTitle: name,
      description: summary(loaderData.description) ?? `${name}.`,
      shareDescription: facts ? `${loaderData.company_name} · ${facts}` : undefined,
      // The card's design version: bump it when the card changes, so chats
      // and the edge cache fetch the new one rather than a day-old copy.
      image: { url: `${CANONICAL_ORIGIN}/og/jobs/${encodeURIComponent(params.jobId)}.png?v=${JOB_CARD_VERSION}`, alt: name },
      path: `/jobs/${encodeURIComponent(params.jobId)}`,
      type: "article",
      structuredData: jobPostingJsonLd(loaderData) ?? undefined,
    });
  },
  component: JobDetail,
  notFoundComponent: JobDetail,
});
