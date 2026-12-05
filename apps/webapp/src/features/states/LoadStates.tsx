import { ArrowClockwise, WarningCircle, CloudSlash } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Alert, Spinner } from "../../kit";
import { Button, EmptyNote } from "../../ui";
import styles from "./States.module.css";

/** A page or section that is still loading (the current `.page-loading`):
 * a centered spinner that fades in, so fast loads never flash it. */
export function PageLoading({ label = "Loading" }: { label?: string }) {
  return <div className={styles.loading} aria-busy="true"><Spinner size={20} label={label} /></div>;
}

interface RetryProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  /** Spinner on the retry button while the refetch runs. */
  retrying?: boolean;
}

/** A page whose data didn't load (`PageFailure.svelte`). `actions` adds a
 * way out, such as a link back. */
export function PageFailure({
  title = "Unable to load", message = "Check your connection and try again.", onRetry, retrying, level = 2, actions,
}: RetryProps & { level?: 1 | 2; actions?: ReactNode }) {
  return <EmptyNote level={level} alert icon={CloudSlash} title={title} message={message}>
    {(onRetry || actions) && <>
      {onRetry && <Button size="small" icon={ArrowClockwise} disabled={retrying} onClick={onRetry}>{retrying ? "Trying…" : "Try again"}</Button>}
      {actions}
    </>}
  </EmptyNote>;
}

/** One section of a page that didn't load (`InlineFailure.svelte`); the rest
 * of the page keeps working. */
export function InlineFailure({
  title = "Unable to load", message = "Check your connection and try again.", onRetry, retrying,
}: RetryProps) {
  return <Alert tone="error" icon={WarningCircle} title={title}
    action={onRetry && <Button size="small" icon={ArrowClockwise} disabled={retrying}
      onClick={onRetry}>{retrying ? "Trying…" : "Try again"}</Button>}>
    {message}
  </Alert>;
}
