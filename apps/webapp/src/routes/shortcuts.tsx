import { createFileRoute } from "@tanstack/react-router";
import { redirectLegacyPath } from "../features/navigation/compatibility";

// The page moved into Settings; `?` and old links still land on it.
export const Route = createFileRoute("/shortcuts")({
  ssr: true,
  beforeLoad: ({ location }) => redirectLegacyPath("/shortcuts", location),
});
