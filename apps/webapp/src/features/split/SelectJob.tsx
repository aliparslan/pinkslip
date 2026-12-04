import { useContext } from "react";
import { Text } from "../../ui";
import { ListLengthContext } from "./neighbours";
import styles from "./Split.module.css";

/** The empty side of the wide layout, before a job is open: one quiet line
 * and the key that opens the first job, once the list beside has jobs (an
 * empty search leaves the pane blank). */
export function SelectJob() {
  const jobs = useContext(ListLengthContext);
  return <div className={styles.placeholder}>
    {jobs > 0 && <Text role="subhead" tone="ink-3">Pick a job to read it here, or press J for the first.</Text>}
  </div>;
}
