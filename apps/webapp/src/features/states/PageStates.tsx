import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowClockwise, Briefcase, Compass, WarningCircle } from "@phosphor-icons/react";
import { Button, ButtonLink, EmptyNote } from "../../ui";
import { reportError } from "../errors/ErrorEffects";

/** Back to Jobs, the way out of a page that has nothing to show. */
function ToJobs({ label, variant }: { label: string; variant: "primary" | "secondary" }) {
  return <ButtonLink variant={variant} size="small" render={(props) => <Link to="/jobs" {...props} />}>{label}</ButtonLink>;
}

/** Unknown paths. The server already answers these with a 404 status. */
export function NotFoundPage() {
  return <EmptyNote level={1} icon={Compass} title="Page not found" message="That link doesn't go anywhere. It may have moved.">
    <ToJobs label="Back to Jobs" variant="primary" />
  </EmptyNote>;
}

/** A job id that doesn't exist or is no longer listed (also a 404). */
export function JobNotFoundPage() {
  return <EmptyNote level={1} icon={Briefcase} title="This job isn't available" message="It may have closed or been taken down by the company.">
    <ToJobs label="Browse jobs" variant="primary" />
  </EmptyNote>;
}

/** Any route that throws while loading or rendering. Retry reloads the
 * route's data and clears the error. */
export function RouteErrorPage({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
    reportError(error);
  }, [error]);
  return <EmptyNote level={1} alert icon={WarningCircle} title="Something went wrong" message="This page didn't load. Try again, or come back in a minute.">
    <Button size="small" icon={ArrowClockwise} onClick={() => {
      reset();
      void router.invalidate();
    }}>Try again</Button>
    <ToJobs label="Back to Jobs" variant="secondary" />
  </EmptyNote>;
}
