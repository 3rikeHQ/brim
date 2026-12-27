/** What the person picked. "system" follows their device. */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
/** A cookie, so the server draws the right colours from the first paint. */
export const THEME_COOKIE = "brim-theme";

export const themeFrom = (value: string | undefined): Theme =>
  THEMES.find((theme) => theme === value) ?? "system";
