import { ArrowUUpLeft, BookmarkSimple, CheckCircle, DotsThree, EnvelopeSimpleOpen, EnvelopeSimple, EyeSlash, Prohibit, X } from "@phosphor-icons/react";
import { IconButton, Menu, MenuItem, MenuSeparator } from "../../ui";
import type { JobRowActions, JobRowJob } from "./JobRow";

/** Whether a row has anything to offer in its menu. */
export function hasRowMenu(job: JobRowJob, { onSave, onUnsave, onMarkApplied, onUnmarkApplied, onToggleRead, onHide, onBlock }: JobRowActions): boolean {
  const saved = Boolean(job.saved);
  const applied = Boolean(job.applied);
  return Boolean((onSave && !saved) || (onUnsave && saved) || (onMarkApplied && !applied)
    || (onUnmarkApplied && applied) || onToggleRead || onHide || onBlock);
}

interface RowMenuProps {
  job: JobRowJob;
  viewed: boolean;
  actions: JobRowActions;
  /** Runs an action that removes the row, after the row has slid out. */
  leave: (action: (job: JobRowJob) => void) => void;
}

/** A job row's actions, each shown only when the screen wires it. */
export function RowMenu({ job, viewed, actions, leave }: RowMenuProps) {
  const { onSave, onUnsave, onMarkApplied, onUnmarkApplied, onToggleRead, onHide, onBlock } = actions;
  const saved = Boolean(job.saved);
  const applied = Boolean(job.applied);
  const label = `Actions for ${job.title} at ${job.company_name}`;
  return <Menu align="end" label={label} trigger={<IconButton icon={DotsThree} label={label} look="quiet" />}>
    {onSave && !saved && <MenuItem icon={BookmarkSimple} onSelect={() => onSave(job)}>Save</MenuItem>}
    {onUnsave && saved && <MenuItem icon={X} onSelect={() => leave(onUnsave)}>Remove from saved</MenuItem>}
    {onMarkApplied && !applied && <MenuItem icon={CheckCircle} onSelect={() => onMarkApplied(job)}>Mark as applied</MenuItem>}
    {onUnmarkApplied && applied && <MenuItem icon={ArrowUUpLeft} onSelect={() => leave(onUnmarkApplied)}>I didn't apply</MenuItem>}
    {onToggleRead && <MenuItem icon={viewed ? EnvelopeSimple : EnvelopeSimpleOpen} onSelect={() => onToggleRead(job, !viewed)}>
      {viewed ? "Mark as unread" : "Mark as read"}
    </MenuItem>}
    {onHide && <MenuItem icon={EyeSlash} onSelect={() => leave(onHide)}>Hide</MenuItem>}
    {onBlock && <>
      <MenuSeparator />
      <MenuItem icon={Prohibit} tone="danger" onSelect={() => onBlock(job)}>Block for everyone</MenuItem>
    </>}
  </Menu>;
}
