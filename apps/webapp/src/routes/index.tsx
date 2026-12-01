import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { rememberedFeedSearch } from "../features/feed/criteria";
import { useSessionAccess } from "../features/jobs/useJobActions";
import { Landing } from "../features/landing/Landing";
import { pages } from "../features/navigation/pages";
import { publicHead } from "../features/navigation/seo";

const description = "Early-career software jobs (internships, new grad and early career), straight from company career pages and updated every 15 minutes.";

// A visitor reads the landing page (server-rendered); someone signed in to
// an account goes straight to Jobs, as soon as the session says so. A guest
// (a visitor who has saved or hidden something, so has a session but no
// account) still gets the landing page, and `/?landing` always shows it, so
// the owner can look at it while signed in (owner, 2026-11-30).
export const Route = createFileRoute("/")({
  ssr: true,
  staticData: { page: pages["/"] },
  head: () => publicHead({
    title: "Pinkslip · Early-career jobs from company career pages",
    shareTitle: "Pinkslip",
    description,
    path: "/",
  }),
  component: Home,
});

function Home() {
  const access = useSessionAccess();
  const navigate = useNavigate();
  // Once, when the session first says so: a later change of location (an old
  // "#/…" link being moved on by NavigationEffects) isn't this page's to undo (the URL has left "/" or still has the hash).
  const sent = useRef(false);
  useEffect(() => {
    if (access.state !== "authenticated" || sent.current) return;
    sent.current = true;
    if (window.location.pathname !== "/" || window.location.hash.startsWith("#/")) return;
    if (new URLSearchParams(window.location.search).has("landing")) return;
    void navigate({ to: "/jobs", search: rememberedFeedSearch(), replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per session answer
  }, [access.state]);
  return <Landing />;
}
