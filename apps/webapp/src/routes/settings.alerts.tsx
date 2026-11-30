import { createFileRoute } from "@tanstack/react-router";
import { Alerts } from "../features/alerts/Alerts";
import { pages, pageHead } from "../features/navigation/pages";

export const Route = createFileRoute("/settings/alerts")({
  ssr: false,
  staticData: { page: pages["/settings/alerts"] },
  head: () => pageHead(pages["/settings/alerts"]),
  component: Alerts,
});
