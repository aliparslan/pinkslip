import { Text } from "../../ui";
import styles from "./Split.module.css";

/** The empty side of the wide layout, before a job is open: one quiet line
 * and the key that opens the first job. */
export function SelectJob() {
  return <div className={styles.placeholder}>
    <Text role="subhead" tone="ink-3">Pick a job to read it here, or press J for the first.</Text>
  </div>;
}
