import { Link } from "@tanstack/react-router";
import { ButtonLink } from "../../ui";
import styles from "./About.module.css";

export const ABOUT_DESCRIPTION = "Pinkslip finds internships, new grad and early-career software jobs on company career pages, alerts you when they open, and keeps your applications in one place.";

/** The public explainer, prerendered at build: the desktop page title over
 * the job page's reading text, as Privacy and Terms are set. */
export function About() {
  return <article className={styles.root}>
    <h1 className={styles.title}>Early-career jobs, straight from the source</h1>
    <p className={styles.lede}>
      Pinkslip checks company career pages every 15 minutes for internships, new grad and early-career software roles, and shows only the ones you can apply to.
    </p>
    <p className={styles.body}>Turn on alerts to hear about a role as soon as it opens. Save the promising ones, mark what you've applied to, and keep your resume ready for the next application.</p>
    <div className={styles.actions}>
      <ButtonLink variant="primary" size="small" render={(props) => <Link to="/jobs" {...props} />}>Browse jobs</ButtonLink>
    </div>
  </article>;
}
