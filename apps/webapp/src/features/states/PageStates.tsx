import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowClockwise, Briefcase, Compass, WarningCircle } from "@phosphor-icons/react";
import { Button, ButtonLink, EmptyNote } from "../../ui";
import { reportError } from "../errors/ErrorEffects";

function ToJobs({ label, variant }: { label: string; variant: "primary" | "secondary" }) {
  return <ButtonLink variant={variant} size="small" render={(props) => <Link to="/jobs" {...props} />}>{label}</ButtonLink>;
}

export function NotFoundPage() {
  return <EmptyNote level={1} icon={Compass} title="Page not found" message="That link doesn't go anywhere. It may have moved.">
    <ToJobs label="Back to Jobs" variant="primary" />
  </EmptyNote>;
}

export function JobNotFoundPage() {
  return <EmptyNote level={1} icon={Briefcase} title="This job isn't available" message="It may have closed or been taken down by the company.">
    <ToJobs label="Browse jobs" variant="primary" />
  </EmptyNote>;
}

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
