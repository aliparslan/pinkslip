import { createFileRoute } from "@tanstack/react-router";
import { SectionsLayout } from "../features/sections/SectionsLayout";

export const Route = createFileRoute("/settings")({ ssr: true, component: () => <SectionsLayout which="settings" /> });
