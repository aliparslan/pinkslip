import { Redirect } from "expo-router";
import { TearSample } from "../../../../features/kit/TearSample";
import { redesignKitAvailable } from "../../../../features/redesign/flag";

export default function TearSampleScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <TearSample />;
}
