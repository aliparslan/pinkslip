import { createFileRoute } from "@tanstack/react-router";
import { redirectTo } from "../features/navigation/compatibility";

export const Route = createFileRoute("/settings/")({
  ssr: true,
  beforeLoad: ({ location }) => redirectTo("/settings/account", location),
});
