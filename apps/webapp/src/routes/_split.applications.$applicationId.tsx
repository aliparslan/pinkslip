import { createFileRoute } from "@tanstack/react-router";
import { ApplicationPage } from "../features/applications/ApplicationPage";
import { pages, pageHead } from "../features/navigation/pages";

export const Route = createFileRoute("/_split/applications/$applicationId")({
  ssr: false,
  staticData: { page: pages["/applications/$applicationId"] },
  validateSearch: (search: Record<string, unknown>): { from?: "today" } => (search.from === "today" ? { from: "today" } : {}),
  head: () => pageHead(pages["/applications/$applicationId"]),
  component: ApplicationPage,
});
