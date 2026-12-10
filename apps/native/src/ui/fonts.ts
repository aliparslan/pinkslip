import * as Font from "expo-font";
import { useSyncExternalStore } from "react";
import type { TextStyle } from "react-native";
import { pickedTypeface, typefaceSources } from "./typefaces";

/**
 * The app draws in Untitled Sans the whole way through, as the website does
 * (owner, 2026-12-04: no more Founders, just Untitled; shipped to the owner's
 * phone to see it while the licence is bought). Display is Untitled Medium,
 * text Regular and Medium, and the stub's stamps Untitled with even-width
 * digits. These are the trial cuts (about 67 characters), so iOS draws
 * missing punctuation in the system font. Buy the app licence before an App
 * Store build ships them.
 *
 * `face` is the one switch: each role's family (each file is its own
 * weight). To go back to SF, point each role at "System" with a weight and
 * make loadUiFonts resolve without loading.
 */
export const klim = {
  display: "UntitledSans-Medium",
  text: "UntitledSans-Regular",
  textMedium: "UntitledSans-Medium",
  stamp: "UntitledSans-Medium",
  stampDetail: "UntitledSans-Regular",
} as const;

type Face = Pick<TextStyle, "fontFamily" | "fontWeight" | "fontVariant">;

// A typeface being judged in Kit takes every role (ui/typefaces.ts).
const trial = pickedTypeface();
const families: Record<keyof typeof klim, string> = trial
  ? { display: trial.medium, text: trial.regular, textMedium: trial.medium, stamp: trial.medium, stampDetail: trial.regular }
  : klim;

// No weight: each file is its own weight, and a weight on a named family
// can send iOS looking for a face that isn't there.
export const face = {
  display: { fontFamily: families.display, fontWeight: undefined },
  text: { fontFamily: families.text, fontWeight: undefined },
  textMedium: { fontFamily: families.textMedium, fontWeight: undefined },
  stamp: { fontFamily: families.stamp, fontWeight: undefined, fontVariant: ["tabular-nums"] },
  stampDetail: { fontFamily: families.stampDetail, fontWeight: undefined, fontVariant: ["tabular-nums"] },
} as const satisfies Record<keyof typeof klim, Face>;

let loaded = false;
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

/** Loads the two Untitled files once, and a typeface being judged with them.
 * Text draws in the system font until they land. */
export function loadUiFonts(): Promise<void> {
  loading ??= Font.loadAsync({
    [klim.text]: require("../../assets/fonts/UntitledSans-Regular.otf"),
    [klim.textMedium]: require("../../assets/fonts/UntitledSans-Medium.otf"),
    ...(trial ? typefaceSources([trial]) : {}),
  }).then(() => {
    loaded = true;
    for (const listener of listeners) listener();
  }, () => { loading = undefined; });
  return loading;
}

/** True once Untitled has loaded, so text and fields take its families. */
export function useUiFontsLoaded(): boolean {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => loaded);
}
