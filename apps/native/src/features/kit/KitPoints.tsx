import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import {
  Button, CompanyLogo, Explainer, ListGroup, ListItem, Segmented, SheetHeader, SheetModal, SheetStep, Text, useSheet,
} from "../../ui";
import { KIT_TRIALS, setKitTrial, useKitTrial, type KitTrial, type KitTrialPick } from "../../ui/kit-trial";
import { logoUri } from "../jobs/CompanyLogo";
import { KitPage } from "./KitPage";
import { KitSection as Section, kitStyles } from "./KitSection";

/** One point's choices: today's first, then each way it could change. The
 * pick applies everywhere in the app at once and is kept on this phone. */
function Pick<T extends KitTrial>({ id }: { id: T }) {
  const pick = useKitTrial(id);
  const options = KIT_TRIALS[id].options;
  return <View style={styles.pick}>
    <Segmented value={pick} onChange={(next) => setKitTrial(id, next as KitTrialPick<T>)}
      segments={options.map((option) => ({ value: option.id as string, label: option.label }))} />
    <Text role="footnote" tone="ink-3">{options.find((option) => option.id === pick)?.detail ?? ""}</Text>
  </View>;
}

const HELP = {
  lede: "Most Workday sites want an account before you can apply. Pinkslip makes one the first time, then signs you in every time after.",
  paragraphs: [
    { lead: "The password.", text: "A long, random one made on this iPhone, used with your resume's email." },
    { lead: "Why it's safe.", text: "Passwords stay in this iPhone's Keychain. They're never sent to Pinkslip or synced to iCloud. Each one is used on its own site only, and copying one asks for Face ID." },
    { lead: "Needs a password.", text: "A row with a warning has none kept yet. Add one from its menu." },
  ],
} as const;

type Sample = "help" | "ask" | "menu";

function HelpStep() {
  const sheet = useSheet();
  return <SheetStep id="help">
    <SheetHeader title="How sign-ins work" />
    <Explainer lede={HELP.lede} paragraphs={HELP.paragraphs} />
    <Button fullWidth onPress={sheet.close}>Got it</Button>
  </SheetStep>;
}

function AskStep() {
  const sheet = useSheet();
  return <SheetStep id="ask">
    <SheetHeader title="Did you apply?" />
    <Text tone="ink-2">Stripe · Software Engineer, New Grad</Text>
    <View style={styles.answers}>
      <Button variant="primary" fullWidth onPress={sheet.close}>Yes, I applied</Button>
      <Button fullWidth onPress={sheet.close}>Not yet</Button>
    </View>
  </SheetStep>;
}

function MenuStep() {
  const sheet = useSheet();
  return <SheetStep id="menu">
    <SheetHeader title="Your search" />
    <View style={styles.inSheet}>
      <ListGroup>
        <ListItem title="Career stage" value="New grad" accessory="chevron" onPress={() => undefined} />
        <ListItem title="Roles" value="4" accessory="chevron" onPress={() => undefined} />
        <ListItem title="Visa sponsorship" value="Not needed" accessory="chevron" onPress={() => undefined} />
      </ListGroup>
    </View>
    <Button fullWidth onPress={sheet.close}>Done</Button>
  </SheetStep>;
}

const LOGOS = [
  { name: "NVIDIA", domain: "nvidia.com" },
  { name: "Blue Origin", domain: "blueorigin.com" },
  { name: "Crusoe", domain: "crusoe.ai" },
  { name: "OpenAI", domain: "openai.com" },
  { name: "Lyft", domain: "lyft.com" },
] as const;

/** Dev-only: the Dec 8 kit points (ui/kit-trial.ts), each with its choices
 * and a sample under them. A pick changes the whole app, so any real sheet,
 * list or row shows it too. */
