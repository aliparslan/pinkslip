import styles from "./DateTile.module.css";

/** The app's date tile (apps/native/src/ui): the month small over the day. */
export function DateTile({ month, day }: { month: string; day: string }) {
  return <span className={styles.root} aria-hidden>
    <span className={styles.month}>{month}</span>
    <span className={styles.day}>{day}</span>
  </span>;
}
