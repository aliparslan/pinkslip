import { useSession } from "@pinkslip/data";
import { LiveLine } from "../../ui";
import { useLiveSends } from "./live-sends";
import styles from "./LiveSendsLine.module.css";

export function LiveSendsLine() {
  const { facts, done, single, domainOf, open } = useLiveSends();
  // One send is the pill's, for admins on desktop (LiveSendsPill).
  const pill = Boolean(useSession().data?.me?.is_admin) && single;
  if (pill) return null;
  if (facts) {
    const { state, jobId } = facts;
    const company = state.company || undefined;
    const waiting = state.kind === "needs" && !state.group;
    return <div className={styles.root}>
      {state.kind === "sending"
        ? <LiveLine company={company} domain={domainOf(company)} share={state.share}
          words={`Applying to ${state.company}${state.count ? ` · ${state.count}` : ""}`}
          onPress={jobId ? () => open(jobId) : undefined} />
        : <LiveLine company={waiting ? company : undefined} domain={domainOf(company)} words={state.words} action={state.action}
          detail={state.detail} onPress={jobId ? () => open(jobId) : undefined} />}
    </div>;
  }
  if (done) {
    const jobId = done.send?.job_id;
    return <div className={styles.root}>
      <LiveLine company={done.send?.company ?? undefined} domain={domainOf(done.send?.company)} words={done.words} detail={done.detail}
        onPress={jobId ? () => open(jobId) : undefined} />
    </div>;
  }
  return null;
}
