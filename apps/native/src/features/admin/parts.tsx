import { useSession } from "@pinkslip/data";
import type { ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { EmptyState, PageLoading } from "../../ui";

/** Admin screens render only for an admin session; anyone else who lands on
 * one (a stale link) sees why instead of an empty page. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  if (session.isPending) return <View style={styles.center}><PageLoading /></View>;
  if (!session.data?.me?.is_admin) return <View style={styles.center}><EmptyState title="Admin only" message="Sign in with an admin account to use these tools." /></View>;
  return <>{children}</>;
}

const styles = StyleSheet.create((theme) => ({
  center: { flex: 1, justifyContent: "center", backgroundColor: theme.ui.color.bg },
}));
