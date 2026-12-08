import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { faceIdReady, unlockPasswords } from "../../../platform/face-id";
import { forgetWorkdaySignIn, keepWorkdayPassword, workdaySignIns, type WorkdaySignIn } from "../../../platform/autofill/workday-account";
import { Button, CompanyLogo, EmptyState, Explainer, GlyphMenu, Icon, ListGroup, ListItem, PageBarButton, SheetHeader, SheetModal, SheetScroll, SheetStep, toast, useCopy, useSheet } from "../../../ui";
import { logoUri } from "../../jobs/CompanyLogo";
import { YouPage } from "./Page";

/** "NVIDIA" as the application named it, or the site's first word. */
export function signInName(signIn: Pick<WorkdaySignIn, "company" | "host">) {
  const word = signIn.host.split(".")[0] ?? signIn.host;
  return signIn.company?.trim() || `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}

export interface WorkdaySignInsViewProps {
  signIns: readonly WorkdaySignIn[] | undefined;
  onRemove: (signIn: WorkdaySignIn) => Promise<void>;
  onKeepPassword: (signIn: WorkdaySignIn, password: string) => Promise<void>;
  /** Face ID before a password is copied. */
  onUnlock: (reason: string) => Promise<boolean>;
  /** The help says Face ID guards a copy only on a build that has it. */
  faceId: boolean;
}

/** Workday sign-ins kept on this iPhone: a row per site, whose menu copies
 * the email or password or removes it. A site whose password they type
 * themselves has no Copy password. */
export function WorkdaySignInsView({ signIns, onRemove, onKeepPassword, onUnlock, faceId }: WorkdaySignInsViewProps) {
  const title = "Workday sign-ins";
  const [helping, setHelping] = useState(false);
  const help = <PageBarButton icon="question" label="How sign-ins work" onPress={() => setHelping(true)} />;
  const sheet = <SignInsHelp open={helping} onClosed={() => setHelping(false)} faceId={faceId} />;
  if (!signIns) return <YouPage title={title} action={help}>{sheet}</YouPage>;
  if (signIns.length === 0) {
    return <YouPage title={title} action={help}>
      {sheet}
      <EmptyState title="No sign-ins" message="Workday accounts Pinkslip makes, and passwords you keep, show up here." />
    </YouPage>;
  }
  // One email for every site is said once, below, not on each row.
  const emails = new Set(signIns.map((signIn) => signIn.email));
  const shared = emails.size === 1 ? signIns[0]!.email : null;
  return <YouPage title={title} action={help}>
    {sheet}
    <ListGroup surface="fill" inset="leading" footer={shared ? `Signed in as ${shared}. Kept on this iPhone only.` : "Kept on this iPhone only."}>
      {signIns.map((signIn) => <SignInRow key={signIn.host} signIn={signIn} showEmail={!shared} onRemove={onRemove} onKeepPassword={onKeepPassword} onUnlock={onUnlock} />)}
    </ListGroup>
  </YouPage>;
}

function SignInRow({ signIn, showEmail, onRemove, onKeepPassword, onUnlock }: { signIn: WorkdaySignIn; showEmail: boolean } & Pick<WorkdaySignInsViewProps, "onRemove" | "onKeepPassword" | "onUnlock">) {
  const name = signInName(signIn);
  const email = useCopy(signIn.email);
  const password = useCopy(signIn.password);
  const remove = () => Alert.alert(`Remove ${name}'s sign-in?`, "Pinkslip forgets it on this iPhone. The Workday account stays.", [
    { text: "Cancel", style: "cancel" },
    { text: "Remove", style: "destructive", onPress: () => void onRemove(signIn).catch(() => toast.error(`Couldn't remove ${name}. Try again.`)) },
  ]);
  const addPassword = () => Alert.prompt(`${name} password`, "Pinkslip signs you in with it next time. It stays on this iPhone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Save", onPress: (typed?: string) => {
      if (!typed) return;
      void onKeepPassword(signIn, typed).then(() => toast.success("Password saved"), () => toast.error("Couldn't save it. Try again."));
    } },
  ], "secure-text");
  // The whole row opens the menu; the dots only say there is one. No
  // password kept: Pinkslip can't sign in on its own until one's added.
  const needs = !signIn.password;
  const row = <View accessibilityRole="button" accessibilityLabel={`${name} sign-in actions`}>
    <ListItem leading={<CompanyLogo name={name} uri={logoUri(signIn.domain)} size="stack" />} title={name}
      titleMark={needs ? <View accessible accessibilityLabel="Needs a password"><Icon name="caution" size={15} tone="accent" /></View> : undefined}
      detail={showEmail ? signIn.email : undefined}
      trailing={<View style={styles.more}><Icon name="more" size={20} tone="ink-2" /></View>} />
  </View>;
  return <GlyphMenu fill items={[
    { id: "email", title: "Copy email", glyph: "email", onSelect: () => { email.copy(); toast.success("Email copied"); } },
    signIn.password
      ? { id: "password", title: "Copy password", glyph: "password", onSelect: () => void onUnlock(`Copy your ${name} password`).then((open) => {
        if (!open) return;
        password.copy();
        toast.success("Password copied");
      }) }
      : { id: "add", title: "Add password", glyph: "password", onSelect: addPassword },
  ]} last={[{ id: "remove", title: "Remove", glyph: "delete", destructive: true, onSelect: remove }]}>
    {row}
  </GlyphMenu>;
}

