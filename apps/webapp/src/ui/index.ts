/**
 * The app's kit for the web (owner, 2026-11-13: the site takes its look from
 * the kit made for the app, not from the port design in `src/kit`). Each part
 * is the counterpart of one in `apps/native/src/ui`, reads only the `--ui-*`
 * tokens, and is added when a screen first needs it. `src/kit` retires
 * screen by screen as its screens are rebuilt on these.
 */
export { BotMark } from "./BotMark";
export { CompanyLogo, type CompanyLogoSize } from "./CompanyLogo";
export { JobRow, type JobRowDensity, type JobRowElementProps, type JobRowProps } from "./JobRow";
export { SectionHeader, type SectionHeaderProps } from "./SectionHeader";
export { Text, typeset, type TextProps, type TextRole, type TextTone } from "./Text";
