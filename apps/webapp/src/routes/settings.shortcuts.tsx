import { createFileRoute } from "@tanstack/react-router";
import { Shortcuts } from "../features/keys/Shortcuts";
import { pages, pageHead } from "../features/navigation/pages";

export const Route = createFileRoute("/settings/shortcuts")({
  ssr: false,
  staticData: { page: pages["/settings/shortcuts"] },
  head: () => pageHead(pages["/settings/shortcuts"]),
  component: Shortcuts,
});
