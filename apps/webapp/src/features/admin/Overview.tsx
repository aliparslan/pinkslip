import { productHealthGroups, type MetricRow } from "@pinkslip/core/admin-format";
import { useProductMetrics } from "@pinkslip/data";
import { SettingsGroup, SettingsPage } from "../../ui";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Admin.module.css";

function Group({ title, rows, empty }: { title: string; rows: MetricRow[] | null; empty: string }) {
  return <SettingsGroup title={title}>
    {rows
      ? <dl className={styles.metricList}>
        {rows.map(([label, value]) => <div key={label} className={styles.metric}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      : <p className={styles.empty}>{empty}</p>}
  </SettingsGroup>;
}

/** `AdminSection.svelte`: product health for the last period, in the
 * Settings frame's groups. */
export function Overview() {
  const metrics = useProductMetrics();
  return <SettingsPage title="Product health"
    aside={metrics.data && <span className={styles.aside}>Last {metrics.data.period_days} days</span>}>
    {metrics.isPending ? <PageLoading label="Loading product health" />
      : metrics.isError ? <InlineFailure title="Product health didn't load" onRetry={() => void metrics.refetch()} retrying={metrics.isFetching} />
      : productHealthGroups(metrics.data).map((group) => <Group key={group.title} {...group} />)}
  </SettingsPage>;
}
