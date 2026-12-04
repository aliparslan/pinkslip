import { productHealthGroups } from "@pinkslip/core/admin-format";
import { useProductMetrics } from "@pinkslip/data";
import { TableScreen } from "../../ui";
import { InlineFailure, PageLoading } from "../states/LoadStates";
import styles from "./Overview.module.css";

/**
 * Manage's Overview at a computer (owner, 2026-12-04): product health for
 * the period as groups of figures side by side across the page, read at a
 * glance, rather than one card under another in a column.
 */
export function Overview() {
  const metrics = useProductMetrics();
  return <TableScreen title="Product health"
    actions={metrics.data && <span className={styles.period}>Last {metrics.data.period_days} days</span>}>
    {metrics.isPending ? <PageLoading label="Loading product health" />
      : metrics.isError ? <div className={styles.failure}><InlineFailure title="Product health didn't load" onRetry={() => void metrics.refetch()} retrying={metrics.isFetching} /></div>
      : <div className={styles.groups}>
        {productHealthGroups(metrics.data).map((group) => <section key={group.title} className={styles.group} aria-labelledby={`health-${group.title}`}>
          <h2 id={`health-${group.title}`} className={styles.title}>{group.title}</h2>
          {group.rows
            ? <dl className={styles.rows}>
              {group.rows.map(([label, value]) => <div key={label} className={styles.row}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            : <p className={styles.empty}>{group.empty}</p>}
        </section>)}
      </div>}
  </TableScreen>;
}
