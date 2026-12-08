import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { forgetWorkdaySignIn, workdaySignIns, type WorkdaySignIn } from "../../../platform/autofill/workday-account";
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
}

/** Workday sign-ins kept on this iPhone: a row per site, whose menu copies
 * the email or password or removes it. A site whose password they type
 * themselves has no Copy password. */
export function WorkdaySignInsView({ signIns, onRemove }: WorkdaySignInsViewProps) {
  const title = "Workday sign-ins";
  if (!signIns) return <YouPage title={title}>{null}</YouPage>;
  if (signIns.length === 0) {
    return <YouPage title={title}>
      <EmptyState title="No sign-ins" message="Workday accounts Pinkslip makes, and passwords you keep, show up here." />
    </YouPage>;
  }
  return <YouPage title={title}>
    <ListGroup surface="fill" inset="leading" footer="Kept on this iPhone only.">
      {signIns.map((signIn) => <SignInRow key={signIn.host} signIn={signIn} onRemove={onRemove} />)}
    </ListGroup>
  </YouPage>;
}

function SignInRow({ signIn, onRemove }: { signIn: WorkdaySignIn; onRemove: WorkdaySignInsViewProps["onRemove"] }) {
  const name = signInName(signIn);
  const email = useCopy(signIn.email);
  const password = useCopy(signIn.password);
  const remove = () => Alert.alert(`Remove ${name}'s sign-in?`, "Pinkslip forgets it on this iPhone. The Workday account stays.", [
    { text: "Cancel", style: "cancel" },
    { text: "Remove", style: "destructive", onPress: () => void onRemove(signIn).catch(() => toast.error(`Couldn't remove ${name}. Try again.`)) },
  ]);
  const menu = <Menu title="" items={[
    { id: "email", title: "Copy email", onSelect: () => { email.copy(); toast.success("Email copied"); } },
    signIn.password ? { id: "password", title: "Copy password", onSelect: () => { password.copy(); toast.success("Password copied"); } } : null,
    { id: "remove", title: "Remove", destructive: true, onSelect: remove },
  ]}>
    <View style={styles.more} accessibilityRole="button" accessibilityLabel={`${name} sign-in actions`}>
      <Icon name="more" size={20} tone="ink-2" />
    </View>
  </Menu>;
  // The menu opens from the dots, so the row it acts on stays in view.
  return <ListItem leading={<CompanyLogo name={name} uri={logoUri(signIn.domain)} />} title={name}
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
  }} />;
}

const styles = StyleSheet.create((theme) => ({
  // A thumb-sized target around the dots.
  more: { minWidth: theme.ui.size.iconButton, minHeight: theme.ui.size.iconButton, alignItems: "flex-end", justifyContent: "center" },
}));
