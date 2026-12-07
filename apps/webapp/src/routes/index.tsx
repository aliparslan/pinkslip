import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { rememberedFeedSearch } from "../features/feed/criteria";
import { useSessionAccess } from "../features/jobs/useJobActions";
import { Landing } from "../features/landing/Landing";
import { pages } from "../features/navigation/pages";
import { useNeedsYouCount } from "../features/today/plan";
import { pageCardImage, publicHead } from "../features/navigation/seo";
import { CANONICAL_ORIGIN } from "../server/routing";

// The landing page's own lede (Landing.tsx), so search results say what the page says.
const description = "Real jobs from companies’ own career pages, and the tools to apply, track and follow up.";

// Tells Google the site's name is "Pinkslip" (it showed the bare domain) and
// which logo and profiles are its own.
const site = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${CANONICAL_ORIGIN}/#website`, name: "Pinkslip", alternateName: ["pinkslip.work", "Pinkslip jobs"], url: `${CANONICAL_ORIGIN}/` },
    { "@type": "Organization", "@id": `${CANONICAL_ORIGIN}/#organization`, name: "Pinkslip", url: `${CANONICAL_ORIGIN}/`,
      logo: `${CANONICAL_ORIGIN}/icons/icon-512.png`,
      sameAs: ["https://apps.apple.com/us/app/pinkslip-job-search-apply/id6775630865", "https://github.com/aliparslan/pinkslip"] },
  ],
};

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
    title: "Pinkslip · Everything for your next job",
    shareTitle: "Pinkslip",
    description,
    path: "/",
    structuredData: site,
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
