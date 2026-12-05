import { createFileRoute } from "@tanstack/react-router";
import { pages } from "../features/navigation/pages";
import { pageCardImage, publicHead } from "../features/navigation/seo";
import { validatePageSearch } from "../features/search/page-search";
import { SelectJob } from "../features/split/SelectJob";

// The search renders in the shared layout (features/split); this route owns
// the URL's text and filters.
export const Route = createFileRoute("/_split/search")({
  ssr: false,
  staticData: { page: pages["/search"] },
  validateSearch: validatePageSearch,
  head: () => publicHead({
    title: "Search · Pinkslip",
    shareTitle: "Search early-career jobs",
    description: "Search every early-career job Pinkslip reads from companies' own career pages.",
    path: "/search",
    image: pageCardImage("search", "Search early-career jobs"),
  }),
  component: SelectJob,
});
