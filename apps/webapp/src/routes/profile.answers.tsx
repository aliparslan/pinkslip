import { createFileRoute } from "@tanstack/react-router";
import { pages, pageHead } from "../features/navigation/pages";
import { Answers } from "../features/answers/Answers";

export const Route = createFileRoute("/profile/answers")({
  ssr: false,
  staticData: { page: pages["/profile/answers"] },
  head: () => pageHead(pages["/profile/answers"]),
  component: Answers,
});
