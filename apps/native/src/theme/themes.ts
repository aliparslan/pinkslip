import { chrome, ui } from "@pinkslip/tokens/native";

/** One theme per token mode. Everything except colors and shadows is shared,
 * so components read sizes from the theme too and stay in one vocabulary.
 * `ui` is the kit's; `chrome` is the navigation bar's, read by the root
 * layout alone. */
function theme(mode: keyof typeof chrome) {
  return {
    mode,
    chrome: chrome[mode],
    ui: {
      color: ui.color[mode],
      shadow: ui.shadow[mode],
      type: ui.type,
      space: ui.space,
      radius: ui.radius,
      size: ui.size,
    },
  } as const;
}

export const themes = {
  dark: theme("dark"),
  light: theme("light"),
  contrast: theme("contrast"),
  lightContrast: theme("lightContrast"),
};

export type AppThemes = typeof themes;
export type ThemeName = keyof AppThemes;
export type AppTheme = AppThemes[ThemeName];
