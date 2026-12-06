import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { rememberedFeedSearch } from "../features/feed/criteria";
import { useSessionAccess } from "../features/jobs/useJobActions";
import { Landing } from "../features/landing/Landing";
import { pages } from "../features/navigation/pages";
import { useNeedsYouCount } from "../features/today/plan";
import { pageCardImage, publicHead } from "../features/navigation/seo";

const description = "Early-career software jobs (internships, new grad and early career), straight from company career pages and updated every 15 minutes.";

// A visitor reads the landing page (server-rendered); someone signed in to
// an account goes straight to Today when something needs them and to Jobs
// otherwise (owner, 2026-11-13), as soon as the session and Today say so. A guest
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
    image: pageCardImage("home", "Pinkslip: everything for your next job"),
  }),
  component: Home,
});

function Home() {
  const access = useSessionAccess();
  const navigate = useNavigate();
  const needsYou = useNeedsYouCount();
  const sent = useRef(false);
  useEffect(() => {
    if (!access.state) return;
    if (access.state !== "authenticated" || new URLSearchParams(window.location.search).has("landing")) {
      delete document.documentElement.dataset.leaving;
    }
  }, [access.state]);
  useEffect(() => {
    if (access.state !== "authenticated" || sent.current) return;
    if (!needsYou.known && !needsYou.failed) return;
    sent.current = true;
    if (window.location.pathname !== "/" || window.location.hash.startsWith("#/")) return;
    if (new URLSearchParams(window.location.search).has("landing")) return;
    if (needsYou.count > 0 && window.matchMedia("(min-width: 900px)").matches) void navigate({ to: "/today", replace: true });
    else void navigate({ to: "/jobs", search: rememberedFeedSearch(), replace: true });
  }, [access.state, needsYou.known, needsYou.failed]);
  return <Landing />;
}
