import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { unlockPasswords } from "../../../platform/face-id";
import { forgetWorkdaySignIn, keepWorkdayPassword, workdaySignIns, type WorkdaySignIn } from "../../../platform/autofill/workday-account";
import { CompanyLogo, EmptyState, Icon, ListGroup, ListItem, Menu, toast, useCopy } from "../../../ui";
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
}

/** Workday sign-ins kept on this iPhone: a row per site, whose menu copies
 * the email or password or removes it. A site whose password they type
 * themselves has no Copy password. */
export function WorkdaySignInsView({ signIns, onRemove, onKeepPassword, onUnlock }: WorkdaySignInsViewProps) {
  const title = "Workday sign-ins";
  if (!signIns) return <YouPage title={title}>{null}</YouPage>;
  if (signIns.length === 0) {
    return <YouPage title={title}>
      <EmptyState title="No sign-ins" message="Workday accounts Pinkslip makes, and passwords you keep, show up here." />
    </YouPage>;
  }
  return <YouPage title={title}>
    <ListGroup surface="fill" inset="leading" footer="Kept on this iPhone only.">
      {signIns.map((signIn) => <SignInRow key={signIn.host} signIn={signIn} onRemove={onRemove} onKeepPassword={onKeepPassword} onUnlock={onUnlock} />)}
    </ListGroup>
  </YouPage>;
}

function SignInRow({ signIn, onRemove, onKeepPassword, onUnlock }: { signIn: WorkdaySignIn } & Pick<WorkdaySignInsViewProps, "onRemove" | "onKeepPassword" | "onUnlock">) {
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
  const menu = <Menu title="" items={[
    { id: "email", title: "Copy email", onSelect: () => { email.copy(); toast.success("Email copied"); } },
    signIn.password
      ? { id: "password", title: "Copy password", onSelect: () => void onUnlock(`Copy your ${name} password`).then((open) => {
        if (!open) return;
        password.copy();
        toast.success("Password copied");
      }) }
      : { id: "add", title: "Add password", onSelect: addPassword },
    { id: "remove", title: "Remove", destructive: true, onSelect: remove },
  ]}>
    <View style={styles.more} accessibilityRole="button" accessibilityLabel={`${name} sign-in actions`}>
      <Icon name="more" size={20} tone="ink-2" />
    </View>
  </Menu>;
  // The menu opens from the dots, so the row it acts on stays in view.
  // No password kept: Pinkslip can't sign in on its own until one's added.
  const needsSetup = !signIn.password;
  return <ListItem leading={<CompanyLogo name={name} uri={logoUri(signIn.domain)} />} title={name}
    titleMark={needsSetup ? <View accessible accessibilityLabel="Needs a password"><Icon name="caution" size={15} tone="accent" /></View> : undefined}
    detail={signIn.email} trailing={menu} />;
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
  }} onUnlock={unlockPasswords} />;
}

const styles = StyleSheet.create((theme) => ({
  // A thumb-sized target around the dots.
  more: { minWidth: theme.ui.size.iconButton, minHeight: theme.ui.size.iconButton, alignItems: "flex-end", justifyContent: "center" },
}));
