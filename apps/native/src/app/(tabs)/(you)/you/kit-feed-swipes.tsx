import { Redirect } from "expo-router";
import { SwipeFeedLab } from "../../../../features/kit/SwipeFeedLab";
import { redesignKitAvailable } from "../../../../features/redesign/flag";

export default function SwipeFeedLabScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <SwipeFeedLab />;
}
