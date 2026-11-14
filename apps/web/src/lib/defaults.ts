import { categorical, neutral, semantics, type Config } from "@color/engine";

/** The config that the app shows when the link has none. */
export const defaultConfig: Config = {
  palettes: {
    brand: { color: "#3d63dd" },
    neutral: neutral.tinted("brand"),
    ...semantics.classic(),
    series: categorical(5),
  },
};

/** The page backgrounds of the Radix base. The engine uses them when the config has no contexts. */
export const defaultBackgrounds = { light: "#ffffff", dark: "#111111" } as const;

/** The number of steps on the ladder of the Radix base. */
export const LADDER_STEPS = 12;

export const modes = ["light", "dark"] as const;
