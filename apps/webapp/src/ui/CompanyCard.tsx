import type { ReactElement, ReactNode } from "react";
import { CompanyLogo } from "./CompanyLogo";
import styles from "./CompanyCard.module.css";

export interface CompanyCardProps {
  name: string;
  domain?: string | null;
  /** One line under the name: "37 open · 3 new this week". */
  summary: string;
  /** Sits in the top corner (the bot mark where Pinkslip can apply). */
  mark?: ReactNode;
  /** `CompanyCardRole`s, its newest few. */
  children?: ReactNode;
  /** "34 more roles": a button at the foot that opens the company too. */
  more?: string;
  /** Open in the pane beside the grid. */
  open?: boolean;
  /** Stepped to with J and K. */
  current?: boolean;
  /** Finds the card when the keys step to it. */
  itemKey?: string;
  onOpen: () => void;
}

/**
 * A company in a grid (Companies, owner 2026-12-07): its logo, name and
 * counts as the button that opens it, then its newest roles, each a link to
 * the job, so what's open shows without a click.
 */
export function CompanyCard({ name, domain, summary, mark, children, more, open, current, itemKey, onOpen }: CompanyCardProps) {
  return <li className={styles.card} data-key={itemKey} data-open={open || undefined} data-current={current || undefined}>
    <button type="button" className={styles.head} data-marked={mark ? "" : undefined} onClick={onOpen}>
      <CompanyLogo name={name} domain={domain} size="card" />
      <span className={styles.name}>
        <span className={styles.title}>{name}</span>
        <span className={styles.summary}>{summary}</span>
      </span>
    </button>
    {mark && <span className={styles.mark}>{mark}</span>}
    {children && <ul className={styles.roles} aria-label={`Newest roles at ${name}`}>{children}</ul>}
    {more && <button type="button" className={styles.more} onClick={onOpen}>{more}</button>}
  </li>;
}

export interface CompanyCardRoleElementProps {
  className: string;
  children: ReactNode;
}

/** One of a card's roles: the title over where and how old, as a link the
 * screen makes (`render`). */
export function CompanyCardRole({ title, meta, render }: { title: string; meta?: string | null; render: (props: CompanyCardRoleElementProps) => ReactElement }) {
  return <li>{render({
    className: styles.role,
    children: <>
      <span className={styles.roleTitle}>{title}</span>
      {meta && <span className={styles.roleMeta}>{meta}</span>}
    </>,
  })}</li>;
}

export interface CompanyButtonProps {
  name: string;
  domain?: string | null;
  open?: boolean;
  current?: boolean;
  itemKey?: string;
  onClick: () => void;
}

/** A company's small logo and name as one quiet button, for a grid of names
 * (Companies' companies with nothing open). */
export function CompanyButton({ name, domain, open, current, itemKey, onClick }: CompanyButtonProps) {
  return <button type="button" className={styles.button} data-key={itemKey} data-open={open || undefined} data-current={current || undefined} onClick={onClick}>
    <CompanyLogo name={name} domain={domain} size="row" />
    <span>{name}</span>
  </button>;
}
