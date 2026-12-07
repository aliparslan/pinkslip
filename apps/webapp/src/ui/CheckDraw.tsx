import styles from "./CheckDraw.module.css";

/** A check that draws itself, in the good colour: where Pinkslip's work
 * lands (the apply button's Applied, the live pill). Reduced motion: it's
 * just there. */
export function CheckDraw({ size = 20 }: { size?: number }) {
  return <svg className={styles.check} width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
    <path d="M4.5 10.6l3.6 3.6 7.4-8.4" pathLength={1} />
  </svg>;
}
