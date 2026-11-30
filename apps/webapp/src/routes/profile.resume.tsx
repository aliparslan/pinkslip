import { createFileRoute } from "@tanstack/react-router";
import { Resume } from "../features/resume/Resume";
import { pages, pageHead } from "../features/navigation/pages";

export const Route = createFileRoute("/profile/resume")({
  ssr: false,
  staticData: { page: pages["/profile/resume"] },
  head: () => pageHead(pages["/profile/resume"]),
  // The record being edited, as on /you/resume.
  validateSearch: (search: Record<string, unknown>): { edit?: string } =>
    typeof search.edit === "string" && search.edit ? { edit: search.edit.slice(0, 80) } : {},
  component: Resume,
});
