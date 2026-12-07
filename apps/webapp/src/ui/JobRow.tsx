import { useLayoutEffect, useRef, type ReactElement, type ReactNode } from "react";
import { BotMark } from "./BotMark";
import { CompanyLogo } from "./CompanyLogo";
import styles from "./JobRow.module.css";

/**
 * How the row lays out in a wide list (the `joblines` container, set by the
 * screen): `app` is always the app's own row; `line` is one line at the
 * kit's list-row height once the list is wide enough (owner, 2026-11-29,
 * over the app's row and a tighter 36). A narrow list always gets the app's
 * row. Beside an open job the list is narrow and takes Matter's desktop
 * row, `two` (owner, 2026-11-30, over a single line): the title over
 * company, place and pay, 54 high, beside a logo as tall as both lines.
 */
export type JobRowDensity = "app" | "line" | "two";

/** What the row's own element gets, so a screen can make it a link. */
export interface JobRowElementProps {
  className: string;
  "data-density": JobRowDensity;
  "data-unread"?: true;
  "data-last"?: true;
  "data-bare"?: true;
  "aria-current"?: "page";
  "data-picked"?: true;
  children: ReactNode;
}

export interface JobRowProps {
  title: string;
  company: string;
  domain?: string | null;
  place?: string | null;
  pay?: string | null;
  /** How old the posting is: 2h, 3d. */
  age?: string | null;
  /** The age said in full for screen readers: "Posted 2h ago". */
  ageLabel?: string;
  /** You haven't opened it yet: the title is Medium, and nothing else changes. */
  unread?: boolean;
  /** Open beside the list. */
  selected?: boolean;
  /** One of several picked together: the open row's fill, without being the open page. */
  picked?: boolean;
  /** Pinkslip can send this one: the bot mark, named for screen readers and on hover. */
  sends?: string;
  /** Stands in the logo's place (Today's date tile for what is coming up). */
  leading?: ReactNode;
  /** In one company's own list (its pane, its page): no logo and no company
   * name, which every row would repeat; the facts start with the place. */
  bare?: boolean;
  /** The last row of its section has no line under it. */
  last?: boolean;
  density?: JobRowDensity;
  render: (props: JobRowElementProps) => ReactElement;
}

/**
 * Jobs' row from the app's kit (apps/native/src/ui/JobRow.tsx): the title
 * first, in Subhead, Medium while unread; then the company with the place
 * and pay in ink-2; the age at the right in ink-3. The 40pt logo sits on the
 * 16 margin, and text and separators start on the 68 line.
 *
 * A computer has room the phone doesn't, so in a wide list the same parts
 * sit on one line, in columns of fixed widths with only the title stretching,
 * so each column's edge lines up down the list (owner, 2026-11-20). The age
 * ends on the same edge as a section's count. The roles, tones and colours
 * don't change.
 *
 * The bot mark sits in front of the age, as the app keeps its dot by the age
 * (owner, 2026-11-20, over a column before the title). The two are one
 * cluster (`data-row-end`), so a screen can put the row's actions in its
 * place on hover.
 */
export function JobRow({ title, company, domain, place, pay, age, ageLabel, unread, selected, picked, sends, leading, bare, last, density = "line", render }: JobRowProps) {
  // The title fades out only when it's actually cut short (owner, 2026-11-30:
  // a fade on a title that fits read as a rendering fault). Checked again
  // whenever the title's box changes, so dragging the list wider unfades it.
  // The fade grows with how much is hidden (`--_cut`, full from 40 hidden),
  // so it eases away as the title comes to fit rather than vanishing at the
  // last pixel (owner, 2026-12-04).
  const titleRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = titleRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const check = () => {
      const hidden = node.scrollWidth - node.clientWidth;
      if (hidden > 1) {
        node.dataset.cut = "";
        node.style.setProperty("--_cut", String(Math.min(hidden / 40, 1)));
      } else {
        delete node.dataset.cut;
        node.style.removeProperty("--_cut");
      }
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(node);
    // The web font, unread's medium weight and the density change the
    // text's width but not the title's box, so each measures again.
    let live = true;
    void document.fonts?.ready.then(() => { if (live) check(); });
    return () => { live = false; observer.disconnect(); };
  }, [title, unread, density]);
  const bot = sends ? <span className={styles.bot} title={sends}><BotMark size={16} label={sends} /></span> : null;
  return render({
    className: styles.row,
    "data-density": density,
    "data-unread": unread || undefined,
    "data-last": last || undefined,
    "data-bare": bare || undefined,
    "aria-current": selected ? "page" : undefined,
    "data-picked": picked || undefined,
    children: <>
      {!bare && <span className={styles.logo}>{leading ? <span className={styles.leading}>{leading}</span> : <CompanyLogo name={company} domain={domain} />}</span>}
      <span className={styles.text}>
        <span className={styles.lead}>
          <span ref={titleRef} className={styles.title}>{unread && <span className={styles.hidden}>Unread, </span>}{title}</span>
          <span className={styles.end} data-row-end="">
            {bot}
            {age && <span className={styles.age}>
              <span aria-hidden={ageLabel ? true : undefined}>{age}</span>
              {ageLabel && <span className={styles.hidden}>{ageLabel}</span>}
            </span>}
          </span>
        </span>
        <span className={styles.facts}>
          {!bare && <span className={styles.company}>{company}</span>}
          {place && <span className={styles.place}>{place}</span>}
          {pay && <span className={styles.pay}>{pay}</span>}
        </span>
      </span>
    </>,
  });
}
