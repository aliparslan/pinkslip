import type { Application, ApplicationStage } from "@pinkslip/core/api";
import {
  applicationQueryOptions, applicationsQueryOptions, jobQueryOptions, useApi, useApplications, useInbox, useOutreachThreads, useRemoveApplication, useSession, useUpdateApplication,
} from "@pinkslip/data";
import { useQueryClient } from "@tanstack/react-query";
import type { OutreachThread } from "@pinkslip/domain/outreach";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { Link, router, Stack } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, useWindowDimensions, View } from "react-native";
import Animated, { Easing, FadeIn, useAnimatedStyle } from "react-native-reanimated";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { usePullToRefresh } from "../../ui";
import { haptics } from "../../platform/haptics";
import {
  changedKeys, Chip, EMPTY_TOP, EmptyState, glyphMenuAction, goToTab, IconButton, JobRow, ListMotionCell, ListMotionProvider, RowPlaceholders, SectionHeader, SheetHeader, SheetModal, SheetStep, StageMark, Text, toast,
  SYSTEM_BAR, TAB_HEADER_IN_BAR, TabHeader, TopEdge, TopEdgeBarName, useListMotion, useRowsSwap, useTabBarScroll, useTabBarSpace, useTopEdge, type StageGroup } from "../../ui";
import { useSampleEmailTracking } from "../kit/email-sample";
import { logoUri } from "../jobs/CompanyLogo";
import { trackingState } from "./email/email-facts";
import { dismissNudge, useEmailTrackingPrefs } from "./email/email-prefs";
import { EmailSetupSheet, LiveEmailSetupSheet } from "./email/SetupSheet";
import { TrackerNudge } from "./email/TrackerNudge";
import { useKitTrial } from "../../ui/kit-trial";
import { useMotionTrial } from "../../ui/motion-trial";
import { rowZoomId } from "../../platform/links";
import { Zoomed, zoomParams } from "./RowZoom";
import { trackerOutreachLine } from "./outreach/outreach-facts";
import {
  byWeek, companyName, groupApplications, jobTitle, MOVE_TO, STAGE_GROUPS, stageGroupLabels, trackerAge, trackerFacts,
} from "./tracker-facts";

export type TrackerView = "all" | StageGroup;

/** How many rows each stage shows under All; its header opens the rest. */
const PER_STAGE = 3;
/** Tracker's first rows arrive as one: chips, headers and rows fade in
 * together over 200ms, a beat after the placeholders have gone (flow run
 * 2.7; Paper "4 · Tracker loads in place", 2026-11-08). Only what renders
 * as they arrive fades; rows scrolled to later don't. */
const ROWS_IN = FadeIn.delay(80).duration(200).easing(Easing.bezier(0.23, 1, 0.32, 1));
const ARRIVING_MS = 300;
/** A row's page, fetched ahead, counts as fresh this long, so rows scrolled
 * past again don't fetch it again. */
const READY_FOR = 60_000;

type Item =
  | { kind: "stage"; key: string; group: StageGroup; count: number }
  | { kind: "section"; key: string; title: string; count: number }
  | { kind: "row"; key: string; application: Application };

/** A view's rows. Under All, `staged` keys each row by its stage too, so a
 * row that changes stage leaves one place and arrives in the other instead
 * of travelling between them (owner, Nov 8: In place). */
function trackerItems(groups: Map<StageGroup, Application[]>, view: TrackerView, staged: boolean): Item[] {
  if (view !== "all") {
    return byWeek(groups.get(view) ?? []).flatMap((section): Item[] => [
      { kind: "section", key: `section-${section.title}`, title: section.title, count: section.applications.length },
      ...section.applications.map((application): Item => ({ kind: "row", key: application.id, application })),
    ]);
  }
  return STAGE_GROUPS.flatMap((group): Item[] => {
    const rows = groups.get(group) ?? [];
    if (rows.length === 0) return [];
    return [
      { kind: "stage", key: `stage-${group}`, group, count: rows.length },
      ...rows.slice(0, PER_STAGE).map((application): Item => ({ kind: "row", key: staged ? `${group}:${application.id}` : application.id, application })),
    ];
  });
}

/**
 * Tracker (Paper "Tracker · what we build now (TR2c)"): where every
 * application stands. All shows each stage's latest three under a header
 * that opens the stage ("Applied 142 ›"); a stage on its own splits into
 * this week and earlier. Rows make the company the headline. Stats is
 * coming soon, and says so.
 */
