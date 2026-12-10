import { Redirect } from "expo-router";
import { redesignKitAvailable } from "../../../../features/redesign/flag";
import { KitTypeface } from "../../../../features/kit/KitTypeface";

export default function KitTypefaceScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <KitTypeface />;
}