export function KitPoints() {
  const [sample, setSample] = useState<Sample | null>(null);
  // For screenshots: `pinkslip://you/kit-points?sheetTitle=title2&open=help`
  // sets picks and opens a sample, so every choice can be captured in a row.
  const asked = useLocalSearchParams<Partial<Record<KitTrial | "open", string>>>();
  const wanted = JSON.stringify(asked);
  useEffect(() => {
    const params = JSON.parse(wanted) as Partial<Record<string, string>>;
    for (const id of Object.keys(KIT_TRIALS) as KitTrial[]) {
      const pick = params[id];
      if (pick && KIT_TRIALS[id].options.some((option) => option.id === pick)) setKitTrial(id, pick as never);
    }
    if (params.open !== undefined) setSample(params.open === "help" || params.open === "ask" || params.open === "menu" ? params.open : null);
  }, [wanted]);
  const lastLine = useKitTrial("lastLine");
  return <KitPage title="Kit points" style={kitStyles.screen} contentStyle={kitStyles.content}>
    <Section title="1 · Sheet title">
      <Pick id="sheetTitle" />
    </Section>
    <Section title="2 · Room above a sheet's first line">
      <Pick id="sheetTop" />
      <View style={kitStyles.row}>
        <Button size="small" onPress={() => setSample("help")}>An explainer</Button>
        <Button size="small" onPress={() => setSample("ask")}>A question</Button>
        <Button size="small" onPress={() => setSample("menu")}>A menu</Button>
      </View>
    </Section>

    <Section title="3 · Gray button">
      <Pick id="secondaryFill" />
      <Button fullWidth>Got it</Button>
      <View style={styles.onSheet}>
        <Button fullWidth>Got it</Button>
        <View style={kitStyles.row}>
          <Button icon="save">Save</Button>
          <Button size="small">Small</Button>
          <Button size="small" disabled>Disabled</Button>
        </View>
      </View>
      <Text role="footnote" tone="ink-3">On the page, then on a sheet's colour. Disabled keeps today's gray in each.</Text>
    </Section>

    <Section title="4 · Logo tile edge">
      <Pick id="logoEdge" />
      <View style={kitStyles.row}>
        {LOGOS.map((logo) => <CompanyLogo key={logo.domain} name={logo.name} uri={logoUri(logo.domain)} />)}
        <CompanyLogo name="Ramp" color="#1f6f43" />
        <CompanyLogo name="Acme" />
      </View>
      <View style={[kitStyles.row, styles.onSheet]}>
        {LOGOS.map((logo) => <CompanyLogo key={logo.domain} name={logo.name} uri={logoUri(logo.domain)} />)}
        <CompanyLogo name="Ramp" color="#1f6f43" />
        <CompanyLogo name="Acme" />
      </View>
    </Section>

    <Section title="5 · Lines in a gray card" flush>
      <View style={styles.gutter}><Pick id="dividerEnd" /></View>
      <ListGroup surface="fill">
        <ListItem title="New postings" detail="As they arrive" accessory="switch" selected onToggle={() => undefined} />
        <ListItem title="Deadlines" value="A day before" accessory="chevron" onPress={() => undefined} />
        <ListItem title="Replies" value="At once" accessory="chevron" onPress={() => undefined} />
      </ListGroup>
    </Section>

    <Section title="6 · A paragraph's last line">
      <Pick id="lastLine" />
      {/* Keyed by the pick: Text reads it as it draws, without subscribing. */}
      <View key={lastLine} style={styles.onSheet}>
        <Explainer lede={HELP.lede} paragraphs={HELP.paragraphs} />
      </View>
    </Section>

    <SheetModal open={sample !== null} onClosed={() => setSample(null)}>
      {sample === "ask" ? <AskStep /> : sample === "menu" ? <MenuStep /> : <HelpStep />}
    </SheetModal>
  </KitPage>;
}

const styles = StyleSheet.create((theme) => ({
  pick: { gap: theme.ui.space["2"] },
  answers: { gap: theme.ui.space["2"] },
  gutter: { paddingHorizontal: theme.ui.size.gutter },
  // A sheet's own colour and side padding, to judge a part as a sheet holds it.
  // A whole point of border, not a hairline: a third of a point put the text
  // inside on a fraction, and its last line lost its end.
  onSheet: {
    gap: theme.ui.space["3"],
    padding: theme.ui.space["5"],
    borderRadius: theme.ui.radius.card,
    borderCurve: "continuous",
    backgroundColor: theme.ui.color.sheet,
    borderWidth: 1,
    borderColor: theme.ui.color.separator,
  },
  // ListGroup brings its own 16 gutter; a sheet's padding is already there.
  inSheet: { marginHorizontal: -theme.ui.space["4"] },
}));
