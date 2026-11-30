import type { CSSProperties } from "react";
import { CompanyLogo } from "./CompanyLogo";
import styles from "./LiveLine.module.css";

export interface LiveLineProps {
  /** Whose logo leads; none for a run of several. */
  company?: string;
  domain?: string | null;
  words: string;
  /** What to do next, in the accent: Answer, Enter, Finish. */
  action?: string;
  /** A quieter word after the rest. */
  detail?: string;
  /** How far along, 0 to 1: a gray fill grows behind the words. */
  share?: number;
  /** Opens the job; without it the line only says. */
  onPress?: () => void;
}

/**
 * The live bar for the website (apps/native `LiveBar`): one line at the foot
 * of a list while Pinkslip applies, saying what's going and how far, or the
 * one thing that needs you. A single button, so it opens the job it's about.
 * The fill grows as ApplyButton's does.
 */
export function LiveLine({ company, domain, words, action, detail, share, onPress }: LiveLineProps) {
  return <button type="button" className={styles.root} disabled={!onPress} onClick={onPress}
    style={share === undefined ? undefined : { "--_fill": share } as CSSProperties}>
    {share !== undefined && <span className={styles.fill} aria-hidden />}
    {company && <span className={styles.logo}><CompanyLogo name={company} domain={domain} size="stack" /></span>}
    <span className={styles.words}>{words}</span>
    {action && <span className={styles.action}>{action}</span>}
    {detail && <span className={styles.detail}>{detail}</span>}
  </button>;
}
