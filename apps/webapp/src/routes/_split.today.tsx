import { createFileRoute } from "@tanstack/react-router";
import { pages, pageHead } from "../features/navigation/pages";
import { SelectToday } from "../features/today/SelectToday";

export const Route = createFileRoute("/_split/today")({
  ssr: false,
  staticData: { page: pages["/today"] },
  head: () => pageHead(pages["/today"]),
  component: SelectToday,
});
