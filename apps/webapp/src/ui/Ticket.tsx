import { CaretRight, CheckCircle } from "@phosphor-icons/react";
import styles from "./Ticket.module.css";

export interface TicketFact {
  label: string;
  value: string;
  /** A check after the value: it matches your saved search. */
  matched?: boolean;
  /** A quieter line under the value ("Seattle, Austin and 3 more"). */
  detail?: string;
  /** Makes the detail line a button with a chevron (the full list of places). */
  onPress?: () => void;
}

export interface TicketProps {
  /** One or two facts per row (Level and Experience, Location, Pay and Visa). */
  rows: TicketFact[][];
  /** The stub under the perforation: posted, and where from. */
  stub?: string;
}

/**
 * `Ticket` from the app's kit (apps/native/src/ui/Ticket.tsx): the job's
 * facts printed on paper with a faint grain, a slight lift, and a stub
 * punched along its perforation, a notch bitten out of each side. The app's
 * tear on Apply comes with Apply for me (task 2); this is the resting ticket.
 * The page behind it shows through the holes, so it belongs on `--ui-bg`.
 */
export function Ticket({ rows, stub }: TicketProps) {
  return <div className={styles.ticket}>
    {rows.map((row, index) => <dl key={index} className={styles.row}>
      {row.map((fact) => <div key={fact.label} className={styles.fact}>
        <dt className={styles.label}>{fact.label}</dt>
        <dd className={styles.value}>
          <span>{fact.value}</span>
          {fact.matched && <CheckCircle size={16} className={styles.matched} role="img" aria-label="Matches your search" />}
        </dd>
        {fact.detail && <dd className={styles.detailItem}>
          {fact.onPress
            ? <button type="button" className={styles.detail} onClick={fact.onPress} aria-label={`${fact.detail}, show all`}>
              <span>{fact.detail}</span><CaretRight size={12} aria-hidden />
            </button>
            : <span className={styles.detail}>{fact.detail}</span>}
        </dd>}
      </div>)}
    </dl>)}
    {stub && <>
      <div className={styles.perforation} aria-hidden />
      <p className={styles.stub}>{stub}</p>
    </>}
  </div>;
}
