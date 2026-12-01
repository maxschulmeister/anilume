/** The mode of the app itself. "system" follows the setting of the device. */
export const appearances = ["system", "light", "dark"] as const;
export type Appearance = (typeof appearances)[number];

/** The key in local storage. The script in index.html reads the same key before the first paint. */
export const APPEARANCE_KEY = "color:appearance";

/** Reads a stored value. A value that is not a mode gives the system mode. */
export const parseAppearance = (value: unknown): Appearance => appearances.find((appearance) => appearance === value) ?? "system";

export const isDark = (appearance: Appearance, systemIsDark: boolean): boolean =>
  appearance === "dark" || (appearance === "system" && systemIsDark);
