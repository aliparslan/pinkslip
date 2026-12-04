import { createFileRoute, redirect } from "@tanstack/react-router";

// The old Library page: the Tracker lists the same jobs under its Applied
// stage (live check, 2026-12-04), so links here open it there.
export const Route = createFileRoute("/_split/library/applied")({
  beforeLoad: () => { throw redirect({ to: "/tracker", search: { stage: "applied" }, replace: true }); },
});
