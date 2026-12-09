import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  Button, Choice, ChoiceLink, Choices, ChoiceSwitch, CompanyLogo, GroupLabel, Icon, IconButton, JobRow, ListGroup, ListItem, SectionHeader, Segmented, SheetHeader, SheetModal, SheetStep, TabHeader, Text, useSheet,
} from "../../ui";
import { KIT_TRIALS, setKitTrial, useKitTrial, type KitTrialPick } from "../../ui/kit-trial";
import { KitPage } from "./KitPage";
import { KitSection as Section, kitStyles } from "./KitSection";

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
      <Choice title="Any" selected={picked.length === 0} onPress={() => setPicked([])} />
      {PLACES.map((place) => <Choice key={place} multiple title={place} selected={picked.includes(place)} onPress={() => toggle(place)} />)}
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
      {VISA.map((answer) => <Choice key={answer} title={answer} selected={picked === answer} onPress={() => setPicked(answer)} />)}
    </Choices>
    <Button fullWidth onPress={sheet.close}>Done</Button>
  </SheetStep>;
}

/** Dev-only: rows with no card round them and no lines between them, on a
 * page, in a sheet and in a feed, with the marks and the letter tile. */
export function KitLines() {
  const [sample, setSample] = useState<Sample | null>(null);
  // For screenshots: `pinkslip://you/kit-lines?open=menu&topEdge=fade` opens
  // a sample sheet and picks how a tab's top is drawn once it scrolls.
  const { open, topEdge, pinnedName } = useLocalSearchParams<{ open?: string; topEdge?: string; pinnedName?: string }>();
  const edge = useKitTrial("topEdge");
  const pinned = useKitTrial("pinnedName");
  useEffect(() => {
    if (open !== undefined) setSample(open === "menu" || open === "filter" || open === "one" ? open : null);
      if (topEdge && KIT_TRIALS.topEdge.options.some((option) => option.id === topEdge)) setKitTrial("topEdge", topEdge as KitTrialPick<"topEdge">);
    if (pinnedName && KIT_TRIALS.pinnedName.options.some((option) => option.id === pinnedName)) setKitTrial("pinnedName", pinnedName as KitTrialPick<"pinnedName">);
  }, [open, topEdge, pinnedName]);
  return <KitPage title="Lists and menus" style={kitStyles.screen} contentStyle={kitStyles.content}>
    <Section title="Being judged: the top of a tab, once it scrolls" flush>
      <View style={kitStyles.body}>
        <Segmented value={edge} onChange={(next) => setKitTrial("topEdge", next as KitTrialPick<"topEdge">)}
          segments={KIT_TRIALS.topEdge.options.map((option) => ({ value: option.id as string, label: option.label }))} />
        <Text role="footnote" tone="ink-3">{KIT_TRIALS.topEdge.options.find((option) => option.id === edge)?.detail ?? ""}</Text>
      </View>
    </Section>
    <Section title="Being judged: a tab's name, once it scrolls" flush>
      <View style={kitStyles.body}>
        <Segmented value={pinned} onChange={(next) => setKitTrial("pinnedName", next as KitTrialPick<"pinnedName">)}
          segments={KIT_TRIALS.pinnedName.options.map((option) => ({ value: option.id as string, label: option.label }))} />
        <Text role="footnote" tone="ink-3">{KIT_TRIALS.pinnedName.options.find((option) => option.id === pinned)?.detail ?? ""}</Text>
      </View>
    </Section>
    <Section title="A tab's name: 28, on the same line as the tab's button" flush>
      <View style={kitStyles.body}>
        <TabHeader title="Inbox" still />
        <TabHeader title="Tracker" still action={<IconButton icon="stats" label="Stats" onPress={() => undefined} />} />
      </View>
    </Section>
    <Section title="Section headers: the number and caret follow the words" flush>
      <SectionHeader title="Saved" count={4} leading={<Icon name="tracker" size={18} />} onPress={() => undefined} first />
      <SectionHeader title="New today" count={23} menu={[{ id: "new", title: "New today", checked: true, onSelect: () => undefined }, { id: "match", title: "Best match", onSelect: () => undefined }]} />
      <SectionHeader title="Fits your search" count={3} />
    </Section>

    <Section title="A group's label; a number only where rows are hidden">
      <View>
        <GroupLabel title="Answered" />
        <ListItem title="Graduation" value="May 2025" />
        <ListItem title="Earliest start" value="Now" accessory="pick" onPress={() => undefined} />
        <GroupLabel title="Up next" count={7} />
        <ListItem title="Stripe" value="Backend Engineer" />
        <ListItem title="6 more" accessory="chevron" onPress={() => undefined} />
      </View>
    </Section>

    <Section title="Lists on a page" flush>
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

    <Section title="Menus in a sheet">
      <View style={kitStyles.row}>
        <Button size="small" onPress={() => setSample("menu")}>A menu</Button>
        <Button size="small" onPress={() => setSample("filter")}>Pick several</Button>
        <Button size="small" onPress={() => setSample("one")}>Pick one</Button>
      </View>
    </Section>

    <Section title="Rows in a feed" flush>
      <View>
        <JobRow title="Software Engineer, New Grad" company="Ramp" facts="New York · $150k–$180k" age="2h" logo={{ name: "Ramp", color: "#1f6f43" }} onPress={() => undefined} />
        <JobRow title="Backend Engineer, Early Career" company="Figma" facts="San Francisco · $140k–$175k" age="3h" logo={{ name: "Figma" }} onPress={() => undefined} />
        <JobRow title="Software Engineer I, Platform" company="Datadog" facts="New York · $130k–$160k" age="4h" logo={{ name: "Datadog" }} onPress={() => undefined} />
      </View>
    </Section>

    <Section title="A company without a logo">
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
