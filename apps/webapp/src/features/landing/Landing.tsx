import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { siGithub } from "simple-icons";
import { ButtonLink } from "../../ui";
import { AppleMark } from "../account/AppleMark";
import { BrandMark } from "../shell/BrandMark";
import { LandingMore, LandingPlans } from "./LandingPlans";
import { LandingSteps } from "./LandingSteps";
import { LandingWindow } from "./LandingWindow";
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
const GITHUB_URL = "https://github.com/aliparslan/pinkslip";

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
    answer: "Searching, saving and keeping track of jobs are free, and Apply for me sends 3 applications a week. Pro and Unlimited send more; their prices are under Plans.",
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

/** The capsule bar, floating over the page (airbnb.tech's): the mark, the
 * two places a visitor can go without an account, and GitHub and Sign in on
 * the right. No Search here (owner, 2026-12-04: it made no sense on the
 * landing page). */
function Bar() {
  return <header className={styles.header}>
    <div className={styles.capsule}>
      {/* The mark with its name, on this bar only (owner, 2026-12-04: try a
          wordmark here; elsewhere the mark stays alone). */}
      <a href="/" className={styles.brand} aria-label="Pinkslip home">
        <BrandMark size={28} /><span className={styles.wordmark} aria-hidden>Pinkslip</span>
      </a>
      <nav aria-label="Pages" className={styles.pages}>
        <Link to="/jobs" className={styles.link}>Jobs</Link>
        <Link to="/companies" className={styles.link}>Companies</Link>
      </nav>
      <nav aria-label="Account" className={styles.nav}>
        {/* One way to the app in view: the hero's button (owner, Nov 30:
            Browse jobs first, the App Store second). */}
        {/* The source is public: GitHub's own mark, as airbnb.tech's bar has. */}
        <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className={styles.iconLink} aria-label="Pinkslip on GitHub">
          <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden><path d={siGithub.path} fill="currentColor" /></svg>
        </a>
        <Link to="/you/account" className={styles.link}>Sign in</Link>
      </nav>
    </div>
  </header>;
}

export function Landing() {
  // Once the intro has played, coming back to this page within the visit
  // (in the site) shows it at rest, as a reload already does (theme.js).
  useEffect(() => {
    const done = window.setTimeout(() => { document.documentElement.dataset.introSeen = ""; }, 1600);
    return () => window.clearTimeout(done);
  }, []);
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

      <section className={styles.section} aria-labelledby="landing-steps">
        <LandingSteps headingId="landing-steps" />
      </section>

      <section className={styles.section} aria-labelledby="landing-more">
        <LandingMore headingId="landing-more" />
      </section>

      <section className={styles.section} aria-labelledby="landing-plans" id="plans">
        <LandingPlans headingId="landing-plans" />
      </section>

      <section className={`${styles.section} ${styles.questions}`} aria-labelledby="landing-questions">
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
      </section>

      <section className={styles.band} aria-labelledby="landing-closing">
        <div className={styles.bandRow}>
          <h2 id="landing-closing" className={styles.bandTitle}>Start with the jobs. <span className={styles.bandRest}>No account needed.</span></h2>
          <ButtonLink variant="primary" render={(props) => <Link to="/jobs" {...props} />}>Browse jobs</ButtonLink>
        </div>
      </section>
    </main>

    <footer className={styles.footer}>
      {/* The mark alone: no wordmark anywhere (owner). */}
      <span className={styles.footMark}><BrandMark size={24} /></span>
      <nav aria-label="Legal" className={styles.legal}>
        <Link to="/privacy" className={styles.footLink}>Privacy</Link>
        <Link to="/terms" className={styles.footLink}>Terms</Link>
        <Link to="/support" className={styles.footLink}>Support</Link>
      </nav>
    </footer>
  </div>;
}
