import { useState } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button, CompanyLogo, EmptyState, RowPlaceholders, Text, toast } from "../../../ui";
import { logoUri } from "../../jobs/CompanyLogo";
import { YouPage } from "./Page";

export interface ListedCompany {
  id: string;
  name: string;
  website?: string | null;
}

export interface CompanyListViewProps {
  title: string;
  companies: readonly ListedCompany[] | undefined;
  failed?: boolean;
  onRetry?: () => void;
  empty: { title: string; message: string };
  footnote: string;
  /** The row's one button ("Show", "Unfollow") and what it does. */
  action: { label: string; failed: (name: string) => string; run: (company: ListedCompany) => Promise<void> };
}

/** A You page of companies, each with one button: Hidden companies (Show)
 * and Following (Unfollow). */
export function CompanyListView({ title, companies, failed = false, onRetry, empty, footnote, action }: CompanyListViewProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const run = (company: ListedCompany) => {
    setBusy(company.id);
    action.run(company).catch(() => toast.error(action.failed(company.name))).finally(() => setBusy(null));
  };
  if (!companies) {
    return <YouPage title={title}>
      {failed ? <EmptyState title={`${title} didn't load`} message="Check your connection and try again."
        action={onRetry ? { label: "Try again", variant: "secondary", onPress: onRetry } : undefined} />
        : <RowPlaceholders rows={4} lines={1} />}
    </YouPage>;
  }
  return <YouPage title={title}>
    {companies.length === 0
      ? <EmptyState title={empty.title} message={empty.message} />
      : <View style={styles.list}>
        <View>
          {companies.map((company) => <View key={company.id} style={styles.row}>
            <CompanyLogo name={company.name} uri={logoUri(company.website)} />
            <View style={styles.name}><Text weight="medium" lines={1}>{company.name}</Text></View>
            <Button size="small" pending={busy === company.id} accessibilityLabel={`${action.label} ${company.name}`} onPress={() => run(company)}>{action.label}</Button>
          </View>)}
        </View>
        <Text role="footnote" tone="ink-3">{footnote}</Text>
      </View>}
  </YouPage>;
}

const styles = StyleSheet.create((theme) => ({
  list: { paddingHorizontal: theme.ui.size.gutter, gap: theme.ui.space["6"] },
  row: { flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"], paddingVertical: theme.ui.space["3"] },
  name: { flex: 1, minWidth: 0 },
}));
