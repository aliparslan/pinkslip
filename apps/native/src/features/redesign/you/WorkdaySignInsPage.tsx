import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { forgetWorkdaySignIn, workdaySignIns, type WorkdaySignIn } from "../../../platform/autofill/workday-account";
import { CopyGlyph, EmptyState, ListGroup, ListItem, Text, toast, useCopy } from "../../../ui";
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

/** Workday sign-ins: each site's email and password, kept on this iPhone,
 * to copy or remove. A site whose password they type themselves shows only
 * its email. */
export function WorkdaySignInsView({ signIns, onRemove }: WorkdaySignInsViewProps) {
  if (!signIns) return <YouPage title="Workday sign-ins">{null}</YouPage>;
  if (signIns.length === 0) {
    return <YouPage title="Workday sign-ins">
      <EmptyState title="No sign-ins" message="Workday accounts Pinkslip makes, and passwords you keep, show up here." />
    </YouPage>;
  }
  return <YouPage title="Workday sign-ins">
    {signIns.map((signIn) => <SignInCard key={signIn.host} signIn={signIn} onRemove={onRemove} />)}
    <View style={styles.note}><Text role="footnote" tone="ink-3">Kept on this iPhone only. Removing one keeps the Workday account.</Text></View>
  </YouPage>;
}

function SignInCard({ signIn, onRemove }: { signIn: WorkdaySignIn; onRemove: WorkdaySignInsViewProps["onRemove"] }) {
  const name = signInName(signIn);
  const email = useCopy(signIn.email);
  const password = useCopy(signIn.password);
  const remove = () => Alert.alert(`Remove ${name}'s sign-in?`, "Pinkslip forgets it on this iPhone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Remove", style: "destructive", onPress: () => void onRemove(signIn).catch(() => toast.error(`Couldn't remove ${name}. Try again.`)) },
  ]);
  return <ListGroup surface="fill" header={name}>
    <ListItem title="Email" value={signIn.email} onPress={email.copy} trailing={<CopyGlyph copied={email.copied} size={18} tone="ink-3" />} />
    {signIn.password
      ? <ListItem title="Password" value="••••••••••" onPress={password.copy} trailing={<CopyGlyph copied={password.copied} size={18} tone="ink-3" />} />
      : <ListItem title="Password" value="You type it" />}
    <ListItem title="Remove" destructive onPress={remove} />
  </ListGroup>;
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
  note: { paddingHorizontal: theme.ui.size.gutter },
}));
