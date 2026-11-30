import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { ButtonLink, Text, Ticket } from "../../ui";
import { BrandMark } from "../shell/BrandMark";
import { HeroTickets } from "./HeroTickets";
import { LandingJobs } from "./LandingJobs";
import { SentSample } from "./SentSample";
import { useReveal } from "./useReveal";
import styles from "./Landing.module.css";

/*
 * Headline options (owner, 2026-11-30: new, calm, one checkable subline):
 *
 *   A. "One place for your whole job search."
 *      Jobs are read from companies' own careers pages, and Apply for me
 *      keeps a copy of everything it sent.
 *   B. "Apply, then check what was sent."
 *      Apply for me fills in the company's form and keeps the answers and
 *      the resume it sent.
 *   C. "Jobs, applications and records, together."
 *      Each job comes from the employer's careers page; each application is
 *      saved with its answers.
 *
 * A is used: it names the calm (one place), and its subline is two facts a
 * visitor can check below, in the list and in the sent record.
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
];

const LEAVES_OUT = [
  "No ads.",
  "Pinkslip doesn't sell your data.",
  "Nothing is applied for until you start it.",
];

/** A section that rises into view the first time it's scrolled to. */
function Reveal({ className, labelledBy, flip, children }: { className: string; labelledBy: string; flip?: boolean; children: ReactNode }) {
  const [ref, shown] = useReveal<HTMLElement>();
  return <section ref={ref} className={`${className} ${styles.reveal}`} aria-labelledby={labelledBy}
    data-flip={flip || undefined} data-shown={shown || undefined}>{children}</section>;
}

/** The two ways in, used at the top and again at the end. Browse is the one
 * pink button; it needs no account. */
function Actions() {
  return <div className={styles.actions}>
    {/* A plain anchor: `/jobs` is wired where this page is mounted. */}
    <ButtonLink variant="primary" render={(props) => <a href="/jobs" {...props} />}>Browse jobs</ButtonLink>
    <ButtonLink variant="secondary" render={(props) => <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" {...props} />}>Get the iPhone app</ButtonLink>
  </div>;
}

/**
 * The page for someone arriving signed out (docs/web-landing-research-2026-11-30.md,
 * "For Pinkslip"): what Pinkslip is, real jobs on the page, the sent record,
 * what it leaves out, the price, the questions. Plain facts, no slogans,
 * Matter's restraint. It brings its own header, main and footer.
 */
export function Landing() {
  return <div className={styles.page}>
    <header className={styles.header}>
      <div className={styles.bar}>
        <a href="/" className={styles.brand} aria-label="Pinkslip home"><BrandMark size={28} /></a>
        <nav aria-label="Account" className={styles.nav}>
          <ButtonLink variant="plain" size="small" render={(props) => <Link to="/you/account" {...props} />}>Sign in</ButtonLink>
          <ButtonLink variant="secondary" size="small" render={(props) => <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" {...props} />}>Get the app</ButtonLink>
        </nav>
      </div>
    </header>

    <main id="main" className={styles.main}>
      <section className={styles.hero} aria-labelledby="landing-title">
        <div className={styles.heroCopy}>
          <h1 id="landing-title" className={styles.title}>One place for your whole job search.</h1>
          <p className={styles.lede}>
            Jobs are read from companies’ own careers pages, and Apply for me keeps a copy of everything it sent.
          </p>
          <Actions />
        </div>
        <HeroTickets />
      </section>

      <LandingJobs />

      <Reveal className={styles.split} labelledBy="landing-apply" flip>
        <div className={styles.copy}>
          <h2 id="landing-apply" className={styles.heading}>Apply, and see exactly what was sent.</h2>
          <p className={styles.body}>
            Apply for me fills in the company’s form with your resume and saved answers. Afterwards the answers, the file and the confirmation page stay on the job.
          </p>
        </div>
        <div className={styles.panel} data-carbon="">
          <SentSample />
        </div>
      </Reveal>

      <Reveal className={styles.column} labelledBy="landing-quiet">
        <h2 id="landing-quiet" className={styles.heading}>What Pinkslip doesn’t do</h2>
        <ul className={styles.plain}>
          {LEAVES_OUT.map((line) => <li key={line}><Text role="longText">{line}</Text></li>)}
        </ul>
        <p className={styles.note}>
          <Link to="/privacy" className={styles.link}>Read the privacy policy</Link>
        </p>
      </Reveal>

      <Reveal className={styles.column} labelledBy="landing-price">
        <h2 id="landing-price" className={styles.heading}>Price</h2>
        <div className={styles.priceTicket}>
          <Ticket rows={[
            [{ label: "Plan", value: "Free" }, { label: "Apply for me", value: "3 a week" }],
            [{ label: "Searching, saving and tracking", value: "Always free" }],
          ]} stub="No card needed" />
        </div>
      </Reveal>

      <Reveal className={styles.column} labelledBy="landing-questions">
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

      <Reveal className={styles.closing} labelledBy="landing-closing">
        <h2 id="landing-closing" className={styles.heading}>Start with the jobs. No account needed.</h2>
        <Actions />
      </Reveal>
    </main>

    <footer className={styles.footer}>
      <nav aria-label="Legal" className={styles.legal}>
        <Link to="/privacy" className={styles.footLink}>Privacy</Link>
        <Link to="/terms" className={styles.footLink}>Terms</Link>
        <Link to="/support" className={styles.footLink}>Support</Link>
      </nav>
    </footer>
  </div>;
}
