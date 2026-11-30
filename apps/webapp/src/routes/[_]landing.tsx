import { createFileRoute, notFound } from "@tanstack/react-router";
import { Landing } from "../features/landing/Landing";

/** Development-only home for the landing page until `/` is wired to it. It
 * brings its own header, main and footer, so the shell steps aside (`focus`). */
export const Route = createFileRoute("/_landing")({
  ssr: false,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  staticData: { page: { title: "Pinkslip", shell: "focus", depth: 0, root: null, access: "public" } },
  head: () => ({ meta: [{ title: "Pinkslip" }] }),
  component: Landing,
});
