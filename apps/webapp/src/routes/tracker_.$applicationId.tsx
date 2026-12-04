import { createFileRoute } from "@tanstack/react-router";
import { ApplicationPage } from "../features/applications/ApplicationPage";
import { pages, pageHead } from "../features/navigation/pages";

// An application opened from the Tracker stays in the Tracker (live check,
// 2026-12-03: it used to open beside Today's list): the page has the window,
// with the Tracker to go back to and its rows to step through.
export const Route = createFileRoute("/tracker_/$applicationId")({
  ssr: false,
  staticData: { page: pages["/tracker/$applicationId"] },
  head: () => pageHead(pages["/tracker/$applicationId"]),
  component: () => <ApplicationPage from="tracker" />,
});
