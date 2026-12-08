import { normalizeSearchProfile } from "@pinkslip/domain/search-profile";
import { useAnswers, useAutoApplySettings, useInbox, usePreferences, usePushSettings, useResumeProfile, useSession, useSupportCheckout } from "@pinkslip/data";
import Constants from "expo-constants";
import { router, Stack, type Href } from "expo-router";
import * as Updates from "expo-updates";
import { useState } from "react";
import { Linking, Pressable, ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { Menu } from "../../../ui";
import { deviceRegion } from "../../../platform/region";
import { useLocalResumeFile } from "../../../platform/resume-file";
import { setAppearancePreference, useAppearancePreference, type AppearancePreference } from "../../../theme/appearance";
import { face, Icon, IconTile, ListGroup, ListItem, Text, toast, TopEdgeBlur, useTabBarScroll, useTabBarSpace, useTopEdge } from "../../../ui";
import { openSignIn } from "../../account/sign-in-request";
import { useDevicePush } from "../../alerts/device-push";
import { autoApplyValue } from "../apply-flow/auto-apply-facts";
import { EditSearchSheet } from "../EditSearch";
import { trackingState, trackingStateLabels } from "../email/email-facts";
import { useEmailTrackingPrefs } from "../email/email-prefs";
import { tailoringShown } from "../../tailoring/shown";
import { redesignKitAvailable } from "../flag";
import { latestReleaseVersion } from "../whats-new";
import { stageSummary } from "../search-draft";
import { SupportSheet } from "./SupportSheet";
import { swipeChoiceLabel } from "./SwipeActionsPage";
import { useSwipeChoices } from "../../jobs/swipe-choices";
import { useWorkdaySignIns } from "./WorkdaySignInsPage";

/** The rows that open something. "search" opens the Your search sheet and
 * "support" Support Pinkslip's. */
export type YouDestination = "account" | "search" | "email" | "alerts" | "resume" | "answers" | "workday" | "outreach" | "tailoring" | "plan" | "autoApply" | "swipes" | "help" | "whatsNew" | "support" | "admin" | "kit";

export interface YouViewProps {
  /** Null for a guest. */
  person: { name: string; email: string | null } | null;
  /** Each row's current value; undefined while it loads. */
  values: Partial<Record<"search" | "email" | "alerts" | "resume" | "answers" | "workday" | "plan" | "autoApply" | "swipes" | "whatsNew", string>>;
  appearance: AppearancePreference;
  onAppearance: (preference: AppearancePreference) => void;
  /** Rows only some people see. */
  show: { email: boolean; answers: boolean; workday?: boolean; plan: boolean; admin: boolean; kit: boolean; outreach?: boolean; support?: boolean; autoApply?: boolean; tailoring?: boolean };
  open: (destination: YouDestination) => void;
}

const appearanceLabels: Record<AppearancePreference, string> = { system: "Automatic", light: "Light", dark: "Dark" };

/** The version and, after an over-the-air update, which update is running:
 * "Pinkslip 1.3.5 · update 01a1506d". Update ids start with the time they
 * were made, so eight characters tell apart updates sent minutes apart. */
export function appVersionLine() {
  const version = `Pinkslip ${Constants.expoConfig?.version ?? ""}`.trim();
  return Updates.isEnabled && !Updates.isEmbeddedLaunch && Updates.updateId ? `${version} · update ${Updates.updateId.slice(0, 8)}` : version;
}

/** You (Paper "You · Oct 14", B with the B4 tiles, owner 2026-10-14): your
 * name first, then gray cards of settings, each led by a tile colored by what
 * it's for. Appearance opens the iPhone's menu from its row. */
export function YouView({ person, values, appearance, onAppearance, show, open }: YouViewProps) {
  const insets = useSafeAreaInsets();
  const edge = useTopEdge();
  const tabBarScroll = useTabBarScroll(undefined, edge);
  const tabSpace = useTabBarSpace();
  return <>
  <ScrollView {...tabBarScroll} style={styles.fill} contentContainerStyle={[styles.content, { paddingTop: insets.top, paddingBottom: tabSpace }]}>
    <Stack.Screen options={{ headerShown: false }} />
    <View style={styles.header}>
      <View style={styles.nav} />
      <Text role="largeTitle" accessibilityRole="header">You</Text>
    </View>
    <PersonCard person={person} onPress={() => open("account")} />
    {/* Admin and Kit come first for the people who have them (owner, 2026-10-14). */}
    {show.admin || show.kit ? <ListGroup surface="fill" inset="leading">
      {show.admin ? <ListItem leading={<IconTile icon="admin" meaning="app" />} title="Admin" accessory="chevron" onPress={() => open("admin")} /> : null}
      {show.kit ? <ListItem leading={<IconTile icon="kit" meaning="app" />} title="Kit" accessory="chevron" onPress={() => open("kit")} /> : null}
    </ListGroup> : null}
    <ListGroup surface="fill" inset="leading">
      <ListItem leading={<IconTile icon="editSearch" meaning="find" />} title="Your search" value={values.search} accessory="chevron" onPress={() => open("search")} />
      {show.email ? <ListItem leading={<IconTile icon="email" meaning="find" />} title="Email tracking" value={values.email} accessory="chevron" onPress={() => open("email")} /> : null}
      <ListItem leading={<IconTile icon="notifications" meaning="find" />} title="Alerts" value={values.alerts} accessory="chevron" onPress={() => open("alerts")} />
    </ListGroup>
    <ListGroup surface="fill" inset="leading">
      <ListItem leading={<IconTile icon="resume" meaning="apply" />} title="Resume" value={values.resume} accessory="chevron" onPress={() => open("resume")} />
      {show.answers ? <ListItem leading={<IconTile icon="answers" meaning="apply" />} title="Answers" value={values.answers} accessory="chevron" onPress={() => open("answers")} /> : null}
      {/* Only once there's one: Workday accounts Pinkslip made, or passwords kept. */}
      {show.workday ? <ListItem leading={<IconTile icon="secure" meaning="apply" />} title="Workday sign-ins" value={values.workday} accessory="chevron" onPress={() => open("workday")} /> : null}
      {/* Outreach is what you apply with, and writing yourself is free (owner, 2026-10-15, Q5). */}
      {show.outreach
        ? <ListItem leading={<IconTile icon="send" meaning="apply" />} title="Outreach" accessory="chevron" onPress={() => open("outreach")} />
        : <ListItem leading={<IconTile icon="send" meaning="apply" />} title="Outreach" value="Soon" />}
      {show.tailoring ? <ListItem leading={<IconTile icon="tailor" meaning="apply" />} title="Tailoring" value="Soon" accessory="chevron" onPress={() => open("tailoring")} /> : null}
    </ListGroup>
    <ListGroup surface="fill" inset="leading">
      {show.plan
        ? <ListItem leading={<IconTile icon="plan" meaning="pro" />} title="Plan" value={values.plan} accessory="chevron" onPress={() => open("plan")} />
        : <ListItem leading={<IconTile icon="plan" meaning="pro" />} title="Plan" value="Soon" />}
      {/* Open where sends are (Paper "Auto-apply settings · Oct 29"); Soon for everyone else. */}
      {show.autoApply
        ? <ListItem leading={<IconTile icon="autoApply" meaning="pro" />} title="Auto-apply" value={values.autoApply} accessory="chevron" onPress={() => open("autoApply")} />
        : <ListItem leading={<IconTile icon="autoApply" meaning="pro" />} title="Auto-apply" value="Soon" />}
    </ListGroup>
    <ListGroup surface="fill" inset="leading">
      <View>
        <ListItem leading={<IconTile icon="appearance" meaning="app" />} title="Appearance" />
        {/* The menu grows out of what it's opened from and centers on it, so
            its trigger is a clear layer over the row's right side that shows
            only the value: the value goes into the menu, which opens by it,
            and the row stays put. */}
        <View style={styles.menuLayer}>
          <Menu fill title="" items={(["system", "light", "dark"] as const).map((option) => ({
            id: option, title: appearanceLabels[option], checked: appearance === option, onSelect: () => onAppearance(option),
          }))}>
            <View style={styles.menuValue} accessibilityRole="button" accessibilityLabel={`Appearance, ${appearanceLabels[appearance]}`}>
              <Text tone="ink-3" lines={1}>{appearanceLabels[appearance]}</Text>
              <Icon name="pick" size={12} tone="ink-4" />
            </View>
          </Menu>
        </View>
      </View>
      {/* Owner, 2026-11-08, Paper "Choosing swipe actions · Nov 8": the two full swipes as its value. */}
      <ListItem leading={<IconTile icon="swipes" meaning="app" />} title="Swipe actions" value={values.swipes} accessory="chevron" onPress={() => open("swipes")} />
      <ListItem leading={<IconTile icon="help" meaning="app" />} title="Help and feedback" accessory="chevron" onPress={() => open("help")} />
      <ListItem leading={<IconTile icon="whatsNew" meaning="app" />} title="What's new" value={values.whatsNew} accessory="chevron" onPress={() => open("whatsNew")} />
    </ListGroup>
    {/* Its own card at the end, the heart filled on the pink tile (Paper
        "Support Pinkslip · Oct 22", A, owner 2026-10-22). */}
    {show.support ? <ListGroup surface="fill" inset="leading">
      <ListItem leading={<IconTile icon="support" meaning="pro" weight="fill" />} title="Support Pinkslip" accessory="chevron" onPress={() => open("support")} />
    </ListGroup> : null}
    <View style={styles.version}><Text role="footnote" tone="ink-3" align="center" selectable>{appVersionLine()}</Text></View>
  </ScrollView>
  <TopEdgeBlur under={edge.under} />
  </>;
}

/** Your name and email on a gray card; it opens Account. */
function PersonCard({ person, onPress }: { person: YouViewProps["person"]; onPress: () => void }) {
  const initials = person ? initialsOf(person.name || person.email || "") : "";
  return <View style={styles.cardSlot}>
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={person ? `Account, ${person.name || person.email}` : "Account, sign in"}
      style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
      <View style={styles.avatar}>
        {initials ? <RNText style={styles.initials} maxFontSizeMultiplier={1.4}>{initials}</RNText> : <Icon name="you" size={26} tone="ink-3" />}
      </View>
      <View style={styles.personText}>
        <Text weight="medium" lines={1}>{person ? person.name || person.email : "Guest"}</Text>
        <Text role="subhead" tone="ink-2" lines={1}>{person ? (person.name ? person.email : null) ?? "Signed in" : "Sign in to keep your saves"}</Text>
      </View>
      <Icon name="disclosure" size={12} tone="ink-4" />
    </Pressable>
  </View>;
}

function initialsOf(name: string): string {
  const words = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]?.toUpperCase() ?? "").join("");
}

