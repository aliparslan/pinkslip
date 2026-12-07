import { Redirect } from "expo-router";
import { RedesignGallery } from "../../../../features/kit/RedesignGallery";
import { redesignKitAvailable } from "../../../../features/redesign/flag";

export default function KitScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <RedesignGallery />;
}