export function TrackerScreen({ initialView = "all", sample }: { initialView?: TrackerView; sample?: Application[] }) {
  const { theme } = useUnistyles();
  const { height } = useWindowDimensions();
  const tabSpace = useTabBarSpace();
  // Being judged (ui/kit-trial.ts; owner, 2026-12-10: "make it exactly like
  // settings"): the iPhone's own bar over the list, for its blur and
  // dimming, with the kit's name and button in it.
  const systemBar = useKitTrial("tabTop") === "system";
  const edge = useTopEdge<FlashListRef<Item>>({ adjusted: true, bar: systemBar ? SYSTEM_BAR : 0 });
  const list = edge.list;
  const tabBarScroll = useTabBarScroll(list);
  const chips = useRef<ScrollView>(null);
  const chipX = useRef(new Map<TrackerView, number>());
  const [view, setView] = useState<TrackerView>(initialView);
  // A new view brings its chip into sight.
  const chipShown = useRef(view);
  useEffect(() => {
    if (chipShown.current === view) return;
    chipShown.current = view;
    chips.current?.scrollTo({ x: Math.max(0, (chipX.current.get(view) ?? 0) - theme.ui.size.gutter), animated: true });
  }, [view, theme.ui.size.gutter]);
  const [stats, setStats] = useState(false);
  const [setup, setSetup] = useState(false);
  const [sampleNudge, setSampleNudge] = useState(true);
  const session = useSession().data;
  const signedIn = session?.state === "authenticated";
  // Who you emailed at a company shows on its application's row (O7).
  const threads = useOutreachThreads(signedIn && !sample && Boolean(session?.me?.features?.outreach_enabled));
  const byJob = useMemo(() => new Map((threads.data ?? []).filter((thread) => thread.job_id).map((thread) => [thread.job_id!, thread])), [threads.data]);
  const inbox = useInbox({ enabled: !sample && signedIn });
  const prefs = useEmailTrackingPrefs();
  const sampleTracking = useSampleEmailTracking("off");
  const applications = useApplications();
  const pull = usePullToRefresh(() => applications.refetch());
  const settles = useMotionTrial("trackerLoad") && !sample;
  // When the first load lands, read as it renders so its rows fade in.
  const loading = useRef(applications.isPending);
  const arrivedAt = useRef(0);
  if (loading.current && !applications.isPending) arrivedAt.current = Date.now();
  loading.current = applications.isPending;
  const arriving = settles && Date.now() - arrivedAt.current < ARRIVING_MS;
  const entering = arriving ? ROWS_IN : undefined;

  // The redesign kit passes sample applications to show the screen full;
  // they move on the phone alone.
  const [sampleRows, setSampleRows] = useState(sample);
  const data = sampleRows ?? applications.data;
  const groups = useMemo(() => groupApplications(data ?? []), [data]);
  // A stage change moves at once and in place (Kit → Motion fixes).
  const movesAtOnce = useMotionTrial("trackerMove");
  const latestItems = useMemo(() => trackerItems(groups, view, movesAtOnce), [groups, view, movesAtOnce]);
  // The chip lights now; the rows change behind a fade.
  const { rows: items, list: viewShown, fade: rowsFade } = useRowsSwap(latestItems, view);
  const nudgeFade = useAnimatedStyle(() => ({ opacity: rowsFade.value }));
  // A new view starts at the top, which is above zero: the list sits under
  // the status bar's inset. The first view is already there: iOS sets that
  // inset itself.
  const listShown = useRef(viewShown);
  useEffect(() => {
    if (listShown.current === viewShown) return;
    listShown.current = viewShown;
    list.current?.scrollToOffset({ offset: edge.restAt, animated: false });
  }, [viewShown, edge.restAt]);
  const keys = useMemo(() => items.map((item) => item.key), [items]);
  const listMotion = useListMotion(keys);
  const queryClient = useQueryClient();
  const api = useApi();
  /** Moves a row as you pick its stage, and gives back the way to undo that
   * if the server refuses. */
  const moveNow = (application: Application, stage: ApplicationStage) => {
    const queryKey = applicationsQueryOptions(api).queryKey;
    const before = sampleRows ?? queryClient.getQueryData<Application[]>(queryKey);
    if (!before) return undefined;
    if (!sampleRows) void queryClient.cancelQueries({ queryKey });
    const moved = before.map((row) => row.id === application.id ? { ...row, stage, stage_changed_at: new Date().toISOString() } : row);
    const after = trackerItems(groupApplications(moved), view, true).map((item) => item.key);
    listMotion.play(changedKeys(keys, after), () => {
      list.current?.prepareForLayoutAnimationRender();
      if (sampleRows) setSampleRows(moved);
      else queryClient.setQueryData(queryKey, moved);
    });
    return () => queryClient.setQueryData(queryKey, before);
  };

  const present = STAGE_GROUPS.filter((group) => (groups.get(group)?.length ?? 0) > 0);
  // Offered until email tracking is set up or put away (Paper 1B).
  const nudge = viewShown === "all" && (data?.length ?? 0) > 0 && (sample
    ? sampleNudge
    : inbox.data !== undefined && trackingState(inbox.data, prefs.started) === "off" && !prefs.nudgeDismissed);
  // Stats once there's something to count.
  const statsButton = (data?.length ?? 0) > 0 ? <IconButton icon="stats" label="Stats" onPress={() => setStats(true)} /> : undefined;
  const header = <View>
    <View style={[styles.header, systemBar && styles.underBar]}>
      <TabHeader title="Tracker" action={statsButton} actionKept />
    </View>
    {present.length > 0 ? <Animated.View entering={entering}><ScrollView ref={chips} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, systemBar && styles.chipsUnderBar]}>
      {(["all", ...present] as TrackerView[]).map((option) =>
        <View key={option} onLayout={(event) => chipX.current.set(option, event.nativeEvent.layout.x)}>
          <Chip label={option === "all" ? "All" : stageGroupLabels[option]} count={option === "all" ? undefined : groups.get(option)?.length}
            selected={view === option} onPress={() => setView(view === option ? "all" : option)} />
        </View>)}
    </ScrollView></Animated.View> : null}
    {nudge ? <Animated.View entering={entering} style={nudgeFade}><TrackerNudge onSetUp={() => setSetup(true)} onDismiss={() => sample ? setSampleNudge(false) : dismissNudge()} /></Animated.View> : null}
  </View>;

  return <>
    {/* The bar's own title is there, unseen, for the shape of iOS's blur. A
        pushed copy (Kit's sample) has no Back in it: swipe from the edge. */}
    <Stack.Screen options={systemBar
      ? { headerShown: true, headerBackVisible: false, title: "Tracker", headerTitleStyle: { color: "transparent" }, headerRight: () => (data?.length ?? 0) > 0 ? <IconButton icon="stats" label="Stats" onPress={() => setStats(true)} inBar /> : null,
        scrollEdgeEffects: { top: "soft", bottom: "automatic", left: "automatic", right: "automatic" } }
      : { headerShown: false }} />
    <ListMotionProvider value={listMotion.value} fade={rowsFade}>
    <FlashList ref={list} {...tabBarScroll} data={items} keyExtractor={(item) => item.key} getItemType={(item) => item.kind}
      CellRendererComponent={ListMotionCell}
      contentInsetAdjustmentBehavior="automatic" style={styles.fill} contentContainerStyle={{ paddingBottom: tabSpace }}
      ListHeaderComponent={header}
      renderItem={({ item, index }) => <Animated.View entering={entering}>{item.kind === "stage"
        ? <SectionHeader title={stageGroupLabels[item.group]} count={item.count} leading={<StageMark stage={item.group} size={18} />}
          onPress={() => setView(item.group)} first={index === 0} />
        : item.kind === "section"
        ? <SectionHeader title={item.title} count={item.count} first={index === 0} />
        : <TrackerRow application={item.application} sample={Boolean(sample)} thread={item.application.job_id ? byJob.get(item.application.job_id) : undefined} onMove={movesAtOnce ? moveNow : undefined} />}</Animated.View>}
      refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={theme.ui.color["ink-3"]} />}
      ListEmptyComponent={sample ? null : applications.isPending ? <RowPlaceholders chips={settles} giveWay={settles} /> : <View style={[styles.empty, { paddingTop: height * EMPTY_TOP }]}>
        {applications.isError
          ? <EmptyState title="Tracker didn't load" message="Your applications are safe."
            action={{ label: "Try again", variant: "secondary", pending: applications.isFetching, onPress: () => void applications.refetch() }} />
          : <EmptyState slips title="Nothing yet" message="Jobs you save or apply to show up here."
            action={{ label: "Browse jobs", onPress: () => goToTab("(jobs)") }} />}
      </View>} />
    </ListMotionProvider>
    {systemBar
      ? <TopEdgeBarName y={edge.y} name="Tracker" />
      : <TopEdge y={edge.y} name="Tracker" action={statsButton} />}
    {sample
      ? <EmailSetupSheet open={setup} onClosed={() => setSetup(false)} inbox={sampleTracking.inbox} prefs={sampleTracking.prefs} actions={sampleTracking.actions} />
      : <LiveEmailSetupSheet open={setup} onClosed={() => setSetup(false)} />}
    <SheetModal open={stats} onClosed={() => setStats(false)}>
      <SheetStep id="stats">
        <SheetHeader title="Stats" />
        <Text tone="ink-2">Coming soon: how your applications move, week by week.</Text>
      </SheetStep>
    </SheetModal>
  </>;
}

