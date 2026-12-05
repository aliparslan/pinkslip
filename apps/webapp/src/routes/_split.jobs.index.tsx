import { createFileRoute, redirect } from "@tanstack/react-router";
import { publicJobsQueryOptions } from "@pinkslip/data";
import { validateFeedSearch } from "../features/feed/criteria";
import { pages } from "../features/navigation/pages";
import { pageCardImage, publicHead } from "../features/navigation/seo";
import { SelectJob } from "../features/split/SelectJob";

const description = "Early-career software jobs (internships, new grad and early career), straight from company career pages and updated every 15 minutes.";

// The feed itself renders in the shared layout (features/split); this route
// owns the URL's filters, the server-rendered catalog and the page metadata.
export const Route = createFileRoute("/_split/jobs/")({
  ssr: true,
  staticData: { page: pages["/jobs"] },
  validateSearch: validateFeedSearch,
  // Jobs has no search field any more; an old link with ?q= opens the search.
  beforeLoad: ({ search }) => {
    if (search.q) throw redirect({ to: "/search", search, replace: true });
  },
  head: () => publicHead({
    title: "Jobs · Pinkslip",
    shareTitle: "Pinkslip",
    description,
    path: "/jobs",
    image: pageCardImage("jobs", "Early-career jobs, new every day"),
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(publicJobsQueryOptions(context.api)),
  component: SelectJob,
});
