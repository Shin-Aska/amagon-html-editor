/** App chrome themes are independent of website/project themes. Hex-only tokens keep imports small and predictable. */
export type AppMode = "light" | "dark";
export const APP_TOKEN_LABELS = {
  bgPrimary: "Background",
  bgSecondary: "Sidebar background",
  bgSurface: "Surface",
  bgHover: "Hover",
  textPrimary: "Text",
  textSecondary: "Secondary text",
  textMuted: "Muted text",
  border: "Border",
  accent: "Accent",
  accentHover: "Accent hover",
  selection: "Selection",
  danger: "Error",
  success: "Success",
  warning: "Warning",
  syntaxTag: "Syntax: tags",
  syntaxString: "Syntax: strings",
  syntaxComment: "Syntax: comments",
  syntaxKeyword: "Syntax: keywords",
} as const;
export type AppToken = keyof typeof APP_TOKEN_LABELS;
export type AppPalette = Record<AppToken, string>;
export interface AppColorTheme {
  id: string;
  name: string;
  light: AppPalette;
  dark: AppPalette;
}
export const MAX_CUSTOM_APP_THEMES = 50;
