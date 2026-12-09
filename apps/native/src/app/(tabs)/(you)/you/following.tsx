import { useLocalSearchParams } from "expo-router";
import { SampleFollowingPage } from "../../../../features/kit/you-sample";
import { redesignKitAvailable } from "../../../../features/redesign/flag";
import { FollowingPage } from "../../../../features/redesign/you/FollowingPage";

/** You → Following (from Your search). The kit opens three sample ones with
 * `?sample=on`. */
export default function FollowingScreen() {
  const { sample } = useLocalSearchParams<{ sample?: string }>();
  if (redesignKitAvailable && sample === "on") return <SampleFollowingPage />;
  return <FollowingPage />;
}
