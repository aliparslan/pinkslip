import { Text } from "../../ui";
import styles from "./Today.module.css";

/** The empty side of Today's two panes. */
export function SelectToday() {
  return <div className={styles.pick}>
    <Text role="subhead" tone="ink-3">Pick something to see it here.</Text>
  </div>;
}
