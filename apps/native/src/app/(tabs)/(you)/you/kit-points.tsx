import { Redirect } from "expo-router";
import { redesignKitAvailable } from "../../../../features/redesign/flag";
import { KitPoints } from "../../../../features/kit/KitPoints";

export default function KitPointsScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <KitPoints />;
}
