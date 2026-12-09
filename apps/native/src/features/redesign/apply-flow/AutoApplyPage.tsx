import type { AutoApplyMode, AutoApplyPause, AutoApplyScope, AutoApplySettings, WrittenMode } from "@pinkslip/core/api";
import { useAutoApplySettings, useCompanies, usePlan, useSaveAutoApplySettings } from "@pinkslip/data";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Menu } from "../../../ui";
import { GroupLabel, Icon, Radio, RowPlaceholders, Text, toast } from "../../../ui";
import { YouPage } from "../you/Page";
import { howManyLabel, pausedLine } from "./auto-apply-facts";

/**
 * Auto-apply (owner, 2026-10-29, Paper "Auto-apply settings · Oct 29", after
 * the morning list was dropped): how a strong match is handled as it posts,
 * then Which jobs. Ask me, Apply for me (Pro; "Pro" where the radio would be
 * on Free) or Off, and Pause as a row that opens its menu in place, or
 * "Paused until …" with Resume. Which jobs says how many the plan allows and
 * opens the hidden companies. One footnote. Where following is open, Which
 * jobs also picks the companies: all, or only the ones you follow (owner,
 * 2026-12-09).
 *
 * Written answers (owner, 2026-12-08), where the account has them: off,
 * drafts the person reads, or drafts Pinkslip sends unread. Turning one on
 * says the risks first.
 */
export interface AutoApplyViewProps {
  settings: AutoApplySettings;
  /** "3 a week", "Up to 10 a day"; undefined while the plan loads. */
  howMany?: string;
  hidden?: number;
  onMode: (mode: AutoApplyMode) => void;
  /** null resumes. */
  onPause: (pause: AutoApplyPause | null) => void;
  onHidden: () => void;
  onWritten: (written: WrittenMode) => void;
  onScope: (scope: AutoApplyScope) => void;
}

const SCOPES: { scope: AutoApplyScope; title: string }[] = [
  { scope: "all", title: "All" },
  { scope: "following", title: "Ones I follow" },
];

const MODES: { mode: AutoApplyMode; title: string }[] = [
  { mode: "ask", title: "Ask me" },
  { mode: "auto", title: "Apply for me" },
  { mode: "off", title: "Off" },
];

const WRITTEN: { written: WrittenMode; title: string }[] = [
  { written: "off", title: "Off" },
  { written: "draft", title: "Drafts I read" },
  { written: "send", title: "Draft and send" },
];

/** What turning written answers on means, said before it's on. */
const WRITTEN_RISKS: Record<Exclude<WrittenMode, "off">, { title: string; message: string; button: string }> = {
  draft: {
    title: "Draft written answers?",
    message: "Pinkslip drafts answers like \"Why this company?\" from your resume and the job. Drafts can read as generic, and some employers screen out AI-written answers. You read each one before it's sent.",
    button: "Draft",
  },
  send: {
    title: "Send drafts unread?",
    message: "When Pinkslip applies for you, it sends its drafts without showing you. Drafts can read as generic, and some employers screen out AI-written answers.",
    button: "Send unread",
  },
};

function chooseWritten(written: WrittenMode, current: WrittenMode, onWritten: (written: WrittenMode) => void) {
  if (written === current) return;
  if (written === "off") return onWritten(written);
  const risks = WRITTEN_RISKS[written];
  Alert.alert(risks.title, risks.message, [
    { text: "Cancel", style: "cancel" },
    { text: risks.button, isPreferred: true, onPress: () => onWritten(written) },
  ]);
}

