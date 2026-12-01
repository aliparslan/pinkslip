import { Switch as BaseSwitch } from "@base-ui/react/switch";
import styles from "./Switch.module.css";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Required: the row's words, for screen readers. */
  label: string;
  disabled?: boolean;
}

/** An iOS-style switch at the desktop's scale, pink when on. Base UI gives it
 * `role="switch"`, Space to toggle and focus handling. */
export function Switch({ checked, onCheckedChange, label, disabled }: SwitchProps) {
  return <BaseSwitch.Root className={styles.root} checked={checked} disabled={disabled} aria-label={label}
    onCheckedChange={(next) => onCheckedChange(next)}>
    <BaseSwitch.Thumb className={styles.thumb} />
  </BaseSwitch.Root>;
}
