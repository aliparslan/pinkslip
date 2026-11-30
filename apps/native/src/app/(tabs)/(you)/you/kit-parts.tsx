import { Redirect } from "expo-router";
import { redesignKitAvailable } from "../../../../features/redesign/flag";
import { KitParts } from "../../../../features/kit/KitParts";

export default function KitPartsScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <KitParts />;
}
