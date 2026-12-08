import { useLocalSearchParams } from "expo-router";
import { SampleWorkdaySignInsPage } from "../../../../features/kit/you-sample";
import { redesignKitAvailable } from "../../../../features/redesign/flag";
import { WorkdaySignInsPage } from "../../../../features/redesign/you/WorkdaySignInsPage";

/** You → Workday sign-ins. The kit opens two sample sites with `?sample=on`. */
export default function WorkdaySignInsScreen() {
  const { sample } = useLocalSearchParams<{ sample?: string }>();
  if (redesignKitAvailable && sample === "on") return <SampleWorkdaySignInsPage />;
  return <WorkdaySignInsPage />;
}
