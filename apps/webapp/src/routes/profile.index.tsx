import { createFileRoute } from "@tanstack/react-router";
import { redirectTo } from "../features/navigation/compatibility";

export const Route = createFileRoute("/profile/")({
  ssr: true,
  beforeLoad: ({ location }) => redirectTo("/profile/resume", location),
});
