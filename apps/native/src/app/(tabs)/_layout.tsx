import * as Linking from "expo-linking";
import { router, usePathname } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useEffect, useState } from "react";
import { onboardingDue } from "../../features/onboarding/launch";
import { OnboardingOnLaunch } from "../../features/onboarding/OnboardingOnLaunch";
import { LIVE_BAR_HEIGHT } from "../../features/redesign/apply-flow/WhileItRuns";
import { useLiveSends } from "../../features/redesign/sends/LiveSends";
import { useTodayNeedsYou } from "../../features/redesign/TodayScreen";
import { WhatsNewOnLaunch } from "../../features/redesign/whats-new";
import { appPathFor } from "../../platform/links";
import { launchNotificationUrl } from "../../platform/push";
import { cancelTabInPlace, openTabInPlace, TabBar } from "../../ui";

/** Switching tabs doesn't animate, as iOS's own tab bars don't; inactive tabs
 * are detached. */
const SCREEN_OPTIONS = { headerShown: false, animation: "none" } as const;

/** Today, Jobs, Tracker, Search and You, each with its own stack, under our
 * tab bar (Paper "Tab bar · Oct 12", option C). It floats over the content
 * on every tab, You included (owner, 2026-10-18: a band under it read as a
 * dark box); each screen leaves room under its list. */
export default function TabsLayout() {
  const needsYou = useTodayNeedsYou();
  // Above the pill on every tab while Pinkslip applies (Paper "4 · While it runs").
  const live = useLiveSends();
  return <>
  {/* First, so it has decided before the tab bar draws. */}
  <OpenOnToday />
  <Tabs screenOptions={SCREEN_OPTIONS}
    tabBar={(props) => <TabBar {...props} badges={{ "(today)": needsYou }} above={live} aboveHeight={LIVE_BAR_HEIGHT} />}>
    <Tabs.Screen name="(today)" />
    <Tabs.Screen name="(jobs)" />
    <Tabs.Screen name="(library)" />
    <Tabs.Screen name="(search)" />
    <Tabs.Screen name="(you)" />
  </Tabs>
  <WhatsNewOnLaunch />
  <OnboardingOnLaunch />
  </>;
}

/** The app opens on Today, the first tab; "/" is still Jobs for links. A
 * new install stays on Jobs, where onboarding ends. A link that opened the
 * app goes where it points (owner, 2026-11-07: a shared job opened on
 * Today, the job left behind on Jobs). On its own, rendering nothing, so
 * reading the path doesn't re-render the tabs on every navigation. */
function OpenOnToday() {
  const pathname = usePathname();
  // Decided as it first renders, before the tab bar does, so the bar starts
  // on Today instead of moving there (owner, 2026-11-08: on every launch
  // its oval slid over from Jobs).
  const [toToday] = useState(() => {
    // Opened by a link or an alert, you go where that says: moving to Today
    // as well left the job behind it (owner, Nov 8).
    const launchedBy = Linking.getLinkingURL() ?? launchNotificationUrl();
    const linked = launchedBy ? appPathFor(launchedBy) : null;
    const go = pathname === "/" && !onboardingDue() && (!linked || linked === "/");
    if (go) openTabInPlace("(today)");
    return go;
  });
  useEffect(() => {
    if (!toToday) return;
    // Checked again here: an alert can reach the app just after the first
    // look, and then the bar stays with the tab the alert opens.
    if (launchNotificationUrl()) cancelTabInPlace();
    else router.navigate("/today");
    // Only at launch: Jobs is "/" whenever you open it after.
  }, []);
  return null;
}
