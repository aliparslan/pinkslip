import { createFileRoute } from "@tanstack/react-router";
import { pages, pageHead } from "../features/navigation/pages";
import { Companies } from "../features/companies/Companies";

// The rail's Companies; `/you/companies` is the same page for a phone's You.
export const Route = createFileRoute("/companies")({
  ssr: false,
  staticData: { page: pages["/companies"] },
  head: () => pageHead(pages["/companies"]),
  component: () => <Companies desk />,
});
