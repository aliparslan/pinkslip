import { useLocalSearchParams } from "expo-router";
import { SamplePersonPage } from "../../../../features/kit/outreach-sample";
import { redesignKitAvailable } from "../../../../features/redesign/flag";
import { PersonPage } from "../../../../features/redesign/outreach/PersonPage";
import { TabBarFollowsTransition } from "../../../../ui";

/** A person you've written to, or are about to. */
export default function PersonScreen() {
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  // The bar leaves and comes back with the list under it, as on a job's page:
  // stepping aside alone brought it back a beat after a swipe back had
  // finished (2026-11-27).
  return <>
    <TabBarFollowsTransition />
    {threadId.startsWith("sample-") && redesignKitAvailable ? <SamplePersonPage threadId={threadId} /> : <PersonPage threadId={threadId} />}
  </>;
}
