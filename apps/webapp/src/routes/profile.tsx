import { createFileRoute } from "@tanstack/react-router";
import { SectionsLayout } from "../features/sections/SectionsLayout";

// What Pinkslip sends for you, beside its own menu (owner, 2026-11-30).
export const Route = createFileRoute("/profile")({ ssr: true, component: () => <SectionsLayout which="profile" /> });
