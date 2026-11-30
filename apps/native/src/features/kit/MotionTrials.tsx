import { ListGroup, ListItem } from "../../ui";
import { MOTION_TRIALS, offUntilOn, setMotionTrial, useMotionTrial, type MotionTrial } from "../../ui/motion-trial";

/** Dev-only: the motion switches still being judged, off until switched on. */
export function JudgedTrials() {
  return <ListGroup header="Being judged" footer="Off until switched on. Kept on this phone.">
    {MOTION_TRIALS.filter((trial) => offUntilOn(trial.id)).map((trial) => <TrialRow key={trial.id} {...trial} />)}
  </ListGroup>;
}

/** Dev-only: the Nov 8 fixes (docs/motion-fixes-2026-11-08.md), on since then. */
export function EarlierTrials() {
  return <ListGroup header="On since Nov 8" footer="Switch one off to see what the app did before. Kept on this phone. Reduce Motion keeps them still.">
    {MOTION_TRIALS.filter((trial) => !offUntilOn(trial.id)).map((trial) => <TrialRow key={trial.id} {...trial} />)}
  </ListGroup>;
}

function TrialRow({ id, title, today, proposed }: { id: MotionTrial; title: string; today: string; proposed: string }) {
  const on = useMotionTrial(id);
  return <ListItem title={title} detail={on ? proposed : today} accessory="switch" selected={on} onToggle={(next) => setMotionTrial(id, next)} />;
}