/** You on the live account. */
export function YouScreen() {
  const session = useSession();
  const me = session.data?.me;
  const signedIn = session.data?.state === "authenticated";
  const preferences = usePreferences();
  const push = usePushSettings();
  const resume = useResumeProfile();
  const file = useLocalResumeFile();
  const answers = useAnswers(signedIn);
  // Auto-apply opens where sends are; its row says how it's set.
  const sendsOpen = signedIn && Boolean(me?.features?.auto_apply_send_enabled);
  const autoApply = useAutoApplySettings(sendsOpen);
  const emailPrefs = useEmailTrackingPrefs();
  // The inbox is made the first time it's asked for, so only someone who
  // started setting it up asks.
  const inbox = useInbox({ enabled: signedIn && emailPrefs.started });
  const { status: device } = useDevicePush();
  const appearance = useAppearancePreference();
  const swipes = useSwipeChoices();
  const { signIns } = useWorkdaySignIns();
  const [searching, setSearching] = useState(false);
  const [supporting, setSupporting] = useState(false);
  const checkout = useSupportCheckout();
  // Tips link out to Stripe, which Apple allows on the US storefront only.
  const support = deviceRegion() === "US" ? me?.features?.support ?? null : null;

  const resumeData = resume.data?.data;
  const resumeReady = Boolean(resumeData?.contact.name || resumeData?.experience.length || resumeData?.education.length || resumeData?.projects.length);
  const go = (href: Href) => router.push(href);
  const destinations: Record<Exclude<YouDestination, "search" | "support">, Href> = {
    account: "/you/account", email: "/you/email", alerts: "/you/alerts", resume: "/you/resume", answers: "/you/answers", workday: "/you/workday-sign-ins",
    outreach: "/you/outreach", tailoring: "/you/tailoring", plan: "/you/plan", autoApply: "/you/auto-apply", swipes: "/you/swipes", help: "/you/feedback", whatsNew: "/you/whats-new",
    admin: "/you/admin", kit: "/you/kit",
  };
  return <>
    <YouView
      person={signedIn ? { name: me?.user?.name ?? "", email: me?.account?.email ?? null } : null}
      values={{
        search: preferences.data ? stageSummary(normalizeSearchProfile(preferences.data.search_profile)) : undefined,
        email: !emailPrefs.started ? "Off" : inbox.data ? trackingStateLabels[trackingState(inbox.data, true)] : undefined,
        alerts: push.data === undefined || device === null ? undefined : push.data.enabled ? (device === "denied" ? "Blocked" : "On") : "Off",
        resume: file?.name ?? (resume.data ? (resumeReady ? "Ready" : "Add") : undefined),
        answers: answers.data ? String(answers.data.length) : undefined,
        workday: signIns ? String(signIns.length) : undefined,
        whatsNew: latestReleaseVersion(),
        autoApply: autoApply.data ? autoApplyValue(autoApply.data) : undefined,
        swipes: `${swipeChoiceLabel(swipes.right[0])}, ${swipeChoiceLabel(swipes.left[0])}`,
      }}
      appearance={appearance}
      onAppearance={setAppearancePreference}
      // Pro isn't sold yet, so Plan says Soon like the two it pays for.
      show={{
        email: signedIn, answers: signedIn, workday: Boolean(signIns?.length), plan: false, admin: Boolean(me?.is_admin), kit: __DEV__ || redesignKitAvailable,
        outreach: signedIn && Boolean(me?.features?.outreach_enabled), support: Boolean(support), autoApply: sendsOpen,
        tailoring: tailoringShown,
      }}
      // A guest's card opens the sign-in sheet over You, not a page.
      open={(destination) => destination === "search" ? setSearching(true)
        : destination === "support" ? setSupporting(true)
        : destination === "account" && !signedIn ? openSignIn() : go(destinations[destination])} />
    <EditSearchSheet open={searching} onClosed={() => setSearching(false)} />
    {/* Stripe's page opens in Safari, where Apple Pay always shows (Stripe's
        guide for Payment Links in iOS apps); paying comes back to You. */}
    {support ? <SupportSheet open={supporting} onClosed={() => setSupporting(false)} offer={support} onSupport={async (target) => {
      try {
        const url = target.kind === "link" ? target.url : (await checkout.mutateAsync({ dollars: target.dollars, monthly: target.monthly })).url;
        await Linking.openURL(url);
      } catch (error) {
        toast.error("Couldn't open Stripe. Try again.");
        throw error;
      }
    }} /> : null}
  </>;
}

