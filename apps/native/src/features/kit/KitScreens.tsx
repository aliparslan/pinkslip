import { router } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button, GlyphMenu, goToTab, ListGroup, ListItem, SheetModal, SheetStep, Text, toast, useSheet } from "../../ui";
import { openSignIn } from "../account/sign-in-request";
import { ApplicationBrowser, type ApplicationRequest } from "../apply/ApplicationBrowser";
import { LIVE_FORM_URL, SAMPLE_FORM_URL } from "../apply/sample-form";
import { SAMPLE_WORKDAY_URL } from "../apply/sample-workday";
import { replayOnboarding } from "../onboarding/launch";
import { DidYouApply } from "../redesign/ApplySheets";
import { showPostingsArriving } from "../redesign/arrival-demo";
import { ReportJobSheet } from "../redesign/ReportJobSheet";
import { UPDATE_NOTES, type UpdateNotes } from "../redesign/update-notes";
import { RELEASES, UpdateNotesSheet, WhatsNewSheet, type Release } from "../redesign/whats-new";
import { KitPage } from "./KitPage";
import { KitSection as Section, kitStyles } from "./KitSection";

/** Dev-only: every screen and sheet on sample data. */
export function KitScreens() {
  const [reporting, setReporting] = useState(false);
  const [release, setRelease] = useState<Release | null>(null);
  const [notes, setNotes] = useState<UpdateNotes | null>(null);
  const [browsing, setBrowsing] = useState<ApplicationRequest | null>(null);
  // Apply's sheet, then the browser, then "Did you apply?", in the job page's order.
  const [preparing, setPreparing] = useState(false);
  const opening = useRef(false);
  const [asking, setAsking] = useState(false);
  const askAfter = useRef(false);
  const sampleRequest: ApplicationRequest = { jobId: "sample", url: SAMPLE_FORM_URL, autoSubmit: false, company: "Stripe", sample: true, local: true };
  const sampleApplied = () => toast.show({ message: "Applied to Stripe. It's in Tracker.", icon: "done" });
  return <KitPage title="Sample screens" style={kitStyles.screen} contentStyle={kitStyles.content}>
    <Section title="Screens" flush>
      <ListGroup footer="Dev builds and the owner's phone build only.">
        <ListItem title="Onboarding, from the start" accessory="chevron" onPress={() => { replayOnboarding(); goToTab("(jobs)"); }} />
        <ListItem title="Onboarding, saving to your search" accessory="chevron" onPress={() => { replayOnboarding(true); goToTab("(jobs)"); }} />
        <ListItem title="Sign in, every step (sends nothing)" accessory="chevron" onPress={() => openSignIn({ sample: true })} />
        <ListItem title="Sign in, a guest's first save" accessory="chevron"
          onPress={() => openSignIn({ title: "Keep your saved jobs", detail: "So they follow you to a new phone.", notNow: true, sample: true })} />
        <ListItem title="Icon sets" accessory="chevron" onPress={() => router.push("/you/kit-icons")} />
        <ListItem title="Sheet transitions" accessory="chevron" onPress={() => router.push("/you/kit-sheets")} />
        <ListItem title="Swipes, the feed's rows on sample jobs" accessory="chevron" onPress={() => router.push("/you/kit-feed-swipes")} />
        <ListItem title="Today with sample data" accessory="chevron" onPress={() => router.push("/you/kit-today")} />
        <ListItem title="Today, Ask first's list" accessory="chevron" onPress={() => router.push({ pathname: "/you/kit-today", params: { flow: "ask" } })} />
        <ListItem title="Today, applying for you" accessory="chevron" onPress={() => router.push({ pathname: "/you/kit-today", params: { flow: "sending" } })} />
        <ListItem title="Today, nothing going on" accessory="chevron" onPress={() => router.push({ pathname: "/you/kit-today", params: { flow: "clear" } })} />
        <ListItem title="Review, on Free with 3 left" accessory="chevron" onPress={() => router.push({ pathname: "/you/kit-review", params: { free: "1" } })} />
        <ListItem title="What Pinkslip sent" accessory="chevron" onPress={() => router.push("/you/kit-sent")} />
        <ListItem title="Send states, sheets and toasts" accessory="chevron" onPress={() => router.push("/you/kit-sends")} />
        <ListItem title="In-app browser, a sample form" accessory="chevron" onPress={() => setBrowsing(sampleRequest)} />
        <ListItem title="In-app browser, a sample Workday" accessory="chevron"
          onPress={() => setBrowsing({ jobId: "sample", url: SAMPLE_WORKDAY_URL, autoSubmit: false, workdayPages: true, company: "Acme", sample: true, local: true })} />
        <ListItem title="In-app browser, a live Greenhouse form" accessory="chevron"
          onPress={() => setBrowsing({ jobId: "sample", url: LIVE_FORM_URL, autoSubmit: false, company: "Stripe", sample: true })} />
        <ListItem title="Apply's sheet, then the browser" accessory="chevron" onPress={() => setPreparing(true)} />
        <ListItem title="Job page, the stub tears off" accessory="chevron" onPress={() => router.push("/you/kit-job")} />
        <ListItem title="Events, and an event's page" accessory="chevron" onPress={() => router.push("/you/kit-events")} />
        <ListItem title="Auto-apply settings" accessory="chevron" onPress={() => router.push("/you/kit-auto-apply")} />
        <ListItem title="Auto-apply on Pro, Apply for me" accessory="chevron" onPress={() => router.push({ pathname: "/you/kit-auto-apply", params: { pro: "1" } })} />
        <ListItem title="Auto-apply, paused" accessory="chevron" onPress={() => router.push({ pathname: "/you/kit-auto-apply", params: { paused: "1" } })} />
        <ListItem title="People: Dana, before writing" accessory="chevron" onPress={() => router.push({ pathname: "/(tabs)/(today)/people/[threadId]", params: { threadId: "sample-dana" } })} />
        <ListItem title="Tracker with sample data" accessory="chevron" onPress={() => router.push("/you/kit-tracker")} />
        <ListItem title="Tracker, a row moves to a new stage" accessory="chevron" onPress={() => router.push("/you/kit-tracker-moves")} />
        <ListItem title="Jobs, new postings arrive" accessory="chevron" onPress={() => router.push("/you/kit-new-jobs")} />
        <ListItem title="Jobs, postings arrive on your real list" accessory="chevron" onPress={() => { showPostingsArriving(); goToTab("(jobs)"); }} />
        <ListItem title="Application page with sample data" accessory="chevron" onPress={() => router.push({ pathname: "/(tabs)/(library)/applications/[applicationId]", params: { applicationId: "sample-interview" } })} />
        <ListItem title="Application Pinkslip sent, confirmed" accessory="chevron" onPress={() => router.push({ pathname: "/(tabs)/(library)/applications/[applicationId]", params: { applicationId: "sample-confirmed" } })} />
        <ListItem title="Application Pinkslip sent, waiting" accessory="chevron" onPress={() => router.push({ pathname: "/(tabs)/(library)/applications/[applicationId]", params: { applicationId: "sample-sent" } })} />
        <ListItem title="Application with an offer" accessory="chevron" onPress={() => router.push({ pathname: "/(tabs)/(library)/applications/[applicationId]", params: { applicationId: "sample-offer" } })} />
        <ListItem title="Email tracking, on" accessory="chevron" onPress={() => router.push({ pathname: "/you/email", params: { sample: "on" } })} />
        <ListItem title="Email tracking, waiting" accessory="chevron" onPress={() => router.push({ pathname: "/you/email", params: { sample: "waiting" } })} />
        <ListItem title="Email tracking, set up from off" accessory="chevron" onPress={() => router.push({ pathname: "/you/email", params: { sample: "off" } })} />
        <ListItem title="Job emails with sample data" accessory="chevron" onPress={() => router.push({ pathname: "/you/email-history", params: { sample: "on" } })} />
        <ListItem title="You with sample data" accessory="chevron" onPress={() => router.push({ pathname: "/you", params: { sample: "on" } })} />
        <ListItem title="Alerts, every option" accessory="chevron" onPress={() => router.push({ pathname: "/you/alerts", params: { sample: "on" } })} />
        <ListItem title="Following with sample data" accessory="chevron" onPress={() => router.push({ pathname: "/you/following", params: { sample: "on" } })} />
        <ListItem title="Plan, Free" accessory="chevron" onPress={() => router.push({ pathname: "/you/plan", params: { sample: "free" } })} />
        <ListItem title="Plan, Pro" accessory="chevron" onPress={() => router.push({ pathname: "/you/plan", params: { sample: "pro" } })} />
        <ListItem title="Resume with sample data" accessory="chevron" onPress={() => router.push({ pathname: "/you/resume", params: { sample: "on" } })} />
        <ListItem title="Answers with sample data" accessory="chevron" onPress={() => router.push({ pathname: "/you/answers", params: { sample: "on" } })} />
        <ListItem title="Report a job" accessory="chevron" onPress={() => setReporting(true)} />
        <ListItem title="What's new, after an update" accessory="chevron" onPress={() => setRelease(RELEASES[0] ?? null)} />
        <ListItem title="Update notes, after a small update" accessory="chevron" onPress={() => setNotes(UPDATE_NOTES[0] ?? null)} />
        <ListItem title="Admin with sample data" accessory="chevron" onPress={() => router.push({ pathname: "/you/admin", params: { sample: "on" } })} />
      </ListGroup>
      {/* The job page's ⋯ (Paper "Menus · Oct 16" M2) without opening a real job. */}
      <View style={styles.body}>
        <GlyphMenu top={[{ id: "save", title: "Save", glyph: "save", onSelect: () => toast.show({ message: "Sample: saved" }) }, { id: "hide", title: "Hide", glyph: "hide", onSelect: () => toast.show({ message: "Sample: hidden" }) }]}
          items={[
            { id: "apply", title: "I applied", glyph: "applied", onSelect: () => undefined },
            { id: "email", title: "Email recruiter", glyph: "email", onSelect: () => undefined },
            { id: "tailor", title: "Tailor resume", glyph: "tailor", onSelect: () => undefined },
            { id: "company", title: "Hide Stripe", glyph: "company", onSelect: () => undefined },
            { id: "report", title: "Report listing", glyph: "report", onSelect: () => undefined },
          ]}
          last={[{ id: "block", title: "Block for everyone", glyph: "block", destructive: true, onSelect: () => undefined }]}>
          <View style={styles.menuTrigger}><Text>The job page's ⋯ menu</Text></View>
        </GlyphMenu>
      </View>
      <ReportJobSheet jobId="sample" sample open={reporting} onClosed={() => setReporting(false)} />
      <WhatsNewSheet release={release} onClosed={() => setRelease(null)} />
      <UpdateNotesSheet notes={notes} onClosed={() => setNotes(null)} />
      {/* Paper "2 · The in-app browser and fill bar", on a local form. */}
      <ApplicationBrowser request={browsing} onSubmitted={sampleApplied} onConfirmApplied={sampleApplied}
        onClose={(result) => { setBrowsing(null); askAfter.current = result === "closed"; }}
        onDismissed={() => { if (askAfter.current) { askAfter.current = false; setAsking(true); } }} />
      <SheetModal open={preparing} onClosed={() => setPreparing(false)}
        onGone={() => { if (opening.current) { opening.current = false; setBrowsing(sampleRequest); } }}>
        <SamplePrep onOpen={() => { opening.current = true; }} />
      </SheetModal>
      <SheetModal open={asking} onClosed={() => setAsking(false)}><DidYouApply onYes={sampleApplied} /></SheetModal>
    </Section>
  </KitPage>;
}

/** Apply's sheet on a sample: just its Open application. */
function SamplePrep({ onOpen }: { onOpen: () => void }) {
  const { handOff } = useSheet();
  return <SheetStep id="prep">
    <View style={styles.body}>
      <Text role="title2">Apply at Stripe</Text>
      <Button variant="primary" fullWidth icon="apply" iconAfter onPress={() => { handOff(); onOpen(); }}>Open application</Button>
    </View>
  </SheetStep>;
}

const styles = StyleSheet.create((theme) => ({
  body: { gap: theme.ui.space["3"], paddingHorizontal: theme.ui.size.gutter },
  menuTrigger: { minHeight: 44, justifyContent: "center", paddingHorizontal: theme.ui.space["4"], borderRadius: theme.ui.radius.card, backgroundColor: theme.ui.color["bg-grouped"] },
}));
