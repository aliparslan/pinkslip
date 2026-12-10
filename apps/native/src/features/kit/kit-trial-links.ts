import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { KIT_TRIALS, setKitTrial, type KitTrial } from "../../ui/kit-trial";

const TRIALS = Object.keys(KIT_TRIALS) as KitTrial[];

/** A link picks what's being judged: `pinkslip://you/kit-lines?fadeCurve=early`.
 * The Tracker sample takes the same, so a screenshot needs one link. */
export function useKitTrialLinks() {
  const params = useLocalSearchParams<Partial<Record<KitTrial, string>>>();
  const asked = TRIALS.map((id) => params[id] ?? "").join("|");
  useEffect(() => {
    for (const id of TRIALS) {
      const pick = params[id];
      if (pick && KIT_TRIALS[id].options.some((option) => option.id === pick)) setKitTrial(id, pick as never);
    }
  }, [asked]);
}
