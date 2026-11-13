import Color from "colorjs.io";
import type { Mode, ScaleKind } from "./base.ts";
import { weightedSteps, type FittedBase } from "./fit.ts";
import { fromLch, toLch, type Lch } from "./lch.ts";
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

/** Steps of each channel in the output: 8 bits for hex, 4 decimals for display-p3. */
const PRECISION: Record<Gamut, number> = { srgb: 255, p3: 1e4 };

/** Gamut coordinates of a color, mapped into the gamut with the CSS method and rounded to the output precision. */
function toGamut(color: Color, gamut: Gamut): [number, number, number] {
  const precision = PRECISION[gamut];
  return color
    .to(gamut)
    .toGamut({ method: "css" })
    .coords.map((v) => Math.round(Math.min(1, Math.max(0, v ?? 0)) * precision) / precision) as [number, number, number];
}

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
  const precision = PRECISION[gamut];
  const alpha = Math.min(1, Math.ceil(needed * precision - 1e-9) / precision);
  if (alpha === 0) return format(target, gamut, 0);
  const rgb = target.map((t, i) => Math.min(1, Math.max(0, background[i]! + (t - background[i]!) / alpha)));
  return format(rgb, gamut, alpha);
}

/**
 * Moves the ladder steps toward a background that differs from the reference background.
 * The lightness map is piecewise linear through anchors: the reference background moves to
 * the background, and the far end of the ladder stays. The solid step stays too, when it is
 * between the background and the far end before and after the move. Light solid colors
 * (Radix sky, yellow) sit off the ladder; they lose the anchor when the background passes them.
 * The map keeps the order of the steps. The solid step and the steps that follow it do not move.
 */
function shiftToBackground(steps: Lch[], fit: FittedBase, background: Lch, mode: Mode): Lch[] {
  const reference = fit.modes[mode]!.background.l;
  const solid = steps[fit.solid.step]!.l;
  const far = steps.at(-1)!.l;
  const between = (x: number, a: number, b: number) => (x - a) * (x - b) < 0;
  const anchors: [number, number][] = [
    [reference, background.l],
    [far, far],
  ];
  if (between(solid, reference, far) && between(solid, background.l, far)) anchors.push([solid, solid]);
  anchors.sort((a, b) => a[0] - b[0]);

  const map = (l: number) => {
    // The segment that holds l; the end segments also take the values beyond them.
    let i = 0;
    while (i < anchors.length - 2 && l > anchors[i + 1]![0]) i++;
    const [x0, y0] = anchors[i]!;
    const [x1, y1] = anchors[i + 1]!;
    return y0 + ((l - x0) * (y1 - y0)) / (x1 - x0);
  };
  return steps.map((step, k) =>
    k === fit.solid.step || fit.solid.follow.includes(k) ? step : { ...step, l: map(step.l) },
  );
}

function interpolate(steps: readonly Lch[], position: number): Lch {
  const index = position - 1;
  const lo = Math.floor(index);
  const t = index - lo;
  const a = steps[lo]!;
  if (t === 0) return a;
  const b = steps[lo + 1]!;
  // Interpolate chroma and hue as a point on the chroma plane, so a step without chroma has no hue to add.
  const rad = Math.PI / 180;
  const x = lerp(a.c * Math.cos(a.h * rad), b.c * Math.cos(b.h * rad), t);
  const y = lerp(a.c * Math.sin(a.h * rad), b.c * Math.sin(b.h * rad), t);
  const c = Math.hypot(x, y);
  return { l: lerp(a.l, b.l, t), c, h: c > 0 ? Math.atan2(y, x) / rad : a.h, achromatic: a.achromatic && b.achromatic };
}

/** Renders one step in the gamut of the context, with its alpha color over the background. */
function toStep(lch: Lch, fit: FittedBase, gamut: Gamut, background: readonly number[]) {
  const rgb = toGamut(fromLch(lch, fit.space, fit.white), gamut);
  const { l, c, h } = toLch(new Color(gamut, rgb), "oklch", 1);
  return { color: format(rgb, gamut), alpha: toAlpha(rgb, background, gamut), oklch: [l, c, h] as const };
}

/** Makes the steps of a shape from a solid color, for one mode, background and gamut. */
export function createScale(fit: FittedBase, options: ScaleOptions): Step[] {
  const { solid, kind, shape, categories, context } = options;
  const background = new Color(context.background);
  if (background.alpha !== 1) throw new Error(`The background ${context.background} must be opaque`);
  // weightedSteps checks that the base has the mode, so shiftToBackground can read it.
  const ladder = shiftToBackground(
    weightedSteps(fit, { solid, kind, mode: context.mode }),
    fit,
    toLch(background, fit.space, fit.white),
    context.mode,
  );
  const under = toGamut(background, context.gamut);

  return sampleShape(shape, categories).map(({ category, position }) => {
    if (!(position >= 1 && position <= fit.steps)) {
      throw new Error(`Position ${position} of category "${category}" is outside the ladder of ${fit.steps} steps`);
    }
    return { category, position, ...toStep(interpolate(ladder, position), fit, context.gamut, under) };
  });
}
