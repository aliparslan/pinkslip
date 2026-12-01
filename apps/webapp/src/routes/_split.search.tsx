import { createFileRoute } from "@tanstack/react-router";
import { pages, pageHead } from "../features/navigation/pages";
import { validatePageSearch } from "../features/search/page-search";
import { SelectJob } from "../features/split/SelectJob";

// The search renders in the shared layout (features/split); this route owns
// the URL's text and filters.
export const Route = createFileRoute("/_split/search")({
  ssr: false,
  staticData: { page: pages["/search"] },
  validateSearch: validatePageSearch,
  head: () => pageHead(pages["/search"]),
  component: SelectJob,
});
