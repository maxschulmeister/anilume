import { categorical, neutral, semantics, spread, type Config } from "@color/engine";

/** The config that the app shows when the link has none. */
export const defaultConfig: Config = {
  palettes: {
    brand: { color: "#3d63dd" },
    neutral: neutral.tinted("brand"),
    ...semantics.classic(),
    // Distinct colors for charts: no red and no blue, so that they do not look like negative, info or the brand.
    // The ranges are wide: the end of an excluded range can be used, and OKLCH hues near 10 and 270 still look red and blue.
    distinct: { ...categorical(5), hue: spread(undefined, { exclude: [[350, 40], [215, 300]] }) },
  },
};

/** The page backgrounds of the Radix base. The engine uses them when the config has no contexts. */
export const defaultBackgrounds = { light: "#ffffff", dark: "#111111" } as const;

/** The number of steps on the ladder of the Radix base. */
export const LADDER_STEPS = 12;

/** The most palettes that a count can make in the app and in the API. The engine takes longer for each one. */
export const MAX_COLORS = 12;

/** The most steps that a category can have in the app. */
export const MAX_STEPS = 6;

/**
 * The most palettes of one config in the API, after the counts. 24 palettes take about 2 s, or 3.6 to 4.3 s with
 * `"distance": { "deficiencies": true }`, and the time grows faster than the number of palettes.
 */
export const MAX_PALETTES = 24;

/** The most contrast limits of a category in the API. The app shows one. Each limit makes the engine slower. */
export const MAX_LIMITS = 4;
