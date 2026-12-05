import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { CaretDown, MagnifyingGlass } from "@phosphor-icons/react";
import { ButtonLink, Kbd } from "../../ui";
import { AppleMark } from "../account/AppleMark";
import { BrandMark } from "../shell/BrandMark";
import { LandingSteps } from "./LandingSteps";
import { LandingWindow } from "./LandingWindow";
import { useReveal } from "./useReveal";
import styles from "./Landing.module.css";

/*
 * The page for someone arriving signed out (owner, 2026-12-04, after the
 * Dec 3 round read as gimmicky; docs/web-landing-references-2026-12-04.md):
 * one plain statement, then the product itself. A floating capsule bar
 * (airbnb.tech), a small two-tone headline (Rex), today's real jobs in the
 * desktop site's own panes, framed over a soft pink glow (Zed, Notion),
 * the steps as tiles (Rex, with Hermes's numbers), the questions, one pink
 * band to close, and a one-line footer.
 */

const APP_STORE_URL = "https://apps.apple.com/us/app/pinkslip-job-search-apply/id6775630865";

const FAQ = [
  {
    question: "Where do the jobs come from?",
    answer: "From each company's own careers page: the Greenhouse, Lever, Ashby, Workday and similar boards that employers publish on. Every job links back to its original posting.",
  },
  {
    question: "Does Pinkslip apply without asking?",
    answer: "No. Nothing is sent until you choose Apply for me on a specific job.",
  },
  {
    question: "What does Apply for me send?",
    answer: "It fills in the company's own form with your resume and your saved answers, then keeps a record of the answers, the resume file and the confirmation page. It works on Greenhouse and Ashby forms; for other jobs, Pinkslip opens the company's page.",
  },
  {
    question: "What does it cost?",
    answer: "Searching, saving and keeping track of jobs are free. Apply for me is free for 3 applications a week.",
  },
  {
    question: "Which countries and roles?",
    answer: "Jobs in the United States, in software, data, AI and security roles, from internships through about five years of experience.",
  },
  {
    question: "What doesn't Pinkslip do?",
    answer: "It shows no ads, doesn't sell your data, and applies for nothing until you start it.",
  },
];

/** A section that rises into view the first time it's scrolled to. */
function Reveal({ className, labelledBy, children }: { className: string; labelledBy: string; children: ReactNode }) {
  const [ref, shown] = useReveal<HTMLElement>();
  return <section ref={ref} className={`${className} ${styles.reveal}`} aria-labelledby={labelledBy} data-shown={shown || undefined}>{children}</section>;
}

/** The capsule bar, floating over the page (airbnb.tech's): the mark, the
 * two places a visitor can go without an account, Search with ⌘K, and the
 * account and app on the right. */
function Bar() {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        void navigate({ to: "/search" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
  return <header className={styles.header}>
    <div className={styles.capsule}>
      <a href="/" className={styles.brand} aria-label="Pinkslip home"><BrandMark size={28} /></a>
      <nav aria-label="Pages" className={styles.pages}>
        <Link to="/jobs" className={styles.link}>Jobs</Link>
        <Link to="/companies" className={styles.link}>Companies</Link>
      </nav>
      <nav aria-label="Account" className={styles.nav}>
        <Link to="/search" className={styles.search} aria-label="Search jobs">
          <MagnifyingGlass size={15} aria-hidden />
          <span>Search</span>
          <Kbd keys={["⌘", "K"]} />
        </Link>
        {/* One way to the app in view: the hero's button (owner, Nov 30:
            Browse jobs first, the App Store second). */}
        <Link to="/you/account" className={styles.link}>Sign in</Link>
      </nav>
    </div>
  </header>;
}

export function Landing() {
  return <div className={styles.page}>
    <Bar />

    <main id="main" className={styles.main}>
      <section className={styles.hero} aria-labelledby="landing-title">
        <div className={styles.heroCopy}>
          <h1 id="landing-title" className={styles.title}>Everything for your next job.</h1>
          <p className={styles.lede}>Real jobs from companies’ own career pages, and the tools to apply, track and follow up.</p>
          <div className={styles.actions}>
            <ButtonLink variant="primary" render={(props) => <Link to="/jobs" {...props} />}>Browse jobs</ButtonLink>
            <ButtonLink variant="secondary" icon={AppleMark} render={(props) => <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" {...props} />}>Get the iPhone app</ButtonLink>
          </div>
        </div>
        <LandingWindow />
      </section>

      <Reveal className={styles.section} labelledBy="landing-steps">
        <LandingSteps headingId="landing-steps" />
      </Reveal>

      <Reveal className={`${styles.section} ${styles.questions}`} labelledBy="landing-questions">
        <h2 id="landing-questions" className={styles.heading}>Questions</h2>
        <div className={styles.faq}>
          {FAQ.map((item) => <details key={item.question} className={styles.item}>
            <summary className={styles.question}>
              <span>{item.question}</span>
              <CaretDown size={16} className={styles.caret} aria-hidden />
            </summary>
            <p className={styles.answer}>{item.answer}</p>
          </details>)}
        </div>
      </Reveal>

      <section className={styles.band} aria-labelledby="landing-closing">
        <h2 id="landing-closing" className={styles.bandTitle}>Start with the jobs. <span className={styles.bandRest}>No account needed.</span></h2>
        <ButtonLink variant="primary" render={(props) => <Link to="/jobs" {...props} />}>Browse jobs</ButtonLink>
      </section>
    </main>

    <footer className={styles.footer}>
      {/* The mark alone: no wordmark anywhere (owner). */}
      <span className={styles.footMark}><BrandMark size={20} /></span>
      <nav aria-label="Legal" className={styles.legal}>
        <Link to="/privacy" className={styles.footLink}>Privacy</Link>
        <Link to="/terms" className={styles.footLink}>Terms</Link>
        <Link to="/support" className={styles.footLink}>Support</Link>
      </nav>
    </footer>
  </div>;
}
