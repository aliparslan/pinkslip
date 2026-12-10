import * as Updates from "expo-updates";
import { useEffect, useState, type ReactNode } from "react";
import { DevSettings } from "react-native";
import { Choice, Choices, Text, TypefaceScope } from "../../ui";
import { keepTypeface, loadTypefaces, pickedTypeface, TYPEFACES, type Typeface } from "../../ui/typefaces";
import { KitPage } from "./KitPage";
import { KitSection as Section, kitStyles } from "./KitSection";

/** The pick is read as the app starts, so the app starts again in it. */
function restart() {
  if (Updates.isEnabled) void Updates.reloadAsync();
  else DevSettings.reload();
}

/** The app's typeface, being judged: each row drawn in itself, and a tap
 * restarts the app in it. */
export function KitTypeface() {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { void loadTypefaces().then(() => setDrawn(true)); }, []);
  const applied = pickedTypeface()?.id;
  const pick = (id: string | undefined) => {
    if (id === applied) return;
    keepTypeface(id);
    restart();
  };
  const row = (typeface: Typeface): ReactNode => {
    const choice = <Choice key={typeface.id} title={typeface.name} detail={typeface.detail} selected={applied === typeface.id} onPress={() => pick(typeface.id)} />;
    return drawn ? <TypefaceScope key={typeface.id} regular={typeface.regular} medium={typeface.medium}>{choice}</TypefaceScope> : choice;
  };
  const asked = TYPEFACES.filter((typeface) => typeface.asked);
  const rest = TYPEFACES.filter((typeface) => !typeface.asked);
  return <KitPage title="Typeface" contentStyle={kitStyles.content}>
    <Section title="Being judged: the app's typeface. A tap restarts the app in it; Medium stands in for every heading.">
      <Choices>
        <TypefaceScope regular="UntitledSans-Regular" medium="UntitledSans-Medium">
          <Choice title="Untitled Sans" detail="Klim, today's" selected={applied === undefined} onPress={() => pick(undefined)} />
        </TypefaceScope>
      </Choices>
    </Section>
    {asked.length > 0 ? <Section title="The ones you named">
      <Choices>{asked.map(row)}</Choices>
    </Section> : null}
    {rest.length > 0 ? <Section title="The rest of Grilli Type">
      <Choices>{rest.map(row)}</Choices>
    </Section> : null}
    {TYPEFACES.length === 0 ? <Section>
      <Text tone="ink-3">This build has no trial typefaces in it.</Text>
    </Section> : null}
  </KitPage>;
}
