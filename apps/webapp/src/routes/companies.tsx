import { createFileRoute } from "@tanstack/react-router";
import { pages } from "../features/navigation/pages";
import { pageCardImage, publicHead } from "../features/navigation/seo";
import { Companies } from "../features/companies/Companies";
import { CompanyDirectory } from "../features/companies/CompanyDirectory";
import { useMediaQuery } from "../features/split/media";

export const Route = createFileRoute("/companies")({
  ssr: false,
  staticData: { page: pages["/companies"] },
  // Shared often enough to have its own preview (owner, 2026-12-05).
  head: () => publicHead({
    title: "Companies · Pinkslip",
    shareTitle: "Companies hiring early-career engineers",
    description: "Every company whose career page Pinkslip reads, with the early-career jobs each has open.",
    path: "/companies",
    image: pageCardImage("companies", "Companies hiring early-career engineers"),
  }),
  component: CompaniesRoute,
});

/** The table where the window gives it the whole width (the split's 1100);
 * the list on a phone and in a narrower window. */
function CompaniesRoute() {
  return useMediaQuery("(min-width: 1100px)") ? <CompanyDirectory /> : <Companies />;
}
