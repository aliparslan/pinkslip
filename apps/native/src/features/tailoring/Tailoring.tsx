import { router } from "expo-router";
import { EmptyState } from "../../ui";
import { YouPage } from "../redesign/you/Page";

/** Tailoring stays a coming-soon page until the feature is un-tabled (D7),
 * pointing to the resume it will work from. */
export function Tailoring() {
  return <YouPage title="Tailor resume">
    <EmptyState slips title="Coming soon" message="Tailored resumes for each job, built from your resume."
      action={{ label: "Open resume", onPress: () => router.push("/you/resume") }} />
  </YouPage>;
}
