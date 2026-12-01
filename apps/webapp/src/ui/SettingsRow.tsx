import { CaretRight } from "@phosphor-icons/react";
import type { ReactElement, ReactNode } from "react";
import styles from "./SettingsRow.module.css";

/** What a link row's own element gets, so a screen picks the router's `Link` or an anchor. */
export interface SettingsRowLinkProps {
  className: string;
  children: ReactNode;
}

export interface SettingsRowProps {
  /** Left out when the row is only a wide control (an editor). */
  label?: ReactNode;
  /** Under the label, at 13 in ink-3. */
  detail?: ReactNode;
  /** Something before the label: a company logo. */
  leading?: ReactNode;
  /** The value or control, on the right. */
  children?: ReactNode;
  /** `field` keeps a text field beside the label; `stack` puts a wide control (chips) under it. */
  layout?: "inline" | "field" | "stack";
  /** More under the row, full width: an editor opened from it. */
  below?: ReactNode;
  /** A line under the control, for a field that needs fixing. */
  error?: string | null;
  as?: "div" | "li";
  /** The whole row presses: a record to open, or (with `tone`) an action. */
  onClick?: () => void;
  /** The whole row is a link, with a caret. */
  render?: (props: SettingsRowLinkProps) => ReactElement;
  /** An action rather than a place: no caret. `danger` is plain red words. */
  tone?: "plain" | "danger";
  "aria-expanded"?: boolean;
}

/**
 * One row of a settings card: label left (14 ink) with its detail under it
 * (13 ink-3), the control or value right, padded 13 16, a hairline between
 * rows. It can open something (a caret) or be a red action.
 */
export function SettingsRow({
  label, detail, leading, children, layout = "inline", below, error, as = "div", onClick, render, tone, "aria-expanded": expanded,
}: SettingsRowProps) {
  const Root = as;
  const inner = <>
    {leading}
    <span className={styles.copy}>
      <span className={styles.label}>{label}</span>
      {detail && <span className={styles.detail}>{detail}</span>}
    </span>
    {layout !== "stack" && children && <span className={styles.control} data-field={layout === "field" || undefined}>{children}</span>}
    {(onClick || render) && !tone && <CaretRight size={14} weight="bold" aria-hidden className={styles.caret} />}
  </>;
  let body: ReactElement | null;
  if (render) body = render({ className: `${styles.body} ${styles.press}`, children: inner });
  else if (onClick) {
    body = <button type="button" className={`${styles.body} ${styles.press}`} data-tone={tone} aria-expanded={expanded} onClick={onClick}>{inner}</button>;
  } else if (layout === "stack" && label == null && !detail && !leading) body = null;
  else body = <div className={styles.body} data-layout={layout}>{inner}</div>;
  return <Root className={styles.root}>
    {body}
    {layout === "stack" && children && <div className={styles.stack}>{children}</div>}
    {below && <div className={styles.stack}>{below}</div>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </Root>;
}
