import { Link } from "@tanstack/react-router";
import { Bell, CalendarPlus, Check, EnvelopeSimple, IdentificationBadge, Sparkle } from "@phosphor-icons/react";
import { PLAN_ALLOWANCES, PRO_PRICES_USD } from "@pinkslip/domain/plans";
import { ButtonLink } from "../../ui";
import styles from "./LandingPlans.module.css";

const APP_STORE_URL = "https://apps.apple.com/us/app/pinkslip-job-search-apply/id6775630865";

/* The rest of what Pinkslip does, each said as what it does for you. */
const MORE = [
  { icon: IdentificationBadge, name: "Recruiter emails", line: "Write to the recruiter, with follow-ups that send themselves." },
  { icon: EnvelopeSimple, name: "Email tracking", line: "Company replies move your Tracker for you." },
  { icon: Sparkle, name: "Resume tailoring", line: "Your resume, shaped to each job." },
  { icon: CalendarPlus, name: "Events", line: "Career fairs and recruiting events near you." },
  { icon: Bell, name: "Job alerts", line: "New jobs that fit your search, as they post." },
] as const;

export function LandingMore({ headingId }: { headingId: string }) {
  return <div className={styles.more}>
    <h2 id={headingId} className={styles.heading}>And the rest of the search? <span className={styles.rest}>Pinkslip handles it too.</span></h2>
    <ul className={styles.items}>
      {MORE.map((item) => <li key={item.name}>
        <span className={styles.itemIcon} aria-hidden><item.icon size={16} /></span>
        <span className={styles.itemName}>{item.name}</span>
        <span className={styles.itemLine}>{item.line}</span>
      </li>)}
    </ul>
  </div>;
}

const free = PLAN_ALLOWANCES.free.auto_apply_send;
const pro = PLAN_ALLOWANCES.pro.auto_apply_send;
const per = (rule: { limit: number; per: "day" | "week" }) => `${rule.limit} a ${rule.per}`;

/** A placeholder price (owner, 2026-12-04: "just put in a placeholder price
 * that makes sense generally for now"); the plan isn't in shared/plans yet. */
const UNLIMITED_MONTH_USD = 39;

const PLANS = [
  {
    name: "Free",
    price: "$0",
    note: "Everything to run a search.",
    features: ["Jobs from companies’ own career pages", "Alerts for new jobs", "Tracker and Today", `Apply for me, ${per(free)}`],
    action: <ButtonLink variant="secondary" size="small" render={(props) => <Link to="/jobs" {...props} />}>Browse jobs</ButtonLink>,
  },
  {
    name: "Pro",
    price: `$${PRO_PRICES_USD.month}`,
    period: `a month, or $${PRO_PRICES_USD.week} a week`,
    note: "For a search in full swing.",
    features: ["Everything in Free", `Apply for me, ${per(pro)}`, "Got the job? Pinkslip offers to end Pro"],
    action: <ButtonLink variant="secondary" size="small" render={(props) => <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" {...props} />}>On the iPhone app</ButtonLink>,
  },
  {
    name: "Unlimited",
    price: `$${UNLIMITED_MONTH_USD}`,
    period: "a month",
    note: "For applying everywhere at once.",
    features: ["Everything in Pro", "Apply for me, no limit", "Recruiter emails and follow-ups, no limit", "Resume tailoring, no limit"],
    action: <ButtonLink variant="secondary" size="small" render={(props) => <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" {...props} />}>On the iPhone app</ButtonLink>,
  },
] as const;

export function LandingPlans({ headingId }: { headingId: string }) {
  return <div className={styles.plans}>
    <h2 id={headingId} className={styles.heading}>Plans. <span className={styles.rest}>Free covers the whole search.</span></h2>
    <ul className={styles.tiers}>
      {PLANS.map((plan) => <li key={plan.name} className={styles.tier}>
        <div className={styles.tierHead}>
          <h3 className={styles.tierName}>{plan.name}</h3>
        </div>
        <p className={styles.price}>
          <span className={styles.amount}>{plan.price}</span>
          {"period" in plan && <span className={styles.period}>{plan.period}</span>}
        </p>
        <p className={styles.note}>{plan.note}</p>
        <ul className={styles.features}>
          {plan.features.map((feature) => <li key={feature}><Check size={14} weight="bold" aria-hidden />{feature}</li>)}
        </ul>
        <div className={styles.tierAction}>{plan.action}</div>
      </li>)}
    </ul>
  </div>;
}
