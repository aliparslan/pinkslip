/* Asking as strong matches post (owner, 2026-10-29; Decisions: Auto-apply #2,
 * revisited). A strong match asks with one push, "Apply for you?", or with
 * Apply for me (Pro) is sent with no ask. */

/** Ask me (the default, Pro included), Apply for me (Pro), or neither. */
export const AUTO_APPLY_MODES = ["ask", "auto", "off"] as const;
export type AutoApplyMode = (typeof AUTO_APPLY_MODES)[number];

/** Written answers (owner, 2026-12-08): off, drafted for the person to read
 * first, or drafted and sent unread when Pinkslip applies by itself. */
export const WRITTEN_MODES = ["off", "draft", "send"] as const;
export type WrittenMode = (typeof WRITTEN_MODES)[number];

/** What Apply for me and Ask me look at (owner, 2026-10-16): every strong
 * match, or only those at companies the person follows. */
export const AUTO_APPLY_SCOPES = ["all", "following"] as const;
export type AutoApplyScope = (typeof AUTO_APPLY_SCOPES)[number];

export const AUTO_APPLY_PAUSES = ["day", "week", "until_resumed"] as const;
export type AutoApplyPause = (typeof AUTO_APPLY_PAUSES)[number];

export interface AutoApplySettings {
  mode: AutoApplyMode;
  /** Nothing is asked or sent before this; null when not paused. */
  paused_until: string | null;
  /** Paused until turned back on, rather than for a day or a week. */
  paused_indefinitely: boolean;
  /** Apply for me is Pro. */
  can_automate: boolean;
  written: WrittenMode;
  /** Written answers are open to this account (the WRITTEN_ANSWERS flag). */
  can_write: boolean;
  scope: AutoApplyScope;
  /** Following is open to this account (the FOLLOWING flag). */
  can_follow: boolean;
}

/** The push's two buttons: Apply starts the send, Not this one dismisses the job. */
export type ApplyAskAction = "apply" | "dismiss";

/** The push's category, which the app registers with its two buttons. */
export const APPLY_ASK_CATEGORY = "apply_ask";
