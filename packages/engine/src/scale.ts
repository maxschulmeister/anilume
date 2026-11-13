import Color from "colorjs.io";
import type { Mode, ScaleKind } from "./base.ts";
import { hueDifference, toLch, weightedSteps, type FittedBase, type Lch } from "./fit.ts";
import { sampleShape, type Categories, type Shape } from "./shape.ts";

export type Gamut = "srgb" | "p3";

export interface Context {
  readonly mode: Mode;
  /** The page background. Any CSS color. */
  readonly background: string;
  readonly gamut: Gamut;
}

export interface ScaleOptions {
  /** The color of the solid step. Any CSS color. */
  readonly solid: string;
  readonly kind: ScaleKind;
  readonly shape: Shape;
  readonly categories: Categories;
  readonly context: Context;
}

export interface Step {
  readonly category: string;
  /** Position on the ladder, 1-based. */
  readonly position: number;
  /** The color in the gamut of the context: a hex value for sRGB, a display-p3 color for P3. */
  readonly color: string;
  /** A color with alpha that gives `color` over the background. */
  readonly alpha: string;
  /** OKLCH coordinates of `color`: lightness, chroma, hue. */
  readonly oklch: readonly [number, number, number];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Gamut coordinates of a color, mapped into the gamut with the CSS method. */
const toGamut = (color: Color, gamut: Gamut) =>
  color.to(gamut).toGamut({ method: "css" }).coords.map((v) => Math.min(1, Math.max(0, v ?? 0)));

function format(rgb: readonly number[], gamut: Gamut, alpha?: number): string {
  if (gamut === "srgb") {
    const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
    return `#${rgb.map(hex).join("")}${alpha === undefined ? "" : hex(alpha)}`;
  }
  const round = (v: number) => +v.toFixed(4);
  return `color(display-p3 ${rgb.map(round).join(" ")}${alpha === undefined ? "" : ` / ${round(alpha)}`})`;
}

/**
 * The smallest alpha, and the color for it, that gives `target` over `background`.
 * Both are in the encoded RGB of the gamut, where browsers blend.
 */
function toAlpha(target: readonly number[], background: readonly number[], gamut: Gamut): string {
  const needed = Math.max(
    0,
    ...target.map((t, i) => {
      const b = background[i]!;
      return t > b ? (t - b) / (1 - b) : t < b ? (b - t) / b : 0;
    }),
  );
  // Round the alpha up to the output precision, so the color stays in the gamut.
  const precision = gamut === "srgb" ? 255 : 1e4;
  const alpha = Math.min(1, Math.ceil(needed * precision - 1e-9) / precision);
  if (alpha === 0) return format(target, gamut, 0);
  const rgb = target.map((t, i) => Math.min(1, Math.max(0, background[i]! + (t - background[i]!) / alpha)));
  return format(rgb, gamut, alpha);
}

/** Moves the ladder steps toward a background that differs from the reference background. The shift fades out along the ladder. */
function shiftToBackground(steps: Lch[], fit: FittedBase, background: Lch, mode: Mode): Lch[] {
  const reference = toLch(fit.background[mode]!, fit.space, fit.white);
  const shift = background.l - reference.l;
  const last = steps.length - 1;
  return steps.map((step, k) =>
    k === fit.solid.step || fit.solid.follow.includes(k) ? step : { ...step, l: step.l + shift * (1 - k / last) ** 2 },
  );
}

function interpolate(steps: readonly Lch[], position: number): Lch {
  const index = position - 1;
  const lo = Math.floor(index);
  const t = index - lo;
  const a = steps[lo]!;
  if (t === 0) return a;
  const b = steps[lo + 1]!;
  return { l: lerp(a.l, b.l, t), c: lerp(a.c, b.c, t), h: a.h + hueDifference(b.h, a.h) * t, achromatic: a.achromatic };
}

/** Makes the steps of a shape from a solid color, for one mode, background and gamut. */
export function createScale(fit: FittedBase, options: ScaleOptions): Step[] {
  const { solid, kind, shape, categories, context } = options;
  const background = new Color(context.background);
  const ladder = shiftToBackground(
    weightedSteps(fit, { solid, kind, mode: context.mode }),
    fit,
    toLch(context.background, fit.space, fit.white),
    context.mode,
  );
  const under = toGamut(background, context.gamut);

  return sampleShape(shape, categories).map(({ category, position }) => {
    if (!(position >= 1 && position <= fit.steps)) {
      throw new Error(`Position ${position} of category "${category}" is outside the ladder of ${fit.steps} steps`);
    }
    const { l, c, h } = interpolate(ladder, position);
    const rgb = toGamut(new Color(fit.space, [l * fit.white, Math.max(0, c), h]), context.gamut);
    const color = format(rgb, context.gamut);
    const [ol, oc, oh] = new Color(color).to("oklch").coords;
    return {
      category,
      position,
      color,
      alpha: toAlpha(rgb, under, context.gamut),
      oklch: [ol ?? 0, oc ?? 0, Number.isFinite(oh) ? oh! : 0],
    };
  });
}
