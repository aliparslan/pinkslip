import { BookmarkSimple, EyeSlash } from "phosphor-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import {
  ApplyButton, Badge, Button, Chip, IconButton, JobRow, ListGroup, ListItem, PunchCard, SectionHeader, Text, Ticket, toast, type ApplyState,
} from "../../ui";
import { SwipeRow } from "../../kit";
import { KitPage } from "./KitPage";
import { KitSection as Section, kitStyles } from "./KitSection";

const facts = [
  [{ label: "Level", value: "New grad" }, { label: "Pay", value: "$145k–$175k" }],
  [{ label: "Location", value: "Remote (US)" }],
  [{ label: "Visa sponsorship", value: "Yes" }, { label: "Experience", value: "0–1 years" }],
];

/** Dev-only: the redesign kit's parts (src/ui) in their states. */
export function KitParts() {
  const [chip, setChip] = useState("Remote");
  const [plan, setPlan] = useState("monthly");
  const [torn, setTorn] = useState(false);
  const [punches, setPunches] = useState(3);
  return <KitPage title="Parts" style={kitStyles.screen} contentStyle={kitStyles.content}>
    <Section title="Type">
      <Text role="largeTitle">Jobs</Text>
      <Text role="title1">Pro</Text>
      <Text role="title2">This week</Text>
      <Text weight="medium">Software Engineer, New Grad</Text>
      <Text>Body text on ink</Text>
      <Text role="longText">You'll join a product team building the APIs that millions of businesses use to move money, shipping code in your first week.</Text>
      <Text role="subhead" tone="ink-2">Stripe · Remote · $145k–$175k</Text>
      <Text role="footnote" tone="ink-3">Posted Oct 9 · Rolling deadline · via Greenhouse</Text>
      <Text tone="accent">Needs you</Text>
    </Section>

    <Section title="Buttons">
      <Button variant="primary" fullWidth>Apply</Button>
      <View style={kitStyles.row}>
        <Button icon="save">Save</Button>
        <Button variant="plain">Not now</Button>
      </View>
      <View style={kitStyles.row}>
        <Button size="small">Small</Button>
        <Button size="small" variant="outline">Follow</Button>
        <Button size="small" pending>Saving</Button>
        <Button size="small" disabled>Disabled</Button>
      </View>
      <View style={kitStyles.row}>
        <IconButton icon="back" label="Back" />
        <IconButton icon="share" label="Share" />
        <IconButton icon="more" label="More" />
        <IconButton icon="editSearch" label="Edit search" />
        <Badge count={2} />
      </View>
    </Section>

    <Section title="The Apply button, every state">
      {/* Paper "1 · The Apply button, every state". Tap the first to step
          through them and watch it morph; the rest stand still. */}
      <ApplyStates />
    </Section>

    <Section title="Toast">
      {/* Samples only: nothing here changes your data. */}
      <View style={kitStyles.row}>
        <Button size="small" onPress={() => toast.show({ message: "Job hidden", icon: "hide", action: { label: "Undo", run: () => { toast.success("Back in Jobs (sample)"); } } })}>Undo</Button>
        <Button size="small" onPress={() => toast.success("Test notification sent")}>Done</Button>
        <Button size="small" onPress={() => toast.error("Couldn't refresh jobs", { action: { label: "Try again", run: () => undefined } })}>Couldn't</Button>
      </View>
      <View style={kitStyles.row}>
        <Button size="small" onPress={() => {
          toast.loading("Checking Ramp's careers page…", { dedupeKey: "sample-check" });
          setTimeout(() => toast.success("Ramp fixed · 4 new jobs", { dedupeKey: "sample-check" }), 2500);
        }}>Working</Button>
        <Button size="small" onPress={() => {
          toast.show({ message: "Ramp hidden", duration: 20_000, icon: "hide", action: { label: "Undo", run: () => undefined } });
          setTimeout(() => toast.show({ message: "Removed from Saved", duration: 20_000, icon: "saved", action: { label: "Undo", run: () => undefined } }), 350);
          setTimeout(() => toast.show({ message: "Notion hidden", duration: 20_000, icon: "hide", action: { label: "Undo", run: () => undefined } }), 700);
        }}>Three at once</Button>
        {/* The stack's samples stay 20 seconds, long enough to spread and swipe them. */}
      </View>
    </Section>

    <Section title="Chips" flush>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={kitStyles.chips}>
        {["Remote", "Sponsors visas", "$100k+", "Posted this week"].map((label) =>
          <Chip key={label} label={label} selected={chip === label} onPress={() => setChip(label)} />)}
      </ScrollView>
    </Section>

    <Section title="Job rows" flush>
      <View>
        <SectionHeader title="New today" count="12" />
        <SwipeRow id="demo" appearance="capsule"
          leading={{ label: "Save", icon: BookmarkSimple, symbol: "save", tone: "accent", run: () => toast.show({ message: "Saved (demo)" }) }}
          trailing={{ label: "Hide", icon: EyeSlash, symbol: "hide", tone: "bad", run: () => toast.show({ message: "Hidden (demo)" }) }}>
          <JobRow title="Software Engineer, New Grad" company="Stripe" facts="Remote · $145k–$175k" age="2h" unread logo={{ name: "Stripe", color: "#635BFF" }} />
        </SwipeRow>
        <JobRow title="Product Designer, New Grad" company="Ramp" facts="New York · $130k–$160k" age="5h" unread logo={{ name: "Ramp", color: "#E8F45C" }} />
        <JobRow title="Software Engineer Intern, Summer 2027" company="Duolingo" facts="Pittsburgh · $52/hr" stage="saved" logo={{ name: "Duolingo", color: "#58CC02" }} />
        <SectionHeader title="Earlier this week" count="48" />
        <JobRow title="Software Engineer" company="Notion" facts="New grad · New York · $140k–$170k" age="3d" logo={{ name: "Notion" }} />
        <JobRow title="Data Analyst I" company="Datadog" facts="New grad · Boston · $95k–$120k" stage="applied" logo={{ name: "Datadog", color: "#632CA6" }} />
      </View>
    </Section>

    <Section title="Ticket">
      <Ticket rows={facts} stub="Posted Oct 9 · Rolling deadline · via Greenhouse" torn={torn} />
      <Button size="small" onPress={() => setTorn(!torn)}>{torn ? "Reset" : "Tear the stub"}</Button>
      <Text role="footnote" tone="ink-3">After Apply</Text>
      <Ticket rows={facts} torn />
    </Section>

    <View style={styles.grouped}>
      <Section title="Punch card">
        <PunchCard title="This week" note="Resets Monday" allowances={[
          { label: "Applied for you", used: punches, limit: 5 },
          { label: "Emails sent for you", used: 1, limit: 5 },
        ]} />
        <Button size="small" onPress={() => setPunches(punches >= 5 ? 0 : punches + 1)}>{punches >= 5 ? "Reset" : "Punch one"}</Button>
        <PunchCard title="This week" note="Resets Monday" allowances={[
          { label: "Applied for you", used: 10, limit: 15 },
          { label: "Emails sent for you", used: 4, limit: 5 },
        ]} />
        <PunchCard title="Today" note="Resets at midnight" allowances={[{ label: "Applied for you", used: 14, limit: 30 }]} />
        <PunchCard title="This week" note="Resets Monday" allowances={[{ label: "Applied for you", used: 8, limit: 5 }]} />
        <PunchCard title="This week" note="Resets Monday" allowances={[{ label: "Applied for you", used: 38, limit: 50 }]} />
        <PunchCard title="This week" note="No limit on Pro" allowances={[
          { label: "Applied for you", used: 41, limit: null },
          { label: "Emails sent for you", used: 12, limit: null },
        ]} />
      </Section>

      <Section title="Lists" flush>
        <ListGroup footer="Jobs, alerts and the Tracker are always free.">
          <ListItem title="Weekly" value="$9.99" accessory="radio" selected={plan === "weekly"} onPress={() => setPlan("weekly")} />
          <ListItem title="Monthly" detail="$5.77 a week" inline value="$24.99" accessory="radio" selected={plan === "monthly"} onPress={() => setPlan("monthly")} />
          <ListItem title="3 months" detail="$4.61 a week" inline value="$59.99" accessory="radio" selected={plan === "season"} onPress={() => setPlan("season")} />
        </ListGroup>
        <ListGroup header="Notifications">
          <ListItem title="New jobs" value="Right away" accessory="chevron" onPress={() => undefined} />
          <ListItem title="Daily digest" value="8:00 AM" accessory="chevron" onPress={() => undefined} />
          <ListItem title="Quiet hours" accessory="chevron" onPress={() => undefined} />
        </ListGroup>
      </Section>
    </View>
  </KitPage>;
}

const APPLY_STATES: ApplyState[] = [
  { kind: "apply" },
  { kind: "applyForMe" },
  { kind: "queued", ahead: 2 },
  { kind: "applying", filled: 11, of: 17 },
  { kind: "needsYou", questions: 2 },
  { kind: "sent", company: "Stripe" },
  { kind: "applied", date: "Oct 14" },
  { kind: "stage", stage: "interview", label: "Interviewing" },
];

function ApplyStates() {
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState(false);
  const myself = () => toast.show({ message: "Sample: the posting would open" });
  return <>
    <ApplyButton state={APPLY_STATES[step]!} saved={saved} onSave={() => setSaved(!saved)}
      onPress={() => setStep((step + 1) % APPLY_STATES.length)} onApplyMyself={myself} />
    <Text role="footnote" tone="ink-3">Tap it to step through the states.</Text>
    {APPLY_STATES.slice(1).map((state) => <ApplyButton key={state.kind} state={state} saved={false} onSave={() => undefined} onApplyMyself={myself} />)}
  </>;
}

const styles = StyleSheet.create((theme) => ({
  grouped: { backgroundColor: theme.ui.color["screen-grouped"], marginTop: theme.ui.space["8"], paddingBottom: theme.ui.space["8"] },
}));
