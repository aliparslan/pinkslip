import { createFileRoute } from "@tanstack/react-router";
import { pages, pageHead } from "../features/navigation/pages";
import { Tailoring } from "../features/tailoring/Tailoring";

export const Route = createFileRoute("/profile/tailoring")({
  ssr: false,
  staticData: { page: pages["/profile/tailoring"] },
  head: () => pageHead(pages["/profile/tailoring"]),
  component: Tailoring,
});
