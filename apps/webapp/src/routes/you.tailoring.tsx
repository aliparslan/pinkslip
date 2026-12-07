import { createFileRoute } from "@tanstack/react-router";
import { redirectLegacyPath } from "../features/navigation/compatibility";

export const Route = createFileRoute("/you/tailoring")({
  ssr: true,
  beforeLoad: ({ location }) => redirectLegacyPath("/you/tailoring", location),
});