const styles = StyleSheet.create((theme) => ({
  menuLayer: { position: "absolute", top: 0, right: 0, bottom: 0, left: "35%" },
  // Lines up with a row's value: 50 tall, 16 in from the card's edge.
  menuValue: {
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: theme.ui.space["3"],
    paddingHorizontal: theme.ui.space["4"],
  },
  fill: { flex: 1, backgroundColor: theme.ui.color.bg },
  content: { gap: theme.ui.space["6"], paddingBottom: theme.ui.space["8"] },
  // Large titles sit 8 under the 44 nav row on every tab.
  header: { gap: theme.ui.space["2"], paddingHorizontal: theme.ui.size.gutter },
  nav: { height: theme.ui.size.iconButton },
  cardSlot: { paddingHorizontal: theme.ui.space["4"] },
  person: {
    flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"],
    paddingVertical: theme.ui.space["3"], paddingHorizontal: theme.ui.space["4"],
    borderRadius: theme.ui.radius.card, borderCurve: "continuous", backgroundColor: theme.ui.color["bg-grouped"],
  },
  pressed: { backgroundColor: theme.ui.color.fill },
  avatar: { width: 56, height: 56, borderRadius: theme.ui.radius.full, backgroundColor: theme.ui.color.bg, alignItems: "center", justifyContent: "center" },
  initials: { ...face.display, fontSize: 22, lineHeight: 26, color: theme.ui.color["ink-2"] },
  personText: { flex: 1, minWidth: 0, gap: 2 },
  version: { paddingBottom: theme.ui.space["2"] },
}));
