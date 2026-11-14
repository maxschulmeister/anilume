import type { Config } from "@color/engine";
import { APPEARANCE_KEY, parseAppearance, type Appearance } from "./appearance";
import { checkConfig } from "./url";

const KEY = "color:last-config";

/** Keeps the newest config, so that a bad link can show it. Storage can be off; then nothing is kept. */
export function saveLastConfig(config: Config): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(config));
  } catch {
    // No storage: the app works without it.
  }
}

export function loadLastConfig(): Config | undefined {
  try {
    const text = localStorage.getItem(KEY);
    return text === null ? undefined : checkConfig(JSON.parse(text));
  } catch {
    return undefined;
  }
}

/** Keeps the mode that the user chose. Without a choice, the mode follows the system. */
export function saveAppearance(appearance: "light" | "dark"): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, appearance);
  } catch {
    // No storage: the mode stays until the page loads again.
  }
}

export function loadAppearance(): Appearance {
  try {
    return parseAppearance(localStorage.getItem(APPEARANCE_KEY));
  } catch {
    return "system";
  }
}
