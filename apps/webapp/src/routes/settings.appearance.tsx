import { createFileRoute } from "@tanstack/react-router";
import { Appearance } from "../features/theme/Appearance";
import { pages, pageHead } from "../features/navigation/pages";

export const Route = createFileRoute("/settings/appearance")({
  ssr: false,
  staticData: { page: pages["/settings/appearance"] },
  head: () => pageHead(pages["/settings/appearance"]),
  component: Appearance,
});
