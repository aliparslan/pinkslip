import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import {
  Button, Choice, ChoiceLink, Choices, ChoiceSwitch, CompanyLogo, Icon, JobRow, ListGroup, ListItem, Segmented, SheetHeader, SheetModal,
  SheetStep, Text, useSheet,
} from "../../ui";
import { KIT_TRIALS, setKitTrial, useKitTrial, type KitTrial, type KitTrialPick } from "../../ui/kit-trial";
import { KitPage } from "./KitPage";
import { KitSection as Section, kitStyles } from "./KitSection";

/** One part's choices: today's first, then each way it could change. The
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

type Sample = "menu" | "filter" | "one";

/** A menu of rows that open something, with switches: Jobs' search. */
function MenuStep() {
  const sheet = useSheet();
  const [remote, setRemote] = useState(false);
  const [paid, setPaid] = useState(true);
  return <SheetStep id="menu">
    <SheetHeader title="Your search" />
    <Choices>
      <ChoiceLink title="Career stage" value="New grad, Early" onPress={() => undefined} />
      <ChoiceLink title="Roles" value="SWE, Frontend +2" onPress={() => undefined} />
      <ChoiceLink title="Places" value="New York, Remote" onPress={() => undefined} />
      <ChoiceLink title="Visa sponsorship" value="Not needed" onPress={() => undefined} />
    </Choices>
    <Choices>
      <ChoiceSwitch title="Remote only" value={remote} onChange={setRemote} />
      <ChoiceSwitch title="Shows its pay" value={paid} onChange={setPaid} />
    </Choices>
    <Button variant="primary" fullWidth onPress={sheet.close}>Save search</Button>
  </SheetStep>;
}

const PLACES = ["New York", "San Francisco", "Seattle", "Austin", "Remote"] as const;

/** A list to tick: a chip's drawer. */
function FilterStep() {
  const sheet = useSheet();
  const [picked, setPicked] = useState<string[]>(["New York", "Remote"]);
  const toggle = (place: string) => setPicked((now) => now.includes(place) ? now.filter((item) => item !== place) : [...now, place]);
  return <SheetStep id="filter">
    <SheetHeader title="Location" />
    <Choices>
      <Choice plain title="Any" selected={picked.length === 0} onPress={() => setPicked([])} />
      {PLACES.map((place) => <Choice key={place} plain multiple title={place} selected={picked.includes(place)} onPress={() => toggle(place)} />)}
    </Choices>
    <Button fullWidth onPress={sheet.close}>Done</Button>
  </SheetStep>;
}

const VISA = ["Not needed", "Needed now", "Needed later"] as const;

/** A list to pick one from. */
function OneStep() {
  const sheet = useSheet();
  const [picked, setPicked] = useState<string>("Not needed");
  return <SheetStep id="one">
    <SheetHeader title="Visa sponsorship" />
    <Choices>
      {VISA.map((answer) => <Choice key={answer} plain title={answer} selected={picked === answer} onPress={() => setPicked(answer)} />)}
    </Choices>
    <Button fullWidth onPress={sheet.close}>Done</Button>
  </SheetStep>;
}

/** Dev-only: the kit parts being judged (ui/kit-trial.ts), each with its
 * choices and a sample under them. A pick changes the whole app, so any
 * real list, sheet or feed shows it too. */
export function KitLines() {
  const [sample, setSample] = useState<Sample | null>(null);
  // For screenshots: `pinkslip://you/kit-lines?pageRows=open&open=menu` sets
  // picks and opens a sample, so every choice can be captured in a row.
  const asked = useLocalSearchParams<Partial<Record<KitTrial | "open", string>>>();
  const wanted = JSON.stringify(asked);
  useEffect(() => {
    const params = JSON.parse(wanted) as Partial<Record<string, string>>;
    for (const id of Object.keys(KIT_TRIALS) as KitTrial[]) {
      const pick = params[id];
      if (pick && KIT_TRIALS[id].options.some((option) => option.id === pick)) setKitTrial(id, pick as never);
    }
    if (params.open !== undefined) setSample(params.open === "menu" || params.open === "filter" || params.open === "one" ? params.open : null);
  }, [wanted]);
  return <KitPage title="Lines and boxes" style={kitStyles.screen} contentStyle={kitStyles.content}>
    <Section title="1 · Lists on a page" flush>
      <View style={styles.gutter}><Pick id="pageRows" /></View>
      <ListGroup header="Applying">
        <ListItem title="Resume" value="Ali_Resume.pdf" leading={<Icon name="resume" size={20} tone="ink-2" />} accessory="chevron" onPress={() => undefined} />
        <ListItem title="Answers" value="12 saved" leading={<Icon name="answers" size={20} tone="ink-2" />} accessory="chevron" onPress={() => undefined} />
        <ListItem title="Apply for me" detail="Up to 10 a day" leading={<Icon name="autoApply" size={20} tone="ink-2" />} accessory="switch" selected onToggle={() => undefined} />
      </ListGroup>
      <ListGroup surface="fill" header="Alerts" footer="A test goes to this iPhone.">
        <ListItem title="New postings" detail="As they arrive" accessory="switch" selected onToggle={() => undefined} />
        <ListItem title="Deadlines" value="A day before" accessory="chevron" onPress={() => undefined} />
        <ListItem title="Send a test" onPress={() => undefined} />
      </ListGroup>
    </Section>

    <Section title="2 · Menus in a sheet">
      <Pick id="sheetRows" />
      <View style={kitStyles.row}>
        <Button size="small" onPress={() => setSample("menu")}>A menu</Button>
        <Button size="small" onPress={() => setSample("filter")}>Pick several</Button>
        <Button size="small" onPress={() => setSample("one")}>Pick one</Button>
      </View>
    </Section>

    <Section title="3 · A row's caret">
      <Pick id="caret" />
    </Section>

    <Section title="4 · Pick one or pick several">
      <Pick id="tick" />
    </Section>

    <Section title="5 · Rows in a feed" flush>
      <View style={styles.gutter}><Pick id="feedRows" /></View>
      <View>
        <JobRow title="Software Engineer, New Grad" company="Ramp" facts="New York · $150k–$180k" age="2h" logo={{ name: "Ramp", color: "#1f6f43" }} onPress={() => undefined} />
        <JobRow title="Backend Engineer, Early Career" company="Figma" facts="San Francisco · $140k–$175k" age="3h" logo={{ name: "Figma" }} onPress={() => undefined} />
        <JobRow title="Software Engineer I, Platform" company="Datadog" facts="New York · $130k–$160k" age="4h" logo={{ name: "Datadog" }} onPress={() => undefined} />
      </View>
    </Section>

    <Section title="6 · A company without a logo">
      <Pick id="letterTile" />
      <View style={kitStyles.row}>
        <CompanyLogo name="Mercury" />
        <CompanyLogo name="Ramp" color="#1f6f43" />
        <CompanyLogo name="Vercel" size="page" />
        <CompanyLogo name="Plaid" size="card" />
      </View>
    </Section>

    <SheetModal open={sample !== null} onClosed={() => setSample(null)}>
      {sample === "filter" ? <FilterStep /> : sample === "one" ? <OneStep /> : <MenuStep />}
    </SheetModal>
  </KitPage>;
}

const styles = StyleSheet.create((theme) => ({
  pick: { gap: theme.ui.space["2"] },
  gutter: { paddingHorizontal: theme.ui.size.gutter },
}));
