import { createFileRoute } from "@tanstack/react-router";
import { pages, pageHead } from "../features/navigation/pages";
import { Tracker } from "../features/tracker/Tracker";
import { isStageGroup, type StageGroup } from "../features/tracker/tracker-facts";

// Tracker as a table: the whole window, with the stage filter in the URL.
export const Route = createFileRoute("/tracker")({
  ssr: false,
  staticData: { page: pages["/tracker"] },
  head: () => pageHead(pages["/tracker"]),
  validateSearch: (search: Record<string, unknown>): { stage?: StageGroup } => (isStageGroup(search.stage) ? { stage: search.stage } : {}),
  component: TrackerRoute,
});

function TrackerRoute() {
  const { stage } = Route.useSearch();
  return <Tracker stage={stage} />;
}
