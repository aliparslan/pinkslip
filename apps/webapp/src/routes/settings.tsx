import { createFileRoute } from "@tanstack/react-router";
import { SectionsLayout } from "../features/sections/SectionsLayout";

// Matter's settings layout: its menu in the list pane, the page beside it.
export const Route = createFileRoute("/settings")({ ssr: true, component: () => <SectionsLayout which="settings" /> });
