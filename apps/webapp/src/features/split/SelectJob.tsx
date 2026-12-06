import { useContext } from "react";
import { Text } from "../../ui";
import { JobDetailOf } from "../job-detail/JobDetail";
import { useSplit } from "../jobs/split";
import { FirstJobContext, ListLengthContext } from "./neighbours";
import styles from "./Split.module.css";

/** The wide layout's job side before one is picked: the list's first job
 * (owner, 2026-12-05: "open the first one by default so the user isn't
 * looking at a mostly blank screen"), shown without changing the URL or
 * marking it read. With nothing in the list, one quiet line, or nothing. */
export function SelectJob() {
  const wide = useSplit();
  const first = useContext(FirstJobContext);
  const jobs = useContext(ListLengthContext);
  if (wide && first) return <JobDetailOf jobId={first} shownFirst />;
  return <div className={styles.placeholder}>
    {jobs > 0 && <Text role="subhead" tone="ink-3">Pick a job to read it here, or press J for the first.</Text>}
  </div>;
}