/** A row opens its job; long-press moves it to another stage or removes it
 * (a native menu, text only). */
function TrackerRow({ application, sample, thread, onMove }: {
  application: Application; sample: boolean; thread?: OutreachThread;
  /** Moves the row before the server answers; returns how to put it back. */
  onMove?: (application: Application, stage: ApplicationStage) => (() => void) | undefined;
}) {
  const update = useUpdateApplication();
  const remove = useRemoveApplication();
  // Its page grows out of the row (Paper "Signature moments · Nov 8", 1).
  const zoom = useMotionTrial("zoom");
  // Fetched while the row is on screen, so the page that grows out of it
  // is already whole (owner, Nov 8: a spinner showed inside the zoom).
  const queryClient = useQueryClient();
  const api = useApi();
  const opens = sample ? null : application.stage === "saved" ? application.job_id : application.id;
  useEffect(() => {
    if (!opens) return;
    if (application.stage === "saved") void queryClient.prefetchQuery({ ...jobQueryOptions(api, opens), staleTime: READY_FOR });
    else void queryClient.prefetchQuery({ ...applicationQueryOptions(api, opens), staleTime: READY_FOR });
  }, [opens, application.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  const outreach = thread && application.stage !== "saved" ? trackerOutreachLine(thread) : null;
  const row = <JobRow headline="company" company={companyName(application)} title={jobTitle(application)}
    facts={outreach ?? trackerFacts(application)} age={trackerAge(application.stage_changed_at)}
    logo={{ name: application.company_name, uri: logoUri(application.company_domain ?? application.job?.company_domain) }} />;
  // A saved job that left the catalog has no page to open.
  if (!sample && !application.job_id && application.stage === "saved") return row;
  const move = (stage: ApplicationStage) => {
    // One, as a stamp meeting the paper: you don't see the stub tear here.
    if (stage === "applied") haptics.tap();
    const putBack = onMove?.(application, stage);
    if (sample) return;
    update.mutate({ id: application.id, stage }, {
      onError: () => {
        putBack?.();
        toast.error("Couldn't move it. Try again.");
      },
    });
  };
  const forget = () => sample ? undefined : remove.mutate({ id: application.id, jobId: application.job_id }, {
    onError: () => toast.error("Couldn't remove it. Try again."),
  });
  // Past Saved a row opens the application; a saved job has no stub yet.
  const zoomId = zoom && !sample ? rowZoomId("(library)", application.id) : null;
  const zooms = zoomId ? zoomParams(zoomId) : {};
  const href = application.stage === "saved" && application.job_id
    ? { pathname: "/(tabs)/(library)/jobs/[jobId]" as const, params: { jobId: application.job_id, ...zooms } }
    : { pathname: "/(tabs)/(library)/applications/[applicationId]" as const, params: { applicationId: application.id, ...zooms } };
  // Samples have no pages to open, but keep the menu.
  return <Link href={href} asChild onPress={sample ? (event) => event.preventDefault() : undefined}>
    <Link.Trigger><Zoomed id={zoomId}>{row}</Zoomed></Link.Trigger>
    {sample ? null : <Link.Preview />}
    <Link.Menu>
      <Link.Menu title="Move to">
        {MOVE_TO.map((option) => <Link.MenuAction key={option.stage} isOn={application.stage === option.stage}
          onPress={() => { if (application.stage !== option.stage) move(option.stage); }}>{option.label}</Link.MenuAction>)}
      </Link.Menu>
      <Link.Menu inline title="">
        {glyphMenuAction({ id: "remove", title: "Stop tracking", glyph: "remove", destructive: true, onSelect: forget })}
      </Link.Menu>
    </Link.Menu>
  </Link>;
}

const styles = StyleSheet.create((theme) => ({
  // No color of its own: a list can't take the sheet's change at once, and
  // the tab's page color is right behind it.
  fill: { flex: 1 },
  header: { paddingHorizontal: theme.ui.size.gutter },
  // On the bar's own row, beside its button; the chips start at the bar's
  // lower edge.
  underBar: { position: "absolute", top: TAB_HEADER_IN_BAR, left: 0, right: 0 },
  chipsUnderBar: { paddingTop: 0 },
  chips: { gap: theme.ui.space["2"], paddingHorizontal: theme.ui.size.gutter, paddingTop: theme.ui.space["3"], paddingBottom: theme.ui.space["2"] },
  // Set from the top at Today's height, so the picture stays put between tabs.
  empty: {},
}));