export function AutoApplyView({ settings, howMany, hidden, onMode, onPause, onHidden, onWritten, onScope }: AutoApplyViewProps) {
  return <YouPage title="Auto-apply">
    <Card>
      {MODES.map(({ mode, title }, index) => {
        const locked = mode === "auto" && !settings.can_automate;
        const row = <>
          <Text flex>{title}</Text>
          {locked ? <Text tone="ink-3">Pro</Text> : <Radio selected={settings.mode === mode} />}
        </>;
        return locked
          ? <View key={mode} style={styles.row}>{row}</View>
          : <RadioRow key={mode} title={title} selected={settings.mode === mode} onPress={() => onMode(mode)} />;
      })}
      {settings.paused_until
        ? <View style={styles.row}>
          <Text flex>{pausedLine(settings)}</Text>
          <Pressable onPress={() => onPause(null)} accessibilityRole="button" hitSlop={8}><Text weight="medium">Resume</Text></Pressable>
        </View>
        : <View style={styles.row}>
          <Text flex>Pause</Text>
          <Menu title="" items={[
            { id: "day", title: "For a day", onSelect: () => onPause("day") },
            { id: "week", title: "For a week", onSelect: () => onPause("week") },
            { id: "until_resumed", title: "Until I turn it back on", onSelect: () => onPause("until_resumed") },
          ]}>
            <View style={styles.menuValue} accessibilityRole="button" accessibilityLabel="Pause"><Icon name="pick" size={12} tone="ink-4" /></View>
          </Menu>
        </View>}
    </Card>
    <View style={styles.group}>
      <GroupLabel title="Which jobs" />
      <Card bare>
        {settings.can_follow ? <View style={styles.row}>
          <Text flex>Companies</Text>
          <Menu title="" items={SCOPES.map(({ scope, title }) => ({ id: scope, title, checked: settings.scope === scope, onSelect: () => onScope(scope) }))}>
            <View style={styles.menuValue} accessibilityRole="button" accessibilityLabel="Companies">
              <Text tone="ink-3">{SCOPES.find(({ scope }) => scope === settings.scope)?.title ?? "All"}</Text>
              <Icon name="pick" size={12} tone="ink-4" />
            </View>
          </Menu>
        </View> : null}
        <View style={styles.row}>
          <Text flex>How many</Text>
          {howMany ? <Text tone="ink-3">{howMany}</Text> : null}
          <View style={styles.room} />
        </View>
        <Pressable onPress={onHidden} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text flex>Hidden companies</Text>
          {hidden !== undefined ? <Text tone="ink-3">{String(hidden)}</Text> : null}
          <Icon name="disclosure" size={12} tone="ink-4" />
        </Pressable>
      </Card>
      <Text role="footnote" tone="ink-3">Only strong matches. A question only you can answer waits for you.</Text>
    </View>
    {settings.can_write ? <View style={styles.group}>
      <GroupLabel title="Written answers" />
      <Card bare>
        {WRITTEN.map(({ written, title }) => <RadioRow key={written} title={title} selected={settings.written === written}
          onPress={() => chooseWritten(written, settings.written, onWritten)} />)}
      </Card>
      <Text role="footnote" tone="ink-3">From your resume and the job. Never for employers that ask for no AI.</Text>
    </View> : null}
  </YouPage>;
}

function RadioRow({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <Text flex>{title}</Text>
    <Radio selected={selected} />
  </Pressable>;
}

function Card({ children, bare }: { children: React.ReactNode; bare?: boolean }) {
  return <View style={bare ? null : styles.group}>{children}</View>;
}

/** You → Auto-apply, on the live settings. Shown where sends are on. */
export function AutoApplyPage() {
  const settings = useAutoApplySettings();
  const save = useSaveAutoApplySettings();
  const plan = usePlan();
  const companies = useCompanies();
  if (!settings.data) return <YouPage title="Auto-apply"><RowPlaceholders rows={4} /></YouPage>;
  const failed = () => toast.error("Couldn't change that. Try again.");
  return <AutoApplyView settings={settings.data}
    howMany={howManyLabel(plan.data?.allowances.find((allowance) => allowance.kind === "auto_apply_send"))}
    hidden={companies.data?.filter((company) => Boolean(company.blocked)).length}
    onMode={(mode) => save.mutate({ mode }, {
      // Apply for me is Pro; the server says so if the plan lapsed meanwhile.
      onError: (error) => toast.error(error instanceof Error && error.message ? error.message : "Couldn't change that. Try again."),
    })}
    onPause={(pause) => save.mutate({ pause }, { onError: failed })}
    onHidden={() => router.push("/you/companies" as Href)}
    onWritten={(written) => save.mutate({ written }, { onError: failed })}
    onScope={(scope) => save.mutate({ scope }, { onError: failed })} />;
}

/** The kit's copy (Paper S1 to S3); nothing is saved. */
export function SampleAutoApplyPage({ paused, pro }: { paused?: boolean; pro?: boolean }) {
  const [settings, setSettings] = useState<AutoApplySettings>({
    mode: pro ? "auto" : "ask",
    paused_until: paused ? new Date(Date.now() + 86_400_000).toISOString() : null,
    paused_indefinitely: false,
    can_automate: Boolean(pro),
    written: "off",
    can_write: true,
    scope: "all",
    can_follow: true,
  });
  return <AutoApplyView settings={settings} howMany={pro ? "Up to 10 a day" : "3 a week"} hidden={4}
    onMode={(mode) => setSettings({ ...settings, mode })}
    onPause={(pause) => setSettings({
      ...settings,
      paused_until: pause === null ? null : new Date(Date.now() + (pause === "week" ? 7 : pause === "day" ? 1 : 3650) * 86_400_000).toISOString(),
      paused_indefinitely: pause === "until_resumed",
    })}
    onHidden={() => router.push("/you/companies?sample=on" as Href)}
    onWritten={(written) => setSettings({ ...settings, written })}
    onScope={(scope) => setSettings({ ...settings, scope })} />;
}

const styles = StyleSheet.create((theme) => ({
  group: { gap: theme.ui.space["1"], paddingHorizontal: theme.ui.size.gutter },
  row: { minHeight: theme.ui.size.openRow, flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"] },
  pressed: { opacity: 0.6 },
  menuValue: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"] },
  room: { width: 12 },
}));
