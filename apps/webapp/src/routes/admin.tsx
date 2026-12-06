import { createFileRoute } from "@tanstack/react-router";
import { SectionsLayout } from "../features/sections/SectionsLayout";

export const Route = createFileRoute("/admin")({ ssr: false, component: () => <SectionsLayout which="admin" /> });