/** How sign-ins work and why they're safe, from the ? on the page. Every
 * line is checked against the code: passwords sit in the Keychain on this
 * device only, and the form reader never reads a password box (2026-12-08). */
function SignInsHelp({ open, onClosed, faceId }: { open: boolean; onClosed: () => void; faceId: boolean }) {
  return <SheetModal open={open} onClosed={onClosed}><SignInsHelpStep faceId={faceId} /></SheetModal>;
}

function SignInsHelpStep({ faceId }: { faceId: boolean }) {
  const sheet = useSheet();
  return <SheetStep id="help">
    <SheetHeader title="How sign-ins work" />
    <SheetScroll style={styles.help}>
      <Explainer lede="Most Workday sites want an account before you can apply. Pinkslip makes one the first time, then signs you in every time after." paragraphs={[
        { lead: "The password.", text: "A long, random one made on this iPhone, used with your resume's email." },
        { lead: "Why it's safe.", text: `Passwords stay in this iPhone's Keychain. They're never sent to Pinkslip or synced to iCloud. Each one is used on its own site only${faceId ? ", and copying one asks for Face ID" : ""}.` },
        { lead: "Needs a password.", text: "A row with a warning has none kept yet. Add one from its menu." },
      ]} />
    </SheetScroll>
    <Button fullWidth onPress={sheet.close}>Got it</Button>
  </SheetStep>;
}

/** The sign-ins on this phone, read again each time the page or You shows. */
export function useWorkdaySignIns() {
  const [signIns, setSignIns] = useState<WorkdaySignIn[] | undefined>(undefined);
  const reload = useCallback(() => {
    let live = true;
    void workdaySignIns().then((found) => { if (live) setSignIns(found); }, () => { if (live) setSignIns([]); });
    return () => { live = false; };
  }, []);
  useFocusEffect(reload);
  return { signIns, reload };
}

/** Workday sign-ins on this phone. */
export function WorkdaySignInsPage() {
  const { signIns, reload } = useWorkdaySignIns();
  return <WorkdaySignInsView signIns={signIns} onRemove={async (signIn) => {
    await forgetWorkdaySignIn(signIn.host);
    reload();
  }} onKeepPassword={async (signIn, password) => {
    await keepWorkdayPassword(signIn.host, password);
    reload();
  }} onUnlock={unlockPasswords} faceId={faceIdReady()} />;
}

const styles = StyleSheet.create((theme) => ({
  // Its own height until the words outgrow the sheet, then it scrolls.
  help: { flexGrow: 0, flexShrink: 1 },
  // The dots' place at the row's end.
  more: { minWidth: theme.ui.size.iconButton, minHeight: theme.ui.size.iconButton, alignItems: "flex-end", justifyContent: "center" },
}));
