import { createFileRoute } from "@tanstack/react-router";
import { SectionsLayout } from "../features/sections/SectionsLayout";

// Manage, in Settings' frame: its pages in the list pane, each beside it.
// The admin guard is each page's (pages.ts `access: "admin"`).
export const Route = createFileRoute("/admin")({ ssr: false, component: () => <SectionsLayout which="admin" /> });
