import { createFileRoute } from "@tanstack/react-router";
import { pages } from "../features/navigation/pages";
import { pageCardImage, publicHead } from "../features/navigation/seo";
import { Companies } from "../features/companies/Companies";

// The rail's Companies; `/you/companies` is the same page for a phone's You.
export const Route = createFileRoute("/companies")({
  ssr: false,
  staticData: { page: pages["/companies"] },
  // Shared often enough to have its own preview (owner, 2026-12-05).
  head: () => publicHead({
    title: "Companies · Pinkslip",
    shareTitle: "Companies hiring early-career engineers",
    description: "Every company whose career page Pinkslip reads, with the early-career jobs each has open.",
    path: "/companies",
    image: pageCardImage("companies", "Companies hiring early-career engineers"),
  }),
  component: () => <Companies desk />,
});
