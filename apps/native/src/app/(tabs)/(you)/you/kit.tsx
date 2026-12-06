import { Redirect, Stack } from "expo-router";
import { KitGallery } from "../../../../features/kit/KitGallery";
import { redesignKitAvailable } from "../../../../features/redesign/flag";

export default function KitScreen() {
  if (!redesignKitAvailable) return <Redirect href="/you" />;
  return <>
    <Stack.Screen options={{ title: "Kit" }} />
    <KitGallery />
  </>;
}
