import { useMemo } from "react";
import { useToday } from "@pinkslip/data";
import { Text } from "../../ui";
import { websitePlan } from "./plan";
import styles from "./Today.module.css";

/** The empty side of Today's two panes. With nothing on Today there's nothing
 * to pick, so the pane stays blank rather than asking (live check,
 * 2026-12-03: "all caught up" sat beside "Pick something"). */
export function SelectToday() {
  const today = useToday();
  const rows = useMemo(() => {
    if (!today.data) return 0;
    const plan = websitePlan(today.data, null);
    return plan.needsYou.length + plan.changed.length + plan.comingUp.length;
  }, [today.data]);
  return <div className={styles.pick}>
    {rows > 0 && <Text role="subhead" tone="ink-3">Pick something to see it here.</Text>}
  </div>;
}
