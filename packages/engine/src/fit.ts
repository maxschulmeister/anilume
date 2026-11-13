import Color from "colorjs.io";
import type { Mode, ReferenceBase, ScaleKind } from "./base.ts";

/** Cylindrical color spaces with coordinates in the order lightness, chroma, hue. */
export type FitSpace = "oklch" | "lch" | "cam16-jmh" | "jzczhz";

export interface FitOptions {
  /** The color space of the fit. Default: oklch, which gave the best benchmark score. */
  readonly space?: FitSpace;
}

interface Lch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

/** One reference step, relative to the solid step of its scale. */
interface FittedStep {
  /** Lightness, divided by the lightness of white. */
  readonly l: number;
  /** Lightness difference to the solid step. Used for the steps that follow the solid step. */
  readonly offset: number;
  /** Chroma, divided by the chroma of the solid step. */
  readonly ratio: number;
  /** Hue difference to the solid step, in degrees. */
  readonly drift: number;
}

interface FittedScale {
  readonly kind: ScaleKind;
  readonly solid: Lch;
  readonly steps: readonly FittedStep[];
}

export interface FittedBase {
  readonly space: FitSpace;
  readonly solid: ReferenceBase["solid"];
  readonly modes: Partial<Record<Mode, readonly FittedScale[]>>;
}

export interface ScaleInput {
  /** The color of the solid step. Any CSS color. */
  readonly solid: string;
  readonly kind: ScaleKind;
  readonly mode: Mode;
}

// Weights of the reference scales: inverse distance to the input, with this power,
// in units of HUE_UNIT degrees and LIGHTNESS_UNIT of the lightness of white.
// The values gave the best leave-one-out score on the Radix base.
const HUE_UNIT = 25;
const LIGHTNESS_UNIT = 0.07;
const POWER = 3;

/** Below this solid chroma, the hue of the solid step is noise. */
const ACHROMATIC = 1e-4;

const hueDifference = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;

function toLch(css: string, space: FitSpace, white: number): Lch {
  const [l, c, h] = new Color(css).to(space).coords;
  return { l: (l ?? 0) / white, c: c ?? 0, h: Number.isFinite(h) ? h! : 0 };
}

const whiteLightness = (space: FitSpace) => new Color("white").to(space).coords[0]!;

/** Fits each reference scale into a ladder, a chroma curve and a hue drift, relative to its solid step. */
export function fitBase(base: ReferenceBase, options: FitOptions = {}): FittedBase {
  const space = options.space ?? "oklch";
  const white = whiteLightness(space);
  const fitMode = (mode: Mode) =>
    base.scales.flatMap((scale) => {
      const steps = scale[mode];
      if (!steps) return [];
      const lch = steps.map((step) => toLch(step, space, white));
      const solid = lch[base.solid.step]!;
      const chromatic = solid.c > ACHROMATIC;
      return [
        {
          kind: scale.kind,
          solid,
          steps: lch.map((step) => ({
            l: step.l,
            offset: step.l - solid.l,
            ratio: chromatic ? step.c / solid.c : 0,
            drift: chromatic && scale.kind === "color" ? hueDifference(step.h, solid.h) : 0,
          })),
        },
      ];
    });
  return { space, solid: base.solid, modes: { light: fitMode("light"), dark: fitMode("dark") } };
}

function weights(scales: readonly FittedScale[], input: Lch): number[] {
  const squared = scales.map(({ solid }) => {
    const dh = hueDifference(solid.h, input.h) / HUE_UNIT;
    const dl = (solid.l - input.l) / LIGHTNESS_UNIT;
    return dh * dh + dl * dl;
  });
  // An input on a reference scale gives that scale back.
  if (squared.includes(0)) return squared.map((d) => (d === 0 ? 1 : 0));
  return squared.map((d) => d ** (-POWER / 2));
}

/** Generates all steps of a scale from its solid color. Returns OKLCH CSS strings. */
export function generateScale(fit: FittedBase, input: ScaleInput): string[] {
  const scales = fit.modes[input.mode]?.filter((scale) => scale.kind === input.kind) ?? [];
  if (scales.length === 0) throw new Error(`The base has no ${input.kind} scales in ${input.mode} mode`);

  const white = whiteLightness(fit.space);
  const solid = toLch(input.solid, fit.space, white);
  const w = weights(scales, solid);
  const total = w.reduce((a, b) => a + b, 0);
  const mean = (value: (scale: FittedScale) => number) =>
    scales.reduce((sum, scale, i) => sum + value(scale) * w[i]!, 0) / total;

  return scales[0]!.steps.map((_, k) => {
    const l =
      k === fit.solid.step
        ? solid.l
        : fit.solid.follow.includes(k)
          ? solid.l + mean((s) => s.steps[k]!.offset)
          : mean((s) => s.steps[k]!.l);
    const c = k === fit.solid.step ? solid.c : solid.c * mean((s) => s.steps[k]!.ratio);
    const h = k === fit.solid.step ? solid.h : solid.h + mean((s) => s.steps[k]!.drift);
    return new Color(fit.space, [l * white, Math.max(0, c), h]).to("oklch").toString({ precision: 17 });
  });
}
