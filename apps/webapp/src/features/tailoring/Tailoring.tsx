import { Link, useMatches } from "@tanstack/react-router";
import { Sparkle } from "@phosphor-icons/react";
import { ButtonLink, EmptyNote, SettingsPage } from "../../ui";

/** Tailoring stays a placeholder (D7) until the feature is un-tabled: the
 * coming-soon signal is intentional. Used by /profile/tailoring and /tailor/:id. */
export function Tailoring() {
  const page = useMatches({ select: (matches) => matches.at(-1)?.staticData.page });
  return <SettingsPage title={page?.title ?? "Tailoring"}>
    <EmptyNote icon={Sparkle} title="Coming soon"
      message="Pinkslip will tailor your resume to each job, using only what's already on it.">
      <ButtonLink size="small" render={(props) => <Link to="/profile/resume" {...props} />}>Review your resume</ButtonLink>
    </EmptyNote>
  </SettingsPage>;
}
