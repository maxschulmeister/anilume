import Color from "colorjs.io";

/** Cylindrical color spaces with coordinates in the order lightness, chroma, hue. */
export type FitSpace = "oklch" | "lch" | "cam16-jmh" | "jzczhz";

/** A color in a cylindrical space, with the lightness divided by the lightness of white. */
export interface Lch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
  /** True when the color has no usable hue. */
  readonly achromatic: boolean;
}

/** Below this OKLCH chroma, a hue is noise. */
const ACHROMATIC = 1e-4;

export const hueDifference = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;

export const whiteLightness = (space: FitSpace) => new Color("white").to(space).coords[0]!;

export function toLch(color: Color | string, space: FitSpace, white: number): Lch {
  const parsed = typeof color === "string" ? new Color(color) : color;
  const [l, c, h] = parsed.to(space).coords;
  const achromatic = !(parsed.to("oklch").coords[1]! > ACHROMATIC);
  return { l: (l ?? 0) / white, c: c ?? 0, h: Number.isFinite(h) ? h! : 0, achromatic };
}

export const fromLch = ({ l, c, h }: Lch, space: FitSpace, white: number) =>
  new Color(space, [l * white, Math.max(0, c), h]);
