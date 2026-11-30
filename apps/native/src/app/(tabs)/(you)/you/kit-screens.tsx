import { Redirect } from "expo-router";
import { redesignKitAvailable } from "../../../../features/redesign/flag";
import { KitScreens } from "../../../../features/kit/KitScreens";

export default function KitScreensScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <KitScreens />;
}
