import { StyleSheet } from "react-native-unistyles";
import { PressableScale } from "./PressableScale";
import { Icon, type IconName } from "./Icon";

export interface IconButtonProps {
  icon: IconName;
  /** Read by VoiceOver; there is no visible label. */
  label: string;
  onPress?: () => void;
  /** A fixed line in points, as in a sheet (2pt), instead of the proportional one. */
  stroke?: number;
  /** In an iOS bar, which wraps it in glass: no fill of its own, and narrow
   * enough that the glass comes out a 44pt circle. */
  inBar?: boolean;
}

/** What an iOS 26 bar adds each side of a button it wraps (measured). */
const BAR_GLASS_SIDE = 4;

/** A 44pt round button on the grey fill (back, share, more, filters). */
export function IconButton({ icon, label, onPress, stroke, inBar = false }: IconButtonProps) {
  return <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.92} contentStyle={inBar ? styles.inBar : styles.root}>
    <Icon name={icon} size={20} stroke={stroke} />
  </PressableScale>;
}

const styles = StyleSheet.create((theme) => ({
  root: {
    width: theme.ui.size.iconButton,
    height: theme.ui.size.iconButton,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.ui.radius.full,
    backgroundColor: theme.ui.color.fill,
  },
  inBar: {
    width: theme.ui.size.iconButton - BAR_GLASS_SIDE * 2,
    height: theme.ui.size.iconButton,
    alignItems: "center",
    justifyContent: "center",
  },
}));
