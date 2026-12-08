import styles from "./BotMark.module.css";

/** Pinkslip's own bot mark for Apply for me, drawn on Phosphor's 256 grid
 * (B2, owner 2026-10-14). The same drawing as the app's
 * (apps/native/src/ui/Icon.tsx, `BotMark`), in the surrounding text's
 * colour. Its line is Phosphor's: 16 at regular, 24 at bold, which is the
 * cut beside medium words. */
export type BotWeight = "regular" | "bold";
const LINE: Record<BotWeight, number> = { regular: 16, bold: 24 };

export function BotMark({ size = 16, weight = "regular", label }: { size?: number; weight?: BotWeight; label?: string }) {
  return <svg width={size} height={size} viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth={LINE[weight]}
    role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
    <path d="M128 46V70" strokeLinecap="round" />
    <circle cx={128} cy={28} r={16} fill="currentColor" stroke="none" />
    <rect x={36} y={74} width={184} height={140} rx={50} />
    <rect x={80} y={118} width={30} height={50} rx={15} fill="currentColor" stroke="none" />
    <rect x={146} y={118} width={30} height={50} rx={15} fill="currentColor" stroke="none" />
  </svg>;
}

export type BotMood = "rest" | "work" | "send";

/** The bot mark with eyes that move (the same drawing): toward the fill
 * while Pinkslip works, up while it sends, and a blink each time `blink`
 * changes, which is as a field lands (owner, 2026-12-06). Nothing loops on
 * a timer. Reduced motion: it holds still. */
export function BotFace({ size = 16, weight = "regular", mood, blink }: { size?: number; weight?: BotWeight; mood: BotMood; blink: number }) {
  return <svg width={size} height={size} viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth={LINE[weight]} aria-hidden focusable="false">
    <path d="M128 46V70" strokeLinecap="round" />
    <circle className={styles.tip} data-mood={mood} cx={128} cy={28} r={16} fill="currentColor" stroke="none" />
    <rect x={36} y={74} width={184} height={140} rx={50} />
    <g className={styles.eyes} data-mood={mood}>
      <rect key={`l-${blink}`} className={blink ? styles.eye : undefined} x={80} y={118} width={30} height={50} rx={15} fill="currentColor" stroke="none" />
      <rect key={`r-${blink}`} className={blink ? styles.eye : undefined} x={146} y={118} width={30} height={50} rx={15} fill="currentColor" stroke="none" />
    </g>
  </svg>;
}
