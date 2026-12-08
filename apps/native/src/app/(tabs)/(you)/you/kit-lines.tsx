import { Redirect } from "expo-router";
import { redesignKitAvailable } from "../../../../features/redesign/flag";
import { KitLines } from "../../../../features/kit/KitLines";

export default function KitLinesScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <KitLines />;
}
