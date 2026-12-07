import { createFileRoute, notFound } from "@tanstack/react-router";
import { publicCompanyQueryOptions, usePublicCompany } from "@pinkslip/data";
import { plainText } from "@pinkslip/core/job-facts";
import { PickCompanyJob } from "../features/company/CompanyPage";
import { pages } from "../features/navigation/pages";
import { publicHead } from "../features/navigation/seo";
import { drawLogoShapes } from "../platform/logo-shapes";
import { CANONICAL_ORIGIN } from "../server/routing";

export const Route = createFileRoute("/_split/companies/$slug")({
  ssr: true,
  staticData: { page: pages["/companies/$slug"] },
  loader: async ({ context, params }) => {
    const company = await context.queryClient.ensureQueryData(publicCompanyQueryOptions(context.api, params.slug));
    if (!company) throw notFound();
    if (typeof window === "undefined") await drawLogoShapes(context.queryClient, context.api, [company.company.website]);
    return company;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Company · Pinkslip" }] };
    const name = plainText(loaderData.company.name);
    const count = loaderData.jobs.length;
    const head = publicHead({
      title: `${name} jobs for new grads and early-career people · Pinkslip`,
      shareTitle: `${name} jobs`,
      description: count
        ? `${count} open ${count === 1 ? "role" : "roles"} at ${name} for new grads and early-career people, taken straight from ${name}’s own career page.`
        : `${name}’s new roles for new grads and early-career people show up here as they’re posted.`,
      path: `/companies/${encodeURIComponent(params.slug)}`,
      structuredData: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: `${name} jobs`,
        url: `${CANONICAL_ORIGIN}/companies/${encodeURIComponent(params.slug)}`,
        about: { "@type": "Organization", name, ...(loaderData.company.website ? { url: `https://${loaderData.company.website}` } : {}) },
      },
    });
    // Only a page with open jobs is worth a search engine's time.
    return count ? head : { ...head, meta: [...(head.meta ?? []), { name: "robots", content: "noindex" }] };
  },
  component: CompanyPane,
});

function CompanyPane() {
  const { slug } = Route.useParams();
  const company = usePublicCompany(slug);
  return <PickCompanyJob jobs={company.data?.jobs.length ?? 0} />;
}
