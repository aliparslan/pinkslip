import { createFileRoute } from "@tanstack/react-router";
import { Preferences } from "../features/preferences/Preferences";
import { pages, pageHead } from "../features/navigation/pages";

export const Route = createFileRoute("/settings/preferences")({
  ssr: false,
  staticData: { page: pages["/settings/preferences"] },
  head: () => pageHead(pages["/settings/preferences"]),
  component: Preferences,
});
