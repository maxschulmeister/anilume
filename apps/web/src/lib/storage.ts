import type { Config } from "@color/engine";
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
