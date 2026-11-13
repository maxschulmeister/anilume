import { fix, relate, spread, type PaletteConfig, type Rule } from "./palette.ts";

/** Neutral palettes. They use the gray reference scales, because their chroma is low. */
export const neutral = {
  /** No tint. */
  pure: (): PaletteConfig => ({ hue: fix(0), chroma: fix(0) }),
  /** A fixed small tint in the hue of another palette. */
  tinted: (palette: string, chroma = 0.012): PaletteConfig => ({ hue: relate(palette), chroma: fix(chroma) }),
  /** A tint in the hue of another palette that grows with its chroma. */
  harmonic: (palette: string, factor = 0.1): PaletteConfig => ({
    hue: relate(palette),
    chroma: relate(palette, { factor }),
  }),
};

type Semantic = "negative" | "warning" | "positive" | "info";

const semanticSet = (ranges: Record<Semantic, readonly [number, number]>, chroma?: Rule) =>
  Object.fromEntries(
    Object.entries(ranges).map(([name, range]) => [name, { hue: spread({ range }), ...(chroma ? { chroma } : {}) }]),
  ) as Record<Semantic, PaletteConfig>;

/** Status colors. Each hue is spread inside its range, away from the other palettes. */
export const semantics = {
  /** Red, amber, green and blue. */
  classic: (options: { chroma?: Rule } = {}) =>
    semanticSet({ negative: [15, 35], warning: [65, 95], positive: [135, 165], info: [230, 265] }, options.chroma),
  /**
   * Orange, yellow, blue and purple: no pair that only red-green vision tells apart.
   * Use it with `spread: { deficiencies: true }`.
   */
  withoutRedGreen: (options: { chroma?: Rule } = {}) =>
    semanticSet({ negative: [35, 55], warning: [90, 110], positive: [235, 265], info: [290, 330] }, options.chroma),
};

/**
 * A set of chart colors with a solid and a text step. More than about 8 colors are hard to
 * tell apart by hue only, so larger sets also spread the lightness.
 */
export function categorical(count: number): PaletteConfig {
  return {
    hue: spread({ count }),
    ...(count > 8 ? { lightness: spread({ count, range: [0.5, 0.85] }) } : {}),
    shape: { solid: 1, text: 1 },
  };
}
